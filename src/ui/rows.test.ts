import { expect, test } from 'vite-plus/test'
import type { PageEvent } from '../events.ts'
import { findSame, type Row, toRows, toScale, toScriptRows } from './rows.ts'

const shown = (at: number, text: string): { event: PageEvent } => ({
  event: { kind: 'shown', at, isFromHtml: false, thing: { id: 0, tag: 'p', selector: 'p', text } },
})

test('groups what appeared in the same instant', () => {
  const rows = toRows([shown(20, 'A'), shown(20, 'B'), shown(20, 'C'), shown(50, 'D')])
  expect(rows.map(({ label }) => label)).toEqual(['“A”, “B” and 1 more', '“D”'])
})

test('says when a request failed', () => {
  const event: PageEvent = { kind: 'request', at: 10, url: '/api', duration: 40.4, status: 500 }
  expect(toRows([{ event }])[0]).toMatchObject({
    start: 10,
    end: 50.4,
    label: '/api',
    outcome: '500 after 40 ms',
  })
})

test('rounds the time span up to a full step', () => {
  expect(toScale(toRows([shown(903, 'A')]))).toEqual({ step: 200, span: 1000 })
  expect(toScale([])).toEqual({ step: 20, span: 100 })
})

test('finds a row again after the code changed', () => {
  const row = (term: string, label: string) => ({ term, label, moves: {} }) as Row
  const kept = row('WAAPI', '“A” and “B”')
  const other = row('WAAPI', '“C”')
  expect(findSame([row('WAAPI', '“A”, “B” and 2 more'), kept], kept)).toBe(1)
  expect(findSame([other, row('WAAPI', '“A”, “B” and 2 more')], kept)).toBe(1)
  expect(findSame([other, row('Transition', '“A”')], kept)).toBe(1)
  expect(findSame([other], kept)).toBe(-1)
})

test('shows script files that load together as one row', () => {
  const file = (at: number, name: string): PageEvent => ({
    kind: 'script',
    at,
    url: `/src/${name}?v=1`,
    duration: 30,
    size: 100,
  })
  const rows = toScriptRows([file(10, 'a.js'), file(60, 'b.js'), file(400, 'late.js')])
  expect(rows.map(({ label, start, end }) => [label, start, end])).toEqual([
    ['2 files', 10, 90],
    ['late.js', 400, 430],
  ])
})
