import { create } from 'zustand'
import type { PageEvent, RecorderMessage } from '../events.ts'

export const DELAY = 1000
/** A load counts as finished when nothing has happened for this long. */
const QUIET = 1500

type State = {
  path: string
  /** Goes up by one each time the page has to load again. */
  load: number
  finished: boolean
  /** A dev server builds a page on its first visit. That load says nothing about the page. */
  isWarmUp: boolean
  /** The page as it normally loads. */
  normal: PageEvent[]
  /** The same page with one request held back. */
  delayed: { url: string; events: PageEvent[] } | null
}

type Actions = {
  loadNormally: () => void
  open: (path: string) => void
  delay: (url: string) => void
  receive: (message: RecorderMessage) => void
}

export const useFirstlook = create<State & Actions>((set, get) => {
  let timer: ReturnType<typeof setTimeout> | undefined

  function waitUntilQuiet() {
    clearTimeout(timer)
    const wait = QUIET + (get().delayed ? DELAY : 0)
    timer = setTimeout(() => {
      if (get().isWarmUp) startLoad({ normal: [], isWarmUp: false })
      else set({ finished: true })
    }, wait)
  }

  function startLoad(change: Partial<State>) {
    set(({ load }) => ({ ...change, load: load + 1, finished: false }))
    waitUntilQuiet()
  }

  function setEvents(change: (events: PageEvent[]) => PageEvent[]) {
    set(({ normal, delayed }) =>
      delayed
        ? { finished: false, delayed: { ...delayed, events: change(delayed.events) } }
        : { finished: false, normal: change(normal) },
    )
    waitUntilQuiet()
  }

  return {
    path: '/',
    load: 0,
    finished: false,
    isWarmUp: true,
    normal: [],
    delayed: null,

    loadNormally: () => startLoad({ normal: [], delayed: null }),
    open: (path) => startLoad({ path, normal: [], delayed: null, isWarmUp: true }),
    delay: (url) => startLoad({ delayed: { url, events: [] } }),

    receive: (message) => {
      if (message.type === 'events') {
        // The browser reports requests when they finish, so they can arrive out of order.
        return setEvents((events) => [...events, ...message.events].toSorted((a, b) => a.at - b.at))
      }
      // Another page cannot be compared with this one, so it starts over without the delay.
      const isOtherPage = message.path !== get().path
      if (get().delayed && isOtherPage) return get().open(message.path)
      // Only a finished page can have been left by the user. Before that, it was a redirect.
      if (get().finished && isOtherPage) set({ isWarmUp: true })
      set({ path: message.path })
      setEvents(() => [])
    },
  }
})
