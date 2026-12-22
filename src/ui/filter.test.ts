import { expect, test } from 'vite-plus/test'
import { countRows, isWanted, toggleFilter } from './filter.ts'
import type { Row } from './rows.ts'

const row = (kind: Row['kind'], ids: number[] = []): Row => ({
  kind,
  term: '',
  start: 0,
  end: 0,
  label: '',
  detail: '',
  ids,
})

test('narrows down by track and by element, also when only its parent moved', () => {
  const rows = [
    row('request'),
    row('first'),
    row('shown', [1]),
    row('motion', [2]),
    row('shift', [9]),
  ]
  expect(countRows(rows, null)).toEqual({ network: 1, paint: 2, animation: 1, shift: 1 })
  const focus = { ids: [2, 1], name: 'A' }
  expect(rows.map((one) => isWanted(one, [], focus))).toEqual([false, false, true, true, false])
  expect(isWanted(rows[2]!, ['animation'], focus)).toBe(false)
  expect(rows.filter((one) => isWanted(one, ['network', 'animation'], null))).toHaveLength(2)
})

test('shows one track, adds another, and goes back to everything', () => {
  expect(toggleFilter(['network'], 'paint', false)).toEqual(['paint'])
  expect(toggleFilter(['network'], 'paint', true)).toEqual(['network', 'paint'])
  expect(toggleFilter(['network', 'paint'], 'paint', false)).toEqual(['paint'])
  expect(toggleFilter(['network', 'paint'], 'paint', true)).toEqual(['network'])
  expect(toggleFilter(['paint'], 'paint', false)).toEqual([])
})
