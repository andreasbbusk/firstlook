import { PORT } from '../config.ts'
import { OPEN_PATH, type OpenOptions, type RecorderMessage } from '../events.ts'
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

/** Call before the page loads, or its first events are lost. */
export function listenToRecorder() {
  window.addEventListener('message', ({ origin, data }: MessageEvent<RecorderMessage>) => {
    if (origin === copyOrigin && data?.source === 'firstlook') {
      useFirstlook.getState().receive(data)
    }
  })
}
