import type { Row } from './rows.ts'
import { formatTime, list } from './words.ts'

/** What someone wants to look at. Each has one colour, everywhere. */
export type Filter = 'all' | 'requests' | 'enters' | 'motion' | 'jumps'

/** One element on the page: its own number first, then those of what it lies in. */
export type Focus = { ids: number[]; name: string }

const FILTERS: Record<Row['kind'], Filter> = {
  request: 'requests',
  shown: 'enters',
  first: 'enters',
  main: 'enters',
  motion: 'motion',
  shift: 'jumps',
}

export const isWanted = (row: Row, filter: Filter, focus: Focus | null) =>
  (filter === 'all' || FILTERS[row.kind] === filter) &&
  (!focus || row.ids.some((id) => focus.ids.includes(id)))

export function countRows(rows: Row[], focus: Focus | null) {
  const counts: Record<Filter, number> = { all: 0, requests: 0, enters: 0, motion: 0, jumps: 0 }
  for (const row of rows) {
    if (!isWanted(row, 'all', focus)) continue
    counts.all++
    counts[FILTERS[row.kind]]++
  }
  return counts
}

/** Whether everything that moves does so in the same time and the same way. */
export function describeTimings(rows: Row[]) {
  const timings = new Map<string, number>()
  for (const { moves, start, end } of rows) {
    if (!moves || start === end || moves.source === 'frames') continue
    const timing = `${formatTime(moves.duration)} ${moves.easing}`
    timings.set(timing, (timings.get(timing) ?? 0) + 1)
  }
  const names = [...timings].toSorted(([, a], [, b]) => b - a).map(([name]) => name)
  if (!names.length) return undefined
  return names.length === 1
    ? `Everything that comes in uses ${names[0]}.`
    : `${names.length} different timings: ${list(names, 4)}.`
}
