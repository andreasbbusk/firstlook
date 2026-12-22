import http from 'node:http'
import { fileURLToPath } from 'node:url'
import sirv from 'sirv'
import { createProxy } from './proxy.ts'

type Options = {
  targetPort: number
  /** Folder with the built interface and recorder. */
  assets: URL
  /** The only origin that may receive recordings. */
  uiOrigin: string
}

const RECORDER_PATH = '/__firstlook/recorder.js'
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
      // shortcut: a copy never writes, so login inside it fails; allow it when real apps need it
      if (!READING.includes(request.method ?? '')) {
        return refuse(response, 'firstlook blocks requests that could change data')
      }
      forwardRequest(request, response)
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
