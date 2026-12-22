import { useMemo } from 'react'
import type { Film, PageEvent } from '../events.ts'
import { compare, toTimeline } from './compare.ts'
import { type Row, toRows, toScale } from './rows.ts'
import { DELAY, type State, useFirstlook } from './store.ts'
import { nameUrl } from './words.ts'
import { describeDelay, describeNormal } from './verdict.ts'

/** Everything the views show about the load on screen, worked out once. */
export type Recording = Film & {
  path: string
  finished: boolean
  /** What firstlook is doing, until the results are about the load on screen. */
  status?: string
  /** There are no results yet, not even from the last load. */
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

export function useRecording(): Recording {
  const { asked, path, normal, delayed, holding, finished, isWarmUp } = useFirstlook()
  // Playback changes the time on every frame, and none of this depends on it.
  return useMemo(
    () => toRecording({ asked, path, normal, delayed, holding, finished, isWarmUp }),
    [asked, path, normal, delayed, holding, finished, isWarmUp],
  )
}

type Source = Pick<
  State,
  'asked' | 'path' | 'normal' | 'delayed' | 'holding' | 'finished' | 'isWarmUp'
>

function toRecording(source: Source): Recording {
  const { asked, path, normal, delayed, holding, finished, isWarmUp } = source
  const { events, stills, motions } = delayed ?? normal
  const comparison =
    delayed && holding ? compare(normal.events, delayed.events, holding, DELAY) : undefined
  const rows = toRows(comparison?.events ?? toTimeline(events).map((event) => ({ event })))

  let status: string | undefined
  if (!finished) {
    status = isWarmUp ? 'Loading once so your dev server is ready…' : 'Recording your page…'
    if (holding) status = `Recording with ${nameUrl(holding)} held back…`
  }
  const isEmpty = !finished && !events.length
  let answer = [...describeRedirect(asked, path), ...describeNormal(events)]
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
