import http from 'node:http'
import { buffer, text } from 'node:stream/consumers'
import { setTimeout as wait } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import sirv from 'sirv'
import {
  APPS_PATH,
  BACKEND_PATH,
  BUILT_PATH,
  LOGIN_HEADER,
  MISSED_PATH,
  type Missed,
  type MissedAnswer,
  OPEN_PATH,
  type Order,
  ORDERS_PATH,
  type Report,
  REPORT_PATH,
  STILL_PATH,
  TIMING,
} from '../events.ts'
import { findApps } from './apps.ts'
import { type Session, toJar } from './cookies.ts'
import { readQueryName } from './graphql.ts'
import { createProxy, parseBackend } from './proxy.ts'

type Options = {
  /** The app to start with. The interface can switch to another one. */
  targetPort: number
  /** Folder with the built interface and recorder. */
  assets: URL
  /** The only origin that may receive recordings. */
  uiOrigin: string
}

const RECORDER_PATH = '/__firstlook/recorder.js'
const STILL_SCRIPT_PATH = '/__firstlook/still.js'
const SCRIPTS: Record<string, string> = {
  [RECORDER_PATH]: '/recorder.js',
  [STILL_SCRIPT_PATH]: '/still.js',
}
const MAX_DELAY = 10_000
/** Some requests stay open on purpose. After this long, one is no longer a build. */
const MAX_BUILD = 10_000
/** How long someone who asked for a recording waits for it. */
const MAX_RECORDING = 45_000
/** Content that comes late changes the result, so it counts once nothing did for this long. */
const SETTLED = 1000
const MAX_QUERY = 1024 * 1024
const READING = ['GET', 'HEAD', 'OPTIONS']

/**
 * `localhost` serves the interface. Every `<name>.localhost` serves its own copy of the app,
 * so copies do not share cookies or local storage. The interface uses the one called `a`.
 */
