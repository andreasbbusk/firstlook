import { PORT } from '../config.ts'
import { OPEN_PATH, type OpenOptions, type PointMessage, type RecorderMessage } from '../events.ts'
import { useFirstlook } from './store.ts'

const copyOrigin = `http://a.localhost:${import.meta.env.DEV ? PORT : location.port}`

export function toCopyUrl({ path, delay }: OpenOptions) {
  const params = new URLSearchParams({ path })
  if (delay) {
    params.set('delay', delay.url)
    params.set('ms', String(delay.ms))
  }
  return `${copyOrigin}${OPEN_PATH}?${params}`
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
