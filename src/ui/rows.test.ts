import { expect, test } from 'vite-plus/test'
import type { PageEvent } from '../events.ts'
import { type Row, toLines, toRows, toScale } from './rows.ts'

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
    outcome: 'failed with 500 after 40 ms',
  })
})

test('rounds the time span up to a full step', () => {
  expect(toScale(toRows([shown(903, 'A')]))).toEqual({ step: 200, span: 1000 })
  expect(toScale([])).toEqual({ step: 20, span: 100 })
})

test('keeps requests at the same time apart', () => {
  const request = (start: number, end: number) => ({ kind: 'request', start, end }) as Row
  expect(toLines([request(0, 50), request(10, 90), request(60, 70), request(65, 99)])).toEqual([
    0, 1, 0, 2,
  ])
})
