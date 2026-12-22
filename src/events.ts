/** Times are milliseconds since the page started loading. */
export type PageEvent =
  | { kind: 'request'; at: number; url: string; duration: number; status: number }
  | { kind: 'shown'; at: number; target: string; text: string }
  | { kind: 'shift'; at: number; score: number; targets: string[] }

export type RecorderMessage =
  | { source: 'firstlook'; type: 'start' }
  | { source: 'firstlook'; type: 'events'; events: PageEvent[] }
