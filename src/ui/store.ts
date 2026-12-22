import { create } from 'zustand'
import type { BrowserStorage, Film, OpenOptions, PageEvent, RecorderMessage } from '../events.ts'

export const DELAY = 1000
/** A page that does not say it is quiet counts as finished when nothing happened for this long. */
const QUIET = 1500
/** How long the page gets to hand over its film. */
const PATIENCE = 2000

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
  /** Goes up by one each time someone asks for a load. Warming up and recording are one visit. */
  visit: number
  /** Whether the results are about the load on screen. Before that, they are from the last one. */
  finished: boolean
  /** The page is quiet and has to hand over what it looked like. */
  isDeveloping: boolean
  /** The request that is held back in the load on screen. */
  holding: string | null
  /** A dev server builds a page on its first visit. That load says nothing about the page. */
  isWarmUp: boolean
  /** The page as it normally loads. */
  normal: Load
  /** The same page with one request held back. */
  delayed: Load | null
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

/**
 * What a load brings is collected out of sight and shown all at once. Showing it piece by piece made
 * the interface jump on every reload, and gave the browser other work while it recorded.
 */
export const useFirstlook = create<State & Actions>((set, get) => {
  let timer: ReturnType<typeof setTimeout> | undefined
  let events: PageEvent[] = []
  let hasStarted = false

  function waitUntilQuiet() {
    clearTimeout(timer)
    const wait = QUIET + (get().holding ? DELAY : 0)
    timer = setTimeout(endLoad, wait)
  }

  function endLoad() {
    clearTimeout(timer)
    timer = undefined
    if (get().isWarmUp) return startLoad({ isWarmUp: false, visit: get().visit })
    if (!hasStarted) return showResult({ stills: [], motions: [] })
    set({ isDeveloping: true })
    timer = setTimeout(() => showResult({ stills: [], motions: [] }), PATIENCE)
  }

  function showResult(film: Film) {
    clearTimeout(timer)
    timer = undefined
    // Someone is looking at this load. What came later must not take it away.
    if (get().finished && get().time !== null) return set({ isDeveloping: false })
    const result = { events, ...film }
    set({
      ...(get().holding ? { delayed: result } : { normal: result }),
      finished: true,
      isDeveloping: false,
    })
  }

  function startLoad(change: Partial<State>) {
    events = []
    hasStarted = false
    set(({ load, visit }) => ({
      visit: visit + 1,
      holding: null,
      delayed: null,
      // Another page or visitor makes the last results wrong instead of old.
      ...(change.isWarmUp && { normal: NOTHING }),
      ...change,
      load: load + 1,
      finished: false,
      isDeveloping: false,
      time: null,
      selected: null,
    }))
    waitUntilQuiet()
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
    visit: 0,
    finished: false,
    isDeveloping: false,
    holding: null,
    isWarmUp: true,
    normal: NOTHING,
    delayed: null,
    time: null,
    rate: 0,
    selected: null,

    show: (view) => {
      const { view: before, finished, holding } = get()
      if (view === before) return
      set({ view, ...(view === 'pictures' && { time: null, selected: null }) })
      // The page gets another size here, which ends its recording. Half a load says nothing.
      if (!finished && (view === 'page' || before === 'page')) startLoad({ holding })
    },
    reload: () => startLoad({}),
    open: (path) => startLoad({ asked: path, path, isWarmUp: true }),
    visitAs: (visitor, storage) => startLoad({ visitor, storage, isWarmUp: true }),
    delay: (url) => startLoad({ holding: url }),
    toggleAllowed: (address) => {
      const others = get().allowed.filter((one) => one !== address)
      const isAllowed = others.length < get().allowed.length
      startLoad({ allowed: isAllowed ? others : [...others, address] })
    },
    goTo: (time, selected = null) => set({ time, selected }),

    receive: (message) => {
      const { finished, time, holding, isWarmUp, isDeveloping } = get()
      if (message.type === 'stills') {
        if (isDeveloping) showResult(message.film)
      } else if (message.type === 'quiet') {
        // A first visit can wait for a build that nobody announces, so it always waits longer.
        if (timer && !isWarmUp && !isDeveloping) endLoad()
      } else if (message.type === 'events') {
        // Someone is looking at this load. A page that never rests must not take it away.
        if (finished && time !== null) return
        // The browser reports requests when they finish, so they can arrive out of order.
        events = [...events, ...message.events].toSorted((a, b) => a.at - b.at)
        set({ isDeveloping: false })
        waitUntilQuiet()
      } else {
        // Another page cannot be compared with this one, so it starts over without the delay.
        const isOtherPage = message.path !== get().path
        if (holding && isOtherPage) return get().open(message.path)
        // Only a finished page can have been left by the user. Before that, it was a redirect.
        if (finished && isOtherPage) {
          set({ asked: message.path, isWarmUp: true, normal: NOTHING, visit: get().visit + 1 })
        }
        events = []
        hasStarted = true
        const { app, path, cookies } = message
        set({
          app,
          path,
          cookies,
          time: null,
          selected: null,
          finished: false,
          isDeveloping: false,
        })
        waitUntilQuiet()
      }
    },
  }
})
