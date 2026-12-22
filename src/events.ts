/** An element as a person would point it out, plus where a developer can find it. */
export type Thing = {
  /** Points the element out again in the stills of the same load. */
  id: number
  tag: string
  selector: string
  text: string
}

/** Times are milliseconds since the page started loading. */
export type PageEvent =
  /**
   * `url` starts with `/` for the app and with a host for a backend on this machine. A full
   * address is another server, whose requests do not pass through firstlook. GraphQL requests
   * share one address, so theirs ends with a name: `/graphql (GetUser)`.
   */
  | {
      kind: 'request'
      at: number
      url: string
      duration: number
      status: number
      /** The method, if firstlook stopped it because it could change data. */
      blocked?: string
    }
  /** A script file. `size` is in bytes, as it was sent, and 0 when another server keeps it secret. */
  | { kind: 'script'; at: number; url: string; duration: number; size: number }
  /** `isFromHtml` tells what the server sent from what JavaScript added. */
  | { kind: 'shown'; at: number; thing: Thing; isFromHtml: boolean }
  /**
   * `score` is what the browser adds to CLS. `x` and `y` are how far each thing moved, in pixels.
   * Both are 0 when that is unknown.
   */
  | { kind: 'shift'; at: number; score: number; moved: (Thing & { x: number; y: number })[] }
  /** The first moment there was anything to see. */
  | { kind: 'first'; at: number }
  /**
   * The largest text or image so far. `addedAt` is when it came into the page, seen or not, and
   * `within` holds the numbers of the elements around it that have one. `respondedAt` is when the
   * first byte of the page came.
   */
  | {
      kind: 'main'
      at: number
      thing: Thing
      addedAt: number
      isFromHtml: boolean
      respondedAt: number
      within?: number[]
    }
  /** The first time the page read this key from the browser's storage. */
  | { kind: 'read'; at: number; storage: 'session' | 'local'; key: string }

/**
 * What the page looked like from this moment on, and what changed after it: attributes, or the words
 * in an element when `name` is empty.
 */
export type Still = {
  at: number
  html: string
  changes: { at: number; id: number; name: string; value: string | null }[]
}

/** How something moved, for people. The rest of a `Motion` is for drawing it again. */
export type Look = {
  /** `frames` is a script that writes a new style on every frame. */
  source: 'animation' | 'transition' | 'script' | 'frames'
  /** When it started to move, after its delay. */
  from: number
  /** `null` when it never stops. */
  to: number | null
  delay: number
  duration: number
  easing: string
  changes: { property: string; values: string[] }[]
}

/** Something that moved. One from the page's own CSS has a `name`, others bring their keyframes. */
export type Motion = {
  thing?: Thing
  look?: Look
  at: number
  /** When the page took it away again. */
  until?: number
  id: number
  name?: string
  keyframes?: Keyframe[]
  timing?: KeyframeAnimationOptions
}

/** Enough to draw the page as it was at any moment. */
export type Film = { stills: Still[]; motions: Motion[] }

/**
 * From a copy to the interface. `app` is the address of the user's own server, `status` what it
 * answered, and `cookies` how many the visit started with.
 */
export type RecorderMessage =
  | {
      source: 'firstlook'
      type: 'start'
      app: string
      path: string
      status: number
      cookies: number
    }
  | { source: 'firstlook'; type: 'events'; events: PageEvent[] }
  /** Nothing is loading or moving any more, so the interface does not have to wait and see. */
  | { source: 'firstlook'; type: 'quiet' }
  | { source: 'firstlook'; type: 'stills'; film: Film }

/** From the interface to a copy, once the page is finished. */
export type StillsRequest = { source: 'firstlook'; type: 'send-stills' }

/** From the interface to a still. `still` is empty while the screen was blank. */
export type DrawMessage = { source: 'firstlook' } & (
  | { type: 'draw'; still?: Still; motions: Motion[] }
  /**
   * Go to this moment, outline the things in `ids` and colour those in `tinted`. `rate` is how fast
   * time passes from there.
   */
  | { type: 'seek'; time: number; rate: number; ids: number[]; tinted: number[] }
  /** Whether the next click picks an element. */
  | { type: 'pick'; isPicking: boolean }
)

/** From a still to the interface: it can draw, or someone picked an element in it. */
export type StillMessage = { source: 'firstlook' } & (
  | { type: 'ready' }
  /** The element's number, then those of what it lies in. */
  | { type: 'picked'; ids: number[]; tag: string; text: string }
)

/** On an element in a still: the `id` of its `Thing`. */
export const THING_ATTRIBUTE = 'data-firstlook'

export type BrowserStorage = { local: Record<string, string>; session: Record<string, string> }

/** The interface gives this to a copy as its `window.name`, the only thing readable at once. */
export type VisitorState = BrowserStorage & { source: 'firstlook'; cookies: string }

/** Opening a copy through this path sets how it loads, then continues to the page itself. */
export const OPEN_PATH = '/__firstlook/open'
/** A copy asks for `http://localhost:8000/a` at this path followed by `localhost:8000/a`. */
export const BACKEND_PATH = '/__firstlook/to/'
/** Added when the page wants its cookies sent to the backend. */
export const LOGIN_HEADER = 'x-firstlook-login'
/** What the proxy tells the recorder about a request, as `Server-Timing` entries. */
export const TIMING = { name: 'firstlook-name', blocked: 'firstlook-blocked' }
/** Answers once the app's server has nothing left to build for the page. */
export const BUILT_PATH = '/__firstlook/built'
/** Tells the interface why the page it opened cannot be recorded. */
export const MISSED_PATH = '/__firstlook/missed'
export const REPORT_PATH = '/__firstlook/report'
/** The apps that run on this machine now. */
export const APPS_PATH = '/__firstlook/apps'
/** Where the interface hears that someone outside it wants a recording. */
export const ORDERS_PATH = '/__firstlook/orders'
export const STILL_PATH = '/__firstlook/still'

/** Why there is no recorder in the page: the app's server never sent one it could go in. */
export type Missed =
  | { reason: 'down' | 'broken' }
  /** The app sent the visitor to another site. */
  | { reason: 'away'; site: string }
  | { reason: 'no-page'; status: number; type: string }

/** A recording someone asked for from outside the interface. Without a path, of the same page. */
export type Order = { id: number; path?: string }

/** `order` is the last one this is an answer to. */
export type Report =
  | { order: number; markdown: string; json: string }
  /** Nobody can see the page, so the browser does not draw it. */
  | { order: number; isHidden: true }

export type MissedAnswer = {
  /** The address of the user's own server. */
  app: string
  missed: Missed | null
}

/** Something that listens on this machine, named after the folder it was started from. */
export type RunningApp = { port: number; name: string; folder: string }

export type OpenOptions = {
  path: string
  /** Another app than before. The server remembers it. */
  port?: number
  /** With the cookies this browser has for `localhost`, or as someone who was never here. */
  visitor: 'me' | 'new'
  delay?: { url: string; ms: number }
  /** Addresses that may be written to, because the user says they only read. */
  allowed: string[]
}
