import { create } from 'zustand'
import type { BrowserStorage, Film, OpenOptions, PageEvent, RecorderMessage } from '../events.ts'

export const DELAY = 1000
/** A load counts as finished when nothing has happened for this long. */
const QUIET = 1500

/**
 * `overview` explains the load, `page` gives the page the whole window, and `pictures` shows every
 * moment side by side.
 */
export type View = 'overview' | 'page' | 'pictures'

export type Load = { events: PageEvent[] } & Film

const NOTHING: Load = { events: [], stills: [], motions: [] }

export type State = {
  view: View
  /** The address of the user's own server. Known once the page has started. */
  app: string
  /** The page the user asked for. */
  asked: string
  /** The page the app opened, which can be a login page instead. */
  path: string
  visitor: OpenOptions['visitor']
  /** How many cookies the visit started with. */
  cookies: number
  /** What the user brought from the app's own tab. Only ever kept in memory. */
  storage: BrowserStorage | null
  /** Addresses the user lets through, although firstlook would block them. */
  allowed: string[]
  /** Goes up by one each time the page has to load again. */
  load: number
  finished: boolean
  /** A dev server builds a page on its first visit. That load says nothing about the page. */
  isWarmUp: boolean
  /** The page as it normally loads. */
  normal: Load
  /** The same page with one request held back. */
  delayed: ({ url: string } & Load) | null
  /** The moment on screen. `null` is the live page. */
  time: number | null
  /** How fast the moment on screen moves. 0 while nothing plays. */
  rate: number
  /** The row the user picked. */
  selected: number | null
}

type Actions = {
  show: (view: View) => void
  reload: () => void
  open: (path: string) => void
  visitAs: (visitor: State['visitor'], storage: State['storage']) => void
  delay: (url: string) => void
  /** Lets an address through, or blocks it again. */
  toggleAllowed: (address: string) => void
  goTo: (time: number | null, selected?: number | null) => void
  receive: (message: RecorderMessage) => void
}

export const useFirstlook = create<State & Actions>((set, get) => {
  let timer: ReturnType<typeof setTimeout> | undefined

  function waitUntilQuiet() {
    clearTimeout(timer)
    const wait = QUIET + (get().delayed ? DELAY : 0)
    timer = setTimeout(() => {
      if (get().isWarmUp) startLoad({ isWarmUp: false })
      else set({ finished: true })
    }, wait)
  }

  function startLoad(change: Partial<State>) {
    set(({ load }) => ({
      normal: NOTHING,
      delayed: null,
      ...change,
      load: load + 1,
      finished: false,
      time: null,
      selected: null,
    }))
    waitUntilQuiet()
  }

  function setLoad(change: (load: Load) => Partial<Load>) {
    set(({ normal, delayed }) =>
      delayed
        ? { delayed: { ...delayed, ...change(delayed) } }
        : { normal: { ...normal, ...change(normal) } },
    )
  }

  return {
    view: 'overview',
    app: '',
    asked: '/',
    path: '/',
    visitor: 'me',
    cookies: 0,
    storage: null,
    allowed: [],
    load: 0,
    finished: false,
    isWarmUp: true,
    normal: NOTHING,
    delayed: null,
    time: null,
    rate: 0,
    selected: null,

    show: (view) => {
      const { view: before, finished, normal, delayed } = get()
      if (view === before) return
      set({ view, ...(view === 'pictures' && { time: null, selected: null }) })
      // The page gets another size here, which ends its recording. Half a load says nothing.
      if (!finished && (view === 'page' || before === 'page')) {
        startLoad(delayed ? { normal, delayed: { url: delayed.url, ...NOTHING } } : {})
      }
    },
    reload: () => startLoad({}),
    open: (path) => startLoad({ asked: path, path, isWarmUp: true }),
    visitAs: (visitor, storage) => startLoad({ visitor, storage, isWarmUp: true }),
    delay: (url) => startLoad({ normal: get().normal, delayed: { url, ...NOTHING } }),
    toggleAllowed: (address) => {
      const others = get().allowed.filter((one) => one !== address)
      const isAllowed = others.length < get().allowed.length
      startLoad({ allowed: isAllowed ? others : [...others, address] })
    },
    goTo: (time, selected = null) => set({ time, selected }),

    receive: (message) => {
      if (message.type === 'stills') return setLoad(() => message.film)
      if (message.type === 'events') {
        // Someone is looking at this load. A page that never rests must not take it away.
        if (get().finished && get().time !== null) return
        // The browser reports requests when they finish, so they can arrive out of order.
        setLoad(({ events }) => ({
          events: [...events, ...message.events].toSorted((a, b) => a.at - b.at),
        }))
      } else {
        // Another page cannot be compared with this one, so it starts over without the delay.
        const isOtherPage = message.path !== get().path
        if (get().delayed && isOtherPage) return get().open(message.path)
        // Only a finished page can have been left by the user. Before that, it was a redirect.
        if (get().finished && isOtherPage) set({ asked: message.path, isWarmUp: true })
        const { app, path, cookies } = message
        set({ app, path, cookies, time: null, selected: null })
        setLoad(() => NOTHING)
      }
      set({ finished: false })
      waitUntilQuiet()
    },
  }
})
