import type { PageEvent, Still } from '../events.ts'
import { compare, toTimeline } from './compare.ts'
import { type Row, toRows, toScale } from './rows.ts'
import { DELAY, useFirstlook } from './store.ts'
import { nameUrl } from './words.ts'
import { describeDelay, describeNormal } from './verdict.ts'

/** Everything the views show about the load on screen, worked out once. */
export type Recording = {
  path: string
  finished: boolean
  answer: string[]
  rows: Row[]
  events: PageEvent[]
  stills: Still[]
  heldBack?: string
  /** When there was first anything to see. */
  firstAt: number
  span: number
  step: number
}

export function useRecording(): Recording {
  const { asked, path, normal, delayed, finished, isWarmUp } = useFirstlook()
  const { events, stills } = delayed ?? normal
  const comparison = delayed && compare(normal.events, delayed.events, delayed.url, DELAY)
  const rows = toRows(comparison?.events ?? toTimeline(events).map((event) => ({ event })))

  let answer = [isWarmUp ? 'Loading once so your dev server is ready…' : 'Recording your page…']
  if (delayed) answer = [`Loading again with ${nameUrl(delayed.url)} held back…`]
  if (finished) {
    answer = comparison
      ? describeDelay(delayed.url, DELAY, comparison)
      : [...describeRedirect(asked, path), ...describeNormal(events)]
  }

  return {
    path,
    finished,
    answer,
    rows,
    events,
    stills,
    heldBack: delayed?.url,
    firstAt: events.find(({ kind }) => kind === 'first')?.at ?? 0,
    ...toScale(rows),
  }
}

export function describeRedirect(asked: string, path: string) {
  const withoutQuery = (address: string) => address.split('?')[0]
  if (withoutQuery(asked) === withoutQuery(path)) return []
  return [
    `Your app opened ${path} instead of ${asked}.`,
    'If you need to be logged in, log in on your app’s own tab, then reload here.',
  ]
}
