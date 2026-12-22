import { BACKEND_PATH, LOGIN_HEADER, type Missed, TIMING } from '../events.ts'
import http from 'node:http'
import net from 'node:net'
import { type Duplex, pipeline } from 'node:stream'
import { createBrotliDecompress, createUnzip } from 'node:zlib'
import { type Jar, keepCookies, type Session, toCookieHeader } from './cookies.ts'
import { injectScript } from './inject.ts'

const DROPPED_HEADERS = [
  'x-frame-options',
  'content-security-policy',
  'content-security-policy-report-only',
  'connection',
  'keep-alive',
  'transfer-encoding',
]

/** Some servers compress a page although firstlook asks them not to. */
const DECOMPRESS: Record<string, typeof createUnzip | typeof createBrotliDecompress | undefined> = {
  gzip: createUnzip,
  deflate: createUnzip,
  br: createBrotliDecompress,
}

/** Another server on this machine that the app's pages talk to. */
export type Backend = { hostname: string; port: number; path: string }

type Visit = {
  /** Missing when the request may not use the visitor's login. */
  session?: Session
  /** Added to every page. */
  script: string
  /** Where the request goes, if not to the app itself. */
  backend?: Backend
  /** What the request says, if that has been read already. */
  body?: Buffer
  /** Tells a request apart from others to the same address. */
  name?: string
  /** For the page the interface opened: called when there is nothing to record in the answer. */
  onMissed?: (missed: Missed) => void
}

