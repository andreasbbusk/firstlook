import type { Row } from './rows.ts'

/** The tracks of the Performance panel in DevTools. Each has one colour, everywhere. */
export type Filter = 'network' | 'paint' | 'animation' | 'shift'

/** One element on the page: its own number first, then those of what it lies in. */
export type Focus = { ids: number[]; name: string }

export const FILTERS: Record<Row['kind'], Filter> = {
  request: 'network',
  shown: 'paint',
  first: 'paint',
  main: 'paint',
  motion: 'animation',
  shift: 'shift',
}

/** No filters means everything. */
export const isWanted = (row: Row, filters: Filter[], focus: Focus | null) =>
  (!filters.length || filters.includes(FILTERS[row.kind])) &&
  (!focus || row.ids.some((id) => focus.ids.includes(id)))

/** Only this one, or everything again. While `isAdding`, next to what was there. */
export function toggleFilter(filters: Filter[], filter: Filter, isAdding: boolean) {
  const others = filters.filter((one) => one !== filter)
  const isOn = others.length < filters.length
  if (isAdding) return isOn ? others : [...others, filter]
  return isOn && !others.length ? [] : [filter]
}

export function countRows(rows: Row[], focus: Focus | null) {
  const counts: Record<Filter, number> = { network: 0, paint: 0, animation: 0, shift: 0 }
  for (const row of rows) if (isWanted(row, [], focus)) counts[FILTERS[row.kind]]++
  return counts
}
