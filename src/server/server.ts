import http from 'node:http'
import { fileURLToPath } from 'node:url'
import sirv from 'sirv'
import { OPEN_PATH } from '../events.ts'
import { createProxy } from './proxy.ts'

type Options = {
  targetPort: number
  /** Folder with the built interface and recorder. */
  assets: URL
  /** The only origin that may receive recordings. */
  uiOrigin: string
}

const RECORDER_PATH = '/__firstlook/recorder.js'
const MAX_DELAY = 10_000
const READING = ['GET', 'HEAD', 'OPTIONS']

/**
 * `localhost` serves the interface. Every `<name>.localhost` serves its own copy of the app,
 * so copies do not share cookies or local storage.
 */
export function createServer({ targetPort, assets, uiOrigin }: Options) {
  // `dev` reads files on request: during development the built interface does not exist.
  const serveUi = sirv(fileURLToPath(new URL('ui', assets)), { single: true, dev: true })
  const serveRecorder = sirv(fileURLToPath(assets), { dev: true })
  const { forwardRequest, forwardUpgrade } = createProxy(
    targetPort,
    `<script src="${RECORDER_PATH}" data-ui="${uiOrigin}"></script>`,
  )

  /** The request each copy holds back, by host. */
  const delays = new Map<string, { url: string; ms: number }>()

  /** Changes how a copy loads and sends it on to the page, so the interface needs no other API. */
  function open(host: string, params: URLSearchParams, response: http.ServerResponse) {
    const page = new URL(params.get('path') ?? '/', `http://${host}`)
    if (page.host !== host) return refuse(response, 'Only pages in your app can be opened')
    const url = params.get('delay')
    const ms = Number(params.get('ms'))
    if (url && ms > 0 && ms <= MAX_DELAY) delays.set(host, { url, ms })
    else delays.delete(host)
    response
      .writeHead(302, { location: page.pathname + page.search, 'cache-control': 'no-store' })
      .end()
  }

  return http
    .createServer((request, response) => {
      const name = hostname(request)
      if (name === 'localhost') return serveUi(request, response)
      // Any other name could be an outside site pointing its domain at this machine.
      if (!name.endsWith('.localhost')) return refuse(response, 'Unknown host')
      if (request.url === RECORDER_PATH) {
        request.url = '/recorder.js'
        return serveRecorder(request, response)
      }
      const host = request.headers.host ?? ''
      const { pathname, searchParams } = new URL(request.url ?? '/', `http://${host}`)
      if (pathname === OPEN_PATH) return open(host, searchParams, response)
      // shortcut: a copy never writes, so login inside it fails; allow it when real apps need it
      if (!READING.includes(request.method ?? '')) {
        return refuse(response, 'firstlook blocks requests that could change data')
      }
      const delay = delays.get(host)
      if (!delay || delay.url !== request.url) return forwardRequest(request, response)
      setTimeout(() => {
        if (!response.destroyed) forwardRequest(request, response)
      }, delay.ms)
    })
    .on('upgrade', (request, socket, head) => {
      const isOwnPage =
        hostname(request).endsWith('.localhost') &&
        request.headers.origin === `http://${request.headers.host}`
      if (isOwnPage) forwardUpgrade(request, socket, head)
      else socket.destroy()
    })
}

function hostname({ headers }: http.IncomingMessage) {
  return headers.host?.split(':')[0] ?? ''
}

function refuse(response: http.ServerResponse, reason: string) {
  response.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' }).end(reason)
}
