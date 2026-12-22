import { useMemo } from 'react'
import type { Film, PageEvent } from '../events.ts'
import { compare, toTimeline } from './compare.ts'
import { toMoveRows } from './moves.ts'
import { toParts } from './lcp.ts'
import { type Row, toRows, toScale, toScriptRows } from './rows.ts'
import { DELAY, type State, usePick } from './store.ts'
import { nameUrl } from './words.ts'
import { describeDelay, describeMissed, describeNormal, describeStatus } from './verdict.ts'

/** Everything the views show about the load on screen, worked out once. */
export type Recording = Film & {
  path: string
  finished: boolean
  /** What firstlook is doing, until the results are about the load on screen. */
  status?: string
  /** There is nothing to show, not even from the last load. */
  isEmpty: boolean
  answer: string[]
  rows: Row[]
  events: PageEvent[]
  heldBack?: string
  /** When there was first anything to see. */
  firstAt: number
  span: number
}

/** What a recording is made of. */
const SOURCE = [
  'app',
  'asked',
  'path',
  'status',
  'normal',
  'delayed',
  'holding',
  'finished',
  'isWarmUp',
  'missed',
] as const

type Source = Pick<State, (typeof SOURCE)[number]>

export function useRecording(): Recording {
  const source = usePick(...SOURCE)
  return useMemo(() => toRecording(source), [source])
}

function toRecording(source: Source): Recording {
  const {
    app,
    asked,
    path,
    normal,
    delayed,
    holding,
    finished,
    isWarmUp,
    missed,
    status: answered,
  } = source
  const { events, stills, motions } = delayed ?? normal
  const comparison =
    delayed && holding ? compare(normal.events, delayed.events, holding, DELAY) : undefined
  const moveRows = toMoveRows(motions)
  const rows = [
    ...toRows(comparison?.events ?? toTimeline(events).map((event) => ({ event }))),
    ...toScriptRows(events),
    ...moveRows,
  ]
    .map((row) => (row.kind === 'main' ? { ...row, parts: toParts(events, moveRows) } : row))
    .toSorted((a, b) => a.start - b.start)

  let status: string | undefined
  if (!finished) {
    status = isWarmUp ? 'Getting your dev server ready…' : 'Recording your page…'
    if (holding) status = `Recording with ${nameUrl(holding)} delayed…`
  }
  const isEmpty = !events.length
  let answer = [
    ...describeRedirect(asked, path),
    ...describeStatus(answered, path),
    ...describeNormal(events, moveRows),
  ]
  if (isEmpty) answer = describeMissed(missed, app)
  if (comparison && holding) answer = describeDelay(holding, DELAY, comparison)
  if (isEmpty && status) answer = [status]

  return {
    path,
    finished,
    status,
    isEmpty,
    answer,
    rows,
    events,
    stills,
    motions,
    heldBack: holding ?? undefined,
    firstAt: events.find(({ kind }) => kind === 'first')?.at ?? 0,
    span: toScale(rows).span,
  }
}

export function describeRedirect(asked: string, path: string) {
  const withoutQuery = (address: string) => address.split('?')[0]
  if (withoutQuery(asked) === withoutQuery(path)) return []
  return [
    `Your app opened ${path} instead of ${asked}.`,
    'Logged out? Log in on your app’s own tab, then reload.',
  ]
}