/** Forwards a copy's traffic to the app. Only pages from `uiOrigin` may show the copy. */
export function createProxy(targetPort: number, uiOrigin: string) {
  const targetHost = `localhost:${targetPort}`
  const appOrigin = `http://${targetHost}`

  /** Makes a request look like it came straight from the app's own page. */
  function toTarget(headers: http.IncomingHttpHeaders, jar?: Jar): http.IncomingHttpHeaders {
    const ownOrigin = `http://${headers.host}`
    const result = { ...headers, host: targetHost }
    if (headers.origin === ownOrigin) result.origin = `http://${targetHost}`
    if (headers.referer) {
      result.referer = headers.referer.replace(ownOrigin, `http://${targetHost}`)
    }
    if (jar?.size) result.cookie = toCookieHeader(jar)
    else delete result.cookie
    return result
  }

  /** What the browser would send if the app's own page had asked. */
  function toBackend(headers: http.IncomingHttpHeaders, backend: Backend, jar?: Jar) {
    const result: http.IncomingHttpHeaders = {
      ...toTarget(headers, jar),
      host: `${backend.hostname}:${backend.port}`,
      origin: appOrigin,
      referer: `${appOrigin}/`,
      'sec-fetch-site': backend.hostname === 'localhost' ? 'same-site' : 'cross-site',
    }
    delete result[LOGIN_HEADER]
    return result
  }

  /** The page would not have been given this answer either, had it asked without firstlook. */
  function isRefused(headers: http.IncomingHttpHeaders, needsLogin: boolean) {
    const allowed = headers['access-control-allow-origin']
    if (needsLogin) {
      return allowed !== appOrigin || headers['access-control-allow-credentials'] !== 'true'
    }
    return allowed !== '*' && allowed !== appOrigin
  }

  /** Keeps a redirect inside the copy when it stays on this machine. */
  function toCopyLocation(location: string, host: string | undefined, backend?: Backend) {
    if (!backend) {
      // A relative address already stays in the copy.
      const page = URL.parse(location)
      return page?.origin === appOrigin
        ? `http://${host}${page.pathname}${page.search}${page.hash}`
        : location
    }
    const url = URL.parse(location, `http://${backend.hostname}:${backend.port}${backend.path}`)
    if (!url) return location
    if (url.origin === appOrigin) return url.pathname + url.search
    return isLocal(url) ? BACKEND_PATH + url.host + url.pathname + url.search : url.href
  }

  function forwardRequest(
    request: http.IncomingMessage,
    response: http.ServerResponse,
    { session, script, backend, body, name, onMissed }: Visit,
  ) {
    const jar = session?.jar
    const upstream = http.request(
      {
        host: backend?.hostname ?? 'localhost',
        port: backend?.port ?? targetPort,
        method: request.method,
        path: backend?.path ?? request.url,
        headers: {
          ...(backend ? toBackend(request.headers, backend, jar) : toTarget(request.headers, jar)),
          'accept-encoding': 'identity',
        },
      },
      (reply) => {
        if (backend && isRefused(reply.headers, LOGIN_HEADER in request.headers)) {
          reply.destroy()
          return failInPage(response)
        }
        const headers = { ...reply.headers }
        for (const name of DROPPED_HEADERS) delete headers[name]
        // Every load is a first visit. A cached answer could not be held back or compared.
        headers['cache-control'] = 'no-store'
        // The app's own protection is gone, and the copy may be logged in.
        headers['content-security-policy'] = `frame-ancestors ${uiOrigin}`
        if (session && headers['set-cookie']) {
          headers['set-cookie'] = keepCookies(session, headers['set-cookie'])
        }
        if (name) headers['server-timing'] = `${TIMING.name};desc="${name}"`
        if (headers.location) {
          headers.location = toCopyLocation(headers.location, request.headers.host, backend)
        }

        const encoding = reply.headers['content-encoding']
        const decompress = encoding ? DECOMPRESS[encoding] : undefined
        const record =
          !backend &&
          reply.headers['content-type']?.includes('text/html') &&
          (!encoding || decompress !== undefined)
        if (record) {
          delete headers['content-length']
          delete headers['content-encoding']
        }

        const status = reply.statusCode ?? 502
        if (onMissed) {
          const page = URL.parse(headers.location ?? '', `http://${request.headers.host}`)
          if (!headers.location) {
            const type = reply.headers['content-type']?.split(';')[0] ?? ''
            if (!record) onMissed({ reason: 'no-page', status, type })
          } else if (page && page.host !== request.headers.host) {
            onMissed({ reason: 'away', site: page.host })
          }
        }

        response.writeHead(status, headers)
        const steps = record ? [...(decompress ? [decompress()] : []), injectScript(script)] : []
        // A page that breaks off halfway only ends this answer.
        pipeline([reply, ...steps, response], () => undefined)
      },
    )
    upstream.on('error', ({ code }: NodeJS.ErrnoException) => {
      if (response.headersSent) return response.destroy()
      if (backend) return failInPage(response)
      onMissed?.({ reason: code === 'ECONNREFUSED' ? 'down' : 'broken' })
      // It asks again by itself, so the page is there as soon as the app is.
      response
        .writeHead(502, {
          'content-type': 'text/html; charset=utf-8',
          'content-security-policy': `frame-ancestors ${uiOrigin}`,
        })
        .end(
          `<!doctype html><meta http-equiv="refresh" content="1"><body style="display:grid;place-items:center;height:100vh;margin:0;font:24px system-ui;color:#655f50">Waiting for ${targetHost}`,
        )
    })
    response.on('close', () => upstream.destroy())
    if (body) upstream.end(body)
    else request.pipe(upstream)
  }

  /** Dev servers need their websocket: without it, Next.js pages never become interactive. */
  function forwardUpgrade(request: http.IncomingMessage, socket: Duplex, head: Buffer, jar?: Jar) {
    const upstream = net.connect(targetPort, 'localhost', () => {
      const headers = Object.entries(toTarget(request.headers, jar)).map(
        ([name, value]) => `${name}: ${String(value)}`,
      )
      upstream.write(`GET ${request.url} HTTP/1.1\r\n${headers.join('\r\n')}\r\n\r\n`)
      upstream.write(head)
      upstream.pipe(socket).pipe(upstream)
    })
    upstream.on('error', () => socket.destroy())
    socket.on('error', () => upstream.destroy())
    socket.on('close', () => upstream.destroy())
  }

  return { appOrigin, forwardRequest, forwardUpgrade }
}

/**
 * Gives the page's code the network error it would get without firstlook. Browsers do not follow
 * this redirect. Closing the connection instead could make them ask again.
 */
function failInPage(response: http.ServerResponse) {
  response.writeHead(302, { location: 'data:,' }).end()
}

/** Only plain addresses of this machine. Anything else is reached by the browser itself. */
const isLocal = ({ protocol, hostname }: URL) =>
  protocol === 'http:' && (hostname === 'localhost' || hostname === '127.0.0.1')

export function parseBackend(address: string): Backend | undefined {
  const url = URL.parse(`http://${address}`)
  if (!url || !isLocal(url)) return undefined
  return {
    hostname: url.hostname,
    port: Number(url.port || 80),
    path: url.pathname + url.search,
  }
}