export function createServer({ targetPort, assets, uiOrigin }: Options) {
  // `dev` reads files on request: during development the built interface does not exist.
  const serveUi = sirv(fileURLToPath(new URL('ui', assets)), { single: true, dev: true })
  const serveScript = sirv(fileURLToPath(assets), { dev: true })
  let proxy = createProxy(targetPort, uiOrigin)

  /** How each copy loads, by host. */
  const visits = new Map<
    string,
    {
      session: Session
      script: string
      delay?: { url: string; ms: number }
      allowed: Set<string>
      proxy: typeof proxy
      missed?: Missed
    }
  >()
  /** Logins the app renewed for a copy, until the user's own browser has them too. */
  const renewed: Session['renewed'] = new Map()
  /** What the app's server has not answered yet. */
  const waiting = new Set<http.ServerResponse>()
  /** What the interface found last, for anything that can read a web address. */
  let report: (Extract<Report, { markdown: string }> & { savedAt: number }) | undefined
  /** The last recording nobody could make, because the interface was out of sight. */
  let hiddenOrder = 0
  let lastOrder = 0
  /** Every tab with the interface, the newest last. */
  const tabs = new Set<http.ServerResponse>()

  /**
   * Starts a visit and sends the frame on to the page. This runs on the interface's own host,
   * because that is where a browser sends the cookies it has for the app: they ignore ports.
   */
  function open(
    request: http.IncomingMessage,
    params: URLSearchParams,
    response: http.ServerResponse,
  ) {
    const host = `a.${request.headers.host}`
    const page = URL.parse(params.get('path') ?? '/', `http://${host}`)
    if (page?.host !== host) return refuse(response, 'Only pages in your app can be opened')
    const app = params.get('port')
    if (app) {
      // Another website can open this too, and must not choose what your login goes to.
      if (!isOpenedBy(uiOrigin, request)) return refuse(response, 'Only firstlook can switch apps')
      const port = Number(app)
      const isPort = Number.isInteger(port) && port > 0 && port <= 65535
      if (!isPort || port === toPort(request)) return refuse(response, 'Not the port of an app')
      proxy = createProxy(port, uiOrigin)
    }
    const url = params.get('delay')
    const ms = Number(params.get('ms'))
    const jar = toJar(params.get('visitor') === 'me' ? request.headers.cookie : '')
    // The browser may still have sent the old value of a login that was just renewed.
    for (const [name, cookie] of renewed) {
      if (jar.has(name)) jar.set(name, toJar(cookie.split(';')[0]).get(name) ?? '')
    }
    visits.set(host, {
      proxy,
      session: { jar, borrowed: new Set(jar.keys()), renewed },
      allowed: new Set(params.getAll('allow')),
      script: `<script src="${RECORDER_PATH}" data-ui="${uiOrigin}" data-app="${proxy.appOrigin}" data-cookies="${jar.size}"></script>`,
      delay: url && ms > 0 && ms <= MAX_DELAY ? { url, ms } : undefined,
    })
    returnRenewed(response)
    response.writeHead(302, { location: page.href, 'cache-control': 'no-store' }).end()
  }

  /** Gives renewed logins to the browser, as if the user's own tab had asked for the page. */
  function returnRenewed(response: http.ServerResponse) {
    if (renewed.size) response.setHeader('set-cookie', [...renewed.values()])
    renewed.clear()
  }

  async function saveReport(request: http.IncomingMessage, response: http.ServerResponse) {
    if (request.headers.origin !== uiOrigin) return refuse(response, 'Only firstlook can report')
    try {
      const next = JSON.parse(await text(request)) as Report
      if ('isHidden' in next) hiddenOrder = next.order
      else report = { ...next, savedAt: Date.now() }
      returnRenewed(response)
      response.writeHead(204).end()
    } catch {
      response.writeHead(400).end()
    }
  }

  /** Stays open, so the interface hears it at once when someone wants a recording. */
  function sendOrders(response: http.ServerResponse) {
    response.writeHead(200, {
      'access-control-allow-origin': uiOrigin,
      'content-type': 'text/event-stream',
      'cache-control': 'no-store',
    })
    response.flushHeaders()
    tabs.add(response)
    response.on('close', () => tabs.delete(response))
  }

  /** Records the page again and answers with the report, for a coding agent that changed the code. */
  async function record(
    request: http.IncomingMessage,
    path: string | undefined,
    response: http.ServerResponse,
  ) {
    // It loads the user's page with their login, so other websites must not start it.
    if (request.headers['sec-fetch-site'] === 'cross-site') {
      return refuse(response, 'Other websites can’t start a recording')
    }
    if (path && !path.startsWith('/'))
      return refuse(response, 'Only pages in your app can be opened')
    const answer = (status: number, words: string) =>
      response.writeHead(status, { 'content-type': 'text/plain; charset=utf-8' }).end(words)
    const tab = [...tabs].at(-1)
    if (!tab) return answer(409, `firstlook is not open. Open ${uiOrigin} in a browser first.\n`)
    const id = ++lastOrder
    tab.write(`data: ${JSON.stringify({ id, path } satisfies Order)}\n\n`)
    const end = Date.now() + MAX_RECORDING
    while (Date.now() < end && !response.destroyed) {
      await wait(50)
      if (hiddenOrder === id) {
        return answer(409, 'The firstlook tab is hidden, so the browser draws nothing. Show it.\n')
      }
      if (report && report.order >= id && Date.now() - report.savedAt >= SETTLED) {
        return sendReport(report.markdown, 'text/markdown', response)
      }
    }
    answer(504, 'The page did not finish. Look at the firstlook tab, and keep it visible.\n')
  }

  /** Dev servers build a file when it is asked for, so no open requests means nothing to build. */
  async function sendBuilt(response: http.ServerResponse) {
    const end = Date.now() + MAX_BUILD
    while (waiting.size && Date.now() < end) await wait(50)
    response.writeHead(204, { 'access-control-allow-origin': uiOrigin }).end()
  }

  function sendMissed(host: string, response: http.ServerResponse) {
    const missed = visits.get(`a.${host}`)?.missed ?? null
    response
      .writeHead(200, {
        'access-control-allow-origin': uiOrigin,
        'content-type': 'application/json',
        'cache-control': 'no-store',
      })
      .end(JSON.stringify({ app: proxy.appOrigin, missed } satisfies MissedAnswer))
  }

  async function sendApps(request: http.IncomingMessage, response: http.ServerResponse) {
    const apps = await findApps(toPort(request))
    response
      .writeHead(200, {
        'access-control-allow-origin': uiOrigin,
        'content-type': 'application/json',
        'cache-control': 'no-store',
      })
      .end(JSON.stringify(apps))
  }

  function sendReport(content: string | undefined, type: string, response: http.ServerResponse) {
    response
      .writeHead(content ? 200 : 404, {
        'content-type': `${content ? type : 'text/plain'}; charset=utf-8`,
        'cache-control': 'no-store',
      })
      .end(content ?? 'Nothing is recorded yet. Open firstlook and let a page finish loading.')
  }

  /** An empty page that draws stills. It may load the app's styles and images, but run no code. */
  function sendStillPage(host: string, response: http.ServerResponse) {
    response
      .writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        'content-security-policy': `default-src * data: blob: 'unsafe-inline'; script-src http://${host}${STILL_SCRIPT_PATH}; connect-src 'none'; frame-src 'none'; frame-ancestors ${uiOrigin}`,
      })
      .end(`<!doctype html><script src="${STILL_SCRIPT_PATH}" data-ui="${uiOrigin}"></script>`)
  }

  async function forwardForCopy(
    request: http.IncomingMessage,
    response: http.ServerResponse,
    copy: NonNullable<ReturnType<typeof visits.get>>,
  ) {
    const { session, script, delay, allowed } = copy
    const isOwn = isOwnRequest(request, uiOrigin)
    const visit: Parameters<typeof copy.proxy.forwardRequest>[2] = {
      script,
      session: isOwn ? session : undefined,
    }
    if (isOpenedBy(uiOrigin, request)) visit.onMissed = (missed) => (copy.missed = missed)
    let url = request.url ?? '/'
    if (url.startsWith(BACKEND_PATH)) {
      url = url.slice(BACKEND_PATH.length)
      const backend = parseBackend(url)
      if (!isOwn || !backend) return refuse(response, 'Only the page itself can use its backend')
      visit.backend = backend
      // Cookies ignore ports, but not host names.
      if (!(LOGIN_HEADER in request.headers) || backend.hostname !== 'localhost') {
        delete visit.session
      }
    }

    const { method = 'GET' } = request
    if (!READING.includes(method)) {
      // Another website could send this too, so what the user allowed is only for the page itself.
      if (!isOwn) return refuse(response, 'Only the page itself can send this')
      if (!allowed.has(url.split('?')[0]!)) {
        const query = await readQuery(request)
        if (!query) {
          response.setHeader('server-timing', `${TIMING.blocked};desc="${method}"`)
          return refuse(response, 'firstlook blocks requests that could change data')
        }
        Object.assign(visit, query)
        url += ` (${query.name})`
      }
    }
    // These stay open to announce news, such as a file that changed.
    if (!request.headers.accept?.includes('text/event-stream')) {
      waiting.add(response)
      response.on('close', () => waiting.delete(response))
    }
    if (delay?.url === url) await wait(delay.ms)
    if (!response.destroyed) copy.proxy.forwardRequest(request, response, visit)
  }

  return http
    .createServer((request, response) => {
      const name = hostname(request)
      const host = request.headers.host ?? ''
      // Any other name could be an outside site pointing its domain at this machine.
      if (name !== 'localhost' && !name.endsWith('.localhost')) {
        return refuse(response, 'Unknown host')
      }
      // Any website can send anything here. Not every request has an address that can be read.
      const address = URL.parse(request.url ?? '/', `http://${host}`)
      if (!address) return refuse(response, 'Unknown address')
      const { pathname, searchParams } = address
      if (name === 'localhost') {
        if (pathname === OPEN_PATH) return open(request, searchParams, response)
        if (pathname === REPORT_PATH) return void saveReport(request, response)
        if (pathname === BUILT_PATH) return void sendBuilt(response)
        if (pathname === MISSED_PATH) return sendMissed(host, response)
        if (pathname === APPS_PATH) return void sendApps(request, response)
        if (pathname === ORDERS_PATH) return sendOrders(response)
        if (pathname === '/record') {
          return void record(request, searchParams.get('path') ?? undefined, response)
        }
        if (pathname === '/report.md')
          return sendReport(report?.markdown, 'text/markdown', response)
        if (pathname === '/report.json') {
          return sendReport(report?.json, 'application/json', response)
        }
        response.setHeader('content-security-policy', "frame-ancestors 'none'")
        return serveUi(request, response)
      }

      const script = SCRIPTS[pathname]
      if (script) {
        request.url = script
        return serveScript(request, response)
      }
      if (pathname === STILL_PATH) return sendStillPage(host, response)
      const visit = visits.get(host)
      if (!visit) return refuse(response, 'Open this page from firstlook')
      forwardForCopy(request, response, visit).catch(() => response.destroy())
    })
    .on('upgrade', (request, socket, head) => {
      const isOwnPage =
        hostname(request).endsWith('.localhost') &&
        request.headers.origin === `http://${request.headers.host}`
      if (isOwnPage) {
        const visit = visits.get(request.headers.host ?? '')
        const { forwardUpgrade } = visit?.proxy ?? proxy
        forwardUpgrade(request, socket, head, visit?.session.jar)
      } else socket.destroy()
    })
}

