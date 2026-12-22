import { PORT } from '../config.ts'
import {
  OPEN_PATH,
  type OpenOptions,
  type RecorderMessage,
  STILL_PATH,
  type StillsRequest,
  type VisitorState,
} from '../events.ts'
import { useFirstlook } from './store.ts'

const port = import.meta.env.DEV ? PORT : location.port
const copyOrigin = `http://a.localhost:${port}`

const serverOrigin = `http://localhost:${port}`
export const stillUrl = copyOrigin + STILL_PATH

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

/** Call before the page loads, or its first events are lost. */
export function listenToRecorder() {
  let copy: Window | null = null
  window.addEventListener('message', ({ origin, source, data }: MessageEvent<RecorderMessage>) => {
    if (origin !== copyOrigin || data?.source !== 'firstlook') return
    if (data.type === 'start') copy = source as Window
    // The page that was there before may still have something to say.
    if (source === copy) useFirstlook.getState().receive(data)
  })
  useFirstlook.subscribe(({ finished }, before) => {
    if (!finished || before.finished) return
    copy?.postMessage(
      { source: 'firstlook', type: 'send-stills' } satisfies StillsRequest,
      copyOrigin,
    )
  })
}
