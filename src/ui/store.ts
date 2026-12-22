import { create } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import type {
  BrowserStorage,
  Film,
  Missed,
  MissedAnswer,
  OpenOptions,
  PageEvent,
  RecorderMessage,
} from '../events.ts'

import type { Filter, Focus } from './filter.ts'

export const DELAY = 1000
/** A page that does not say it is quiet counts as finished when nothing happened for this long. */
const QUIET = 1500
/** A warm-up only has to ask for every file, so it does not wait for what moves. */
const WARM_UP_QUIET = 600
/** How long the page gets to hand over its film. */
const PATIENCE = 2000

/**
 * `overview` explains the load, and `page` gives the page the whole window.
 */
export type View = 'overview' | 'page'

export type Load = { events: PageEvent[] } & Film

const NOTHING: Load = { events: [], stills: [], motions: [] }

export type Range = { from: number; to: number }

export type State = {
  view: View
  /** The address of the user's own server. Known once the page has started. */
  app: string
  /** The app this load has to switch to. The server remembers it for the next ones. */
  port: number | undefined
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
  /** The page is quiet. Now it hands over what it looked like, or the server finishes building. */
  isDeveloping: boolean
  /** The request that is held back in the load on screen. */
  holding: string | null
  /** A dev server builds a page on its first visit. That load says nothing about the page. */
  isWarmUp: boolean
  /** The pages that were built already, as `toVisit` names them. */
  built: string[]
  /** What the app's server answered, as a number. */
  status: number
  /** Why there was nothing to record, if the server knows. */
  missed: Missed | null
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
  /** What to look at, out of everything that happened. Empty means all of it. */
  filters: Filter[]
  /** Only what happened to this element. */
  focus: Focus | null
  /** The next click on the page picks an element. */
  isPicking: boolean
  /** The part of the time axis that fills the timeline. `null` is all of it. */
  zoom: Range | null
  /** The page loads again while a row was open. It opens again when the new results have it. */
  isReturning: boolean
  playing: boolean
  /** Plays only this part, over and over. */
  part: Range | null
}

type Actions = {
  look: (change: Partial<Pick<State, 'filters' | 'focus' | 'isPicking'>>) => void
  zoomTo: (zoom: Range | null) => void
  show: (view: View) => void
  reload: () => void
  /** With a port, in another app. */
  open: (path: string, port?: number) => void
  visitAs: (visitor: State['visitor'], storage: State['storage']) => void
  delay: (url: string) => void
  /** Lets an address through, or blocks it again. */
  toggleAllowed: (address: string) => void
  goTo: (time: number | null, selected?: number | null) => void
  playPart: (from: number, to: number) => void
  receive: (message: RecorderMessage) => void
  /** The server has nothing left to build for this load. */
  endWarmUp: (load: number) => void
  /** The frame has loaded something. If that has no recorder in it, this says why. */
  settle: (load: number, answer?: MissedAnswer) => void
}

/** What belongs to one app. Another one must not get its storage, and has built nothing yet. */
const OTHER_APP = { built: [], storage: null, allowed: [] }

