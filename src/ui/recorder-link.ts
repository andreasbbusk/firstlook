import { PORT } from '../config.ts'
import type { RecorderMessage } from '../events.ts'
import { useRecording } from './store.ts'

export const copyOrigin = `http://a.localhost:${import.meta.env.DEV ? PORT : location.port}`

/** Call before the page loads, or its first events are lost. */
export function listenToRecorder() {
  window.addEventListener('message', ({ origin, data }: MessageEvent<RecorderMessage>) => {
    if (origin === copyOrigin && data?.source === 'firstlook') {
      useRecording.getState().receive(data)
    }
  })
}
