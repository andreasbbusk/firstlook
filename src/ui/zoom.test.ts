import { expect, test } from 'vite-plus/test'
import type { Row } from './rows.ts'
import { fit, toRowRange } from './zoom.ts'

test('stays inside the load, and is no zoom when it shows all of it', () => {
  expect(fit(-50, 200, 1000)).toEqual({ from: 0, to: 200 })
  expect(fit(950, 200, 1000)).toEqual({ from: 800, to: 1000 })
  expect(fit(500, 1, 1000)).toEqual({ from: 500, to: 520 })
  expect(fit(0, 1000, 1000)).toBeNull()
})

test('shows a row with its delay and what came right before', () => {
  const row = { start: 500, end: 900, moves: { delay: 100 } } as Row
  expect(toRowRange(row, 5000)).toEqual({ from: 275, to: 1025 })
})