/** A page can be another one for another visitor, so each of them builds their own. */
const toVisit = (path: string, visitor: State['visitor']) => `${visitor} ${path.split('?')[0]}`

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
    const { isWarmUp, holding } = get()
    const wait = isWarmUp ? WARM_UP_QUIET : QUIET + (holding ? DELAY : 0)
    timer = setTimeout(endLoad, wait)
  }

  function endLoad() {
    clearTimeout(timer)
    timer = undefined
    if (!hasStarted) return showResult({ stills: [], motions: [] })
    set({ isDeveloping: true })
    if (get().isWarmUp) return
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

  const isBuilt = (path: string, visitor: State['visitor']) =>
    get().built.includes(toVisit(path, visitor))

  function startLoad(change: Partial<State>) {
    clearTimeout(timer)
    timer = undefined
    events = []
    hasStarted = false
    const { asked, visitor } = { ...get(), ...change }
    set(({ load, visit }) => ({
      visit: visit + 1,
      port: undefined,
      holding: null,
      delayed: null,
      isWarmUp: !isBuilt(asked, visitor),
      load: load + 1,
      finished: false,
      isDeveloping: false,
      missed: null,
      time: null,
      selected: null,
      // Another load numbers its elements again.
      focus: null,
      isPicking: false,
      playing: false,
      part: null,
      zoom: null,
      isReturning: false,
      ...change,
    }))
  }

  // Another page or visitor makes the last results wrong instead of old, so those start empty.
  return {
    view: 'overview',
    app: '',
    port: undefined,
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
    built: [],
    status: 200,
    missed: null,
    normal: NOTHING,
    delayed: null,
    time: null,
    rate: 0,
    selected: null,
    filters: [],
    focus: null,
    isPicking: false,
    zoom: null,
    isReturning: false,
    playing: false,
    part: null,

    look: (change) =>
      set({ ...change, selected: null, isReturning: false, playing: false, part: null }),
    zoomTo: (zoom) => set({ zoom }),
    show: (view) => {
      const { finished, holding } = get()
      if (view === get().view) return
      set({ view })
      // The page gets another size here, which ends its recording. Half a load says nothing.
      if (!finished) startLoad({ holding })
    },
    reload: () => startLoad({ zoom: get().zoom, isReturning: get().selected !== null }),
    open: (path, port) => {
      if (port) set({ ...OTHER_APP, app: `http://localhost:${port}` })
      startLoad({ asked: path, path, port, normal: NOTHING })
    },
    visitAs: (visitor, storage) => startLoad({ visitor, storage, normal: NOTHING }),
    delay: (url) => startLoad({ holding: url }),
    toggleAllowed: (address) => {
      const others = get().allowed.filter((one) => one !== address)
      const isAllowed = others.length < get().allowed.length
      startLoad({ allowed: isAllowed ? others : [...others, address] })
    },
    // Moving through the load keeps the open row, or the panel would change under the hand.
    goTo: (time, selected = time === null ? null : get().selected) =>
      set({
        time,
        selected,
        isReturning: false,
        playing: false,
        part: null,
      }),
    playPart: (from, to) => set({ time: from, playing: true, part: { from, to } }),

    receive: (message) => {
      // The page that was there before can still have something to say.
      if (!hasStarted && message.type !== 'start') return
      const { finished, time, holding, isDeveloping } = get()
      if (message.type === 'stills') {
        if (isDeveloping && !get().isWarmUp) showResult(message.film)
      } else if (message.type === 'quiet') {
        if (timer && !isDeveloping) endLoad()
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
          const isWarmUp = !isBuilt(message.path, get().visitor)
          set({ asked: message.path, isWarmUp, normal: NOTHING, visit: get().visit + 1 })
        }
        // firstlook was started again for another app, or another tab switched.
        if (get().app && message.app !== get().app) {
          set({ ...OTHER_APP, isWarmUp: true, normal: NOTHING })
        }
        events = []
        hasStarted = true
        const { app, path, status, cookies } = message
        set({
          app,
          path,
          status,
          cookies,
          time: null,
          // The dev server also reloads the page, after a change in the code.
          isReturning: !isOtherPage && (get().isReturning || get().selected !== null),
          ...(isOtherPage && { zoom: null }),
          selected: null,
          focus: null,
          isPicking: false,
          playing: false,
          part: null,
          missed: null,
          finished: false,
          isDeveloping: false,
        })
        waitUntilQuiet()
      }
    },
    endWarmUp: (ended) => {
      const { load, isDeveloping, isWarmUp, asked, path, visitor, built, visit, isReturning } =
        get()
      if (ended !== load || !isDeveloping || !isWarmUp) return
      const visits = [toVisit(asked, visitor), toVisit(path, visitor)]
      set({ built: [...new Set([...built, ...visits])] })
      startLoad({ visit, isReturning })
    },
    settle: (load, answer) => {
      if (hasStarted || load !== get().load) return
      if (answer) set(answer)
      if (answer?.missed) endLoad()
      else waitUntilQuiet()
    },
  }
})

/** Only these parts of the store. During playback the rest changes on every frame. */
export const usePick = <Key extends keyof (State & Actions)>(...keys: Key[]) =>
  useFirstlook(
    useShallow(
      (state) =>
        Object.fromEntries(keys.map((key) => [key, state[key]])) as Pick<typeof state, Key>,
    ),
  )
