import { PORT } from '../config.ts'
import {
  OPEN_PATH,
  type OpenOptions,
  type PointMessage,
  type RecorderMessage,
  type VisitorState,
} from '../events.ts'
import { useFirstlook } from './store.ts'

const port = import.meta.env.DEV ? PORT : location.port
const copyOrigin = `http://a.localhost:${port}`
const serverOrigin = `http://localhost:${port}`

export function toOpenUrl({ path, visitor, delay }: OpenOptions) {
  const params = new URLSearchParams({ path, visitor })
  if (delay) {
    params.set('delay', delay.url)
    params.set('ms', String(delay.ms))
  }
  return `${serverOrigin}${OPEN_PATH}?${params}`
}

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

let copy: MessageEventSource | null = null

/** Outlines things in the page on screen. */
export function pointAt(ids: number[]) {
  const message: PointMessage = { source: 'firstlook', type: 'point', ids }
  copy?.postMessage(message, { targetOrigin: copyOrigin })
}

/** Call before the page loads, or its first events are lost. */
export function listenToRecorder() {
  window.addEventListener('message', ({ origin, source, data }: MessageEvent<RecorderMessage>) => {
    if (origin === copyOrigin && data?.source === 'firstlook') {
      copy = source
      useFirstlook.getState().receive(data)
    }
  })
}