/** GraphQL sends reads the same way as changes, so only what it says can tell them apart. */
async function readQuery(request: http.IncomingMessage) {
  const { 'content-type': type = '', 'content-length': length } = request.headers
  if (request.method !== 'POST' || !/^application\/(graphql\+)?json\b/.test(type)) return undefined
  if (!length || Number(length) > MAX_QUERY) return undefined
  try {
    const body = await buffer(request)
    const name = readQueryName(body.toString())
    return name && { body, name }
  } catch {
    return undefined
  }
}

/** Other websites can send requests here too, but those must not use the visitor's login. */
function isOwnRequest({ headers }: http.IncomingMessage, uiOrigin: string) {
  return headers['sec-fetch-site'] === 'same-origin' || isOpenedBy(uiOrigin, { headers })
}

/** Whether this is the page the interface asked for, and not one that page went to later. */
const isOpenedBy = (uiOrigin: string, { headers }: Pick<http.IncomingMessage, 'headers'>) =>
  headers['sec-fetch-dest'] === 'iframe' && headers.referer?.startsWith(`${uiOrigin}/`) === true

function hostname({ headers }: http.IncomingMessage) {
  return headers.host?.split(':')[0] ?? ''
}

const toPort = ({ headers }: http.IncomingMessage) => Number(headers.host?.split(':')[1] ?? 80)

function refuse(response: http.ServerResponse, reason: string) {
  response.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' }).end(reason)
}
