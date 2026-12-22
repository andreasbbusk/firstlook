/** An element as a person would point it out, plus where a developer can find it. */
export type Thing = {
  tag: string
  selector: string
  text: string
}

/** Times are milliseconds since the page started loading. */
export type PageEvent =
  | { kind: 'request'; at: number; url: string; duration: number; status: number }
  | { kind: 'shown'; at: number; thing: Thing }
  /** `x` and `y` are how far each thing moved, in pixels. Both are 0 when that is unknown. */
  | { kind: 'shift'; at: number; moved: (Thing & { x: number; y: number })[] }

export type RecorderMessage =
  | { source: 'firstlook'; type: 'start'; path: string }
  | { source: 'firstlook'; type: 'events'; events: PageEvent[] }

/** Opening a copy through this path sets how it loads, then continues to the page itself. */
export const OPEN_PATH = '/__firstlook/open'

export type OpenOptions = { path: string; delay?: { url: string; ms: number } }
