import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import type { Film, PageEvent } from '../events.ts'
import { compare, toTimeline } from './compare.ts'
import { type Row, toRows, toScale } from './rows.ts'
import { DELAY, type State, useFirstlook } from './store.ts'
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
  /** Whether the results are from the load with the request held back. */
  isCompared: boolean
  /** When there was first anything to see. */
  firstAt: number
  span: number
  step: number
}

type Source = Pick<
  State,
  | 'app'
  | 'asked'
  | 'path'
  | 'normal'
  | 'delayed'
  | 'holding'
  | 'finished'
  | 'isWarmUp'
  | 'missed'
  | 'status'
>

export function useRecording(): Recording {
  // Playback changes the time on every frame, and none of this depends on it.
  const source = useFirstlook(
    useShallow(
      ({
        app,
        asked,
        path,
        normal,
        delayed,
        holding,
        finished,
        isWarmUp,
        missed,
        status,
      }): Source => ({
        app,
        asked,
        path,
        normal,
        delayed,
        holding,
        finished,
        isWarmUp,
        missed,
        status,
      }),
    ),
  )
  return useMemo(() => toRecording(source), [source])
}

function toRecording(source: Source): Recording {
  const { app, asked, path, normal, delayed, holding, finished, isWarmUp, missed } = source
  const { events, stills, motions } = delayed ?? normal
  const comparison =
    delayed && holding ? compare(normal.events, delayed.events, holding, DELAY) : undefined
  const rows = toRows(comparison?.events ?? toTimeline(events).map((event) => ({ event })))

  let status: string | undefined
  if (!finished) {
    status = isWarmUp ? 'Getting your dev server ready…' : 'Recording your page…'
    if (holding) status = `Recording with ${nameUrl(holding)} held back…`
  }
  const isEmpty = !events.length
  let answer = [
    ...describeRedirect(asked, path),
    ...describeStatus(source.status, path),
    ...describeNormal(events),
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
    isCompared: comparison !== undefined,
    firstAt: events.find(({ kind }) => kind === 'first')?.at ?? 0,
    ...toScale(rows),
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
