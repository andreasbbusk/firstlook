import { PORT } from '../config.ts'
import {
  APPS_PATH,
  BUILT_PATH,
  MISSED_PATH,
  type MissedAnswer,
  OPEN_PATH,
  type Order,
  ORDERS_PATH,
  type OpenOptions,
  type RecorderMessage,
  type RunningApp,
  type Report,
  REPORT_PATH,
  STILL_PATH,
  type StillsRequest,
  type VisitorState,
} from '../events.ts'
import { useFirstlook } from './store.ts'

const port = import.meta.env.DEV ? PORT : location.port
const copyOrigin = `http://a.localhost:${port}`

/** Where anything outside the interface can read the report. */
export const serverOrigin = `http://localhost:${port}`
export const stillUrl = copyOrigin + STILL_PATH

export function toOpenUrl({ path, port: app, visitor, delay, allowed }: OpenOptions) {
  const params = new URLSearchParams({ path, visitor })
  for (const url of allowed) params.append('allow', url)
  if (app) params.set('port', String(app))
  if (delay) {
    params.set('delay', delay.url)
    params.set('ms', String(delay.ms))
  }
  return `${serverOrigin}${OPEN_PATH}?${params}`
}

export const ownPort = Number(port)

export const findApps = () =>
  fetch(serverOrigin + APPS_PATH)
    .then((response) => response.json() as Promise<RunningApp[]>)
    .catch(() => [])

/** What the copy starts with, for its `window.name`. */
export function toVisitorState() {
  const { visitor, storage } = useFirstlook.getState()
  const isMe = visitor === 'me'
  return JSON.stringify({
    source: 'firstlook',
    ...(isMe && storage ? storage : { local: {}, session: {} }),
    // Cookies ignore ports, so these are the ones the app set in this browser.
    cookies: isMe ? document.cookie : '',
  } satisfies VisitorState)
}

/** Call before the page loads, or its first events are lost. */
export function listenToRecorder() {
  let copy: Window | null = null
  window.addEventListener('message', ({ origin, source, data }: MessageEvent<RecorderMessage>) => {
    if (origin !== copyOrigin || data?.source !== 'firstlook') return
    if (data.type === 'start') copy = source as Window
    // The page that was there before may still have something to say.
    if (source === copy) useFirstlook.getState().receive(data)
  })
  useFirstlook.subscribe(({ isDeveloping, isWarmUp, load, endWarmUp }, before) => {
    if (!isDeveloping || before.isDeveloping) return
    if (isWarmUp) {
      const end = () => endWarmUp(load)
      return void fetch(serverOrigin + BUILT_PATH).then(end, end)
    }
    copy?.postMessage(
      { source: 'firstlook', type: 'send-stills' } satisfies StillsRequest,
      copyOrigin,
    )
  })
}

/**
 * Asks the server what it sent, in case the frame has nothing in it that can say so. Not every
 * browser tells when a frame failed, so this is also asked while `isLoading`.
 */
export async function settle(load: number, isLoading = false) {
  const answer = await fetch(serverOrigin + MISSED_PATH)
    .then((response) => response.json() as Promise<MissedAnswer>)
    .catch(() => undefined)
  if (isLoading && !answer?.missed) return
  useFirstlook.getState().settle(load, answer)
}

/** The last recording that was asked for from outside. */
let order = 0

/** Lets a coding agent start a recording. The server tells when it does. */
export function listenToOrders() {
  new EventSource(serverOrigin + ORDERS_PATH).onmessage = ({ data }: MessageEvent<string>) => {
    const { id, path } = JSON.parse(data) as Order
    if (document.hidden) return send({ order: id, isHidden: true })
    const { asked, open, reload } = useFirstlook.getState()
    if (path && path !== asked) open(path)
    else reload()
    order = id
  }
}

/** Puts the report at `/report.md` and `/report.json`. */
export const publishReport = (report: { markdown: string; json: string }) =>
  send({ ...report, order })

function send(report: Report) {
  void fetch(serverOrigin + REPORT_PATH, {
    method: 'POST',
    mode: 'no-cors',
    // The answer can carry a login the app renewed, which belongs in this browser.
    credentials: 'include',
    body: JSON.stringify(report),
  })
}
