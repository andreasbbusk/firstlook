import type { PageEvent } from '../events.ts'
import { findAnswerBefore } from './explain.ts'
import type { Filter, Focus } from './filter.ts'
import { describeTimings } from './moves.ts'
import type { Recording } from './recording.ts'
import type { Row } from './rows.ts'
import { findJump } from './verdict.ts'
import { formatTime, list } from './words.ts'

/** Elements that come in closer together than this read as one step, in milliseconds. */
const STEP = 100

type Source = Pick<Recording, 'answer' | 'rows' | 'events' | 'firstAt' | 'isEmpty' | 'heldBack'>

/** The answer to what someone looks at now. The headline first. */
export function summarize(recording: Source, filters: Filter[], focus: Focus | null): string[] {
  const { answer, rows, events, firstAt, isEmpty, heldBack } = recording
  if (isEmpty || heldBack) return answer
  if (focus) return [focus.name]
  const [filter, ...others] = filters
  if (!filter || others.length) return answer
  switch (filter) {
    case 'network':
      return summarizeNetwork(rows)
    case 'paint':
      return summarizePaint(rows, firstAt)
    case 'animation':
      return describeTimings(rows)
    case 'shift':
      return summarizeShifts(events, firstAt)
  }
}

/** Waiting this long for another request is worth a change, in milliseconds. */
const COSTLY = 100

function summarizeNetwork(rows: Row[]) {
  const requests = rows.filter(({ kind }) => kind === 'request')
  const last = (row: Row) => row.end - row.start
  const [slowest] = requests.toSorted((a, b) => last(b) - last(a))
  if (!slowest) return ['No fetch or XHR while the page loads.']
  const queued = requests.flatMap((row) => {
    const before = findAnswerBefore(row, requests)
    return before && last(before) >= COSTLY ? [{ row, before }] : []
  })
  const [worst] = queued.toSorted((a, b) => last(b.before) - last(a.before))
  return [
    worst
      ? `${worst.row.label} waited ${formatTime(last(worst.before))} for ${worst.before.label}.`
      : `No request waited long for another.`,
    worst
      ? 'If it doesn’t need that answer, send both at once.'
      : `The slowest is ${slowest.label}, with ${formatTime(last(slowest))}.`,
  ]
}

function summarizePaint(rows: Row[], firstAt: number) {
  const shown = rows.filter(({ kind }) => kind === 'shown')
  if (!shown.length) return ['Nothing entered the page.']
  const late = shown.filter(({ start }) => start > firstAt)
  const steps = late
    .map(({ start }) => start)
    .filter((start, index, all) => !index || start - all[index - 1]! >= STEP)
  const isAll = (isFromHtml: boolean) => shown.every((row) => row.isFromHtml === isFromHtml)
  return [
    steps.length
      ? `Content was added in ${steps.length} ${steps.length === 1 ? 'step' : 'steps'} after FCP.`
      : 'Everything was in the DOM before FCP.',
    ...(steps.length ? [`At ${list(steps.map(formatTime), 4)}.`] : []),
    isAll(false)
      ? 'JavaScript added all of it, so nothing shows until it runs.'
      : isAll(true)
        ? 'All of it was in the HTML from your server.'
        : `JavaScript added ${list(shown.filter((row) => !row.isFromHtml).map(({ label }) => label))}.`,
  ]
}

function summarizeShifts(events: PageEvent[], firstAt: number) {
  const shifts = events.filter(({ kind }) => kind === 'shift')
  if (!shifts.length) return ['No layout shifts.']
  const jump = findJump(events, firstAt)
  return jump ? [jump.what, jump.why] : ['Nothing moved far enough to notice after FCP.']
}

/** CLS as browsers count it: the worst group of shifts less than 1 s apart, at most 5 s long. */
export function toCls(events: PageEvent[]) {
  let worst = 0
  let group = { from: -Infinity, to: -Infinity, score: 0 }
  for (const event of events) {
    if (event.kind !== 'shift') continue
    const { at, score } = event
    const isSame = at - group.to < 1000 && at - group.from < 5000
    group = isSame ? { ...group, to: at, score: group.score + score } : { from: at, to: at, score }
    worst = Math.max(worst, group.score)
  }
  return worst
}
