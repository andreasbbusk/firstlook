import http from 'node:http'
import net from 'node:net'
import type { Duplex } from 'node:stream'
import { type Jar, keepCookies, toCookieHeader } from './cookies.ts'
import { injectScript } from './inject.ts'

const DROPPED_HEADERS = [
  'x-frame-options',
  'content-security-policy',
  'content-security-policy-report-only',
  'connection',
  'keep-alive',
  'transfer-encoding',
]

type Visit = {
  /** Missing when the request may not use the visitor's login. */
  jar?: Jar
  /** Added to every page. */
  script: string
}

/** Forwards a copy's traffic to the app. Only pages from `uiOrigin` may show the copy. */
export function createProxy(targetPort: number, uiOrigin: string) {
  const targetHost = `localhost:${targetPort}`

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

  function forwardRequest(
    request: http.IncomingMessage,
    response: http.ServerResponse,
    { jar, script }: Visit,
  ) {
    const upstream = http.request(
      {
        host: 'localhost',
        port: targetPort,
        method: request.method,
        path: request.url,
        headers: { ...toTarget(request.headers, jar), 'accept-encoding': 'identity' },
      },
      (reply) => {
        const headers = { ...reply.headers }
        for (const name of DROPPED_HEADERS) delete headers[name]
        // Every load is a first visit. A cached answer could not be held back or compared.
        headers['cache-control'] = 'no-store'
        // The app's own protection is gone, and the copy may be logged in.
        headers['content-security-policy'] = `frame-ancestors ${uiOrigin}`
        if (jar && headers['set-cookie']) {
          headers['set-cookie'] = keepCookies(jar, headers['set-cookie'])
        }
        if (headers.location) {
          headers.location = headers.location.replace(
            `http://${targetHost}`,
            `http://${request.headers.host}`,
          )
        }

        // shortcut: a page the app compresses anyway is shown but not recorded; decompress if one turns up
        const record =
          reply.headers['content-type']?.includes('text/html') && !reply.headers['content-encoding']
        if (record) delete headers['content-length']

        response.writeHead(reply.statusCode ?? 502, headers)
        reply.on('error', () => response.destroy())
        if (record) reply.pipe(injectScript(script)).pipe(response)
        else reply.pipe(response)
      },
    )
    upstream.on('error', () => {
      if (response.headersSent) return response.destroy()
      response
        .writeHead(502, { 'content-type': 'text/plain; charset=utf-8' })
        .end(`Nothing is answering on http://${targetHost}. Start your app, then reload.`)
    })
    response.on('close', () => upstream.destroy())
    request.pipe(upstream)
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

  return { forwardRequest, forwardUpgrade }
}
