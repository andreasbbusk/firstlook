import { expect, test } from 'vite-plus/test'
import { countRows, describeTimings, isWanted } from './filter.ts'
import type { Row } from './rows.ts'

const row = (kind: Row['kind'], ids: number[] = [], change: Partial<Row> = {}): Row => ({
  kind,
  start: 0,
  end: 0,
  label: '',
  detail: '',
  ids,
  ...change,
})
const fade = (duration: number, easing = 'ease-out') =>
  row('motion', [], {
    end: duration,
    moves: { source: 'transition', duration, easing, delay: 0, changes: [], count: 1, stagger: 0 },
  })

test('narrows down by kind and by element, also when only its parent moved', () => {
  const rows = [
    row('request'),
    row('first'),
    row('shown', [1]),
    row('motion', [2]),
    row('shift', [9]),
  ]
  expect(countRows(rows, null)).toEqual({ all: 5, requests: 1, enters: 2, motion: 1, jumps: 1 })
  const focus = { ids: [2, 1], name: 'A' }
  expect(rows.map((one) => isWanted(one, 'all', focus))).toEqual([false, false, true, true, false])
  expect(isWanted(rows[2]!, 'motion', focus)).toBe(false)
})

test('says whether the page moves everything the same way', () => {
  expect(describeTimings([fade(500), fade(500)])).toBe(
    'Everything that comes in uses 500 ms ease-out.',
  )
  expect(describeTimings([fade(200), fade(500), fade(500)])).toBe(
    '2 different timings: 500 ms ease-out and 200 ms ease-out.',
  )
  expect(describeTimings([row('motion')])).toBeUndefined()
})
