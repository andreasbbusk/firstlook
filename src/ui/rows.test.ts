import { expect, test } from 'vite-plus/test'
import type { PageEvent } from '../events.ts'
import { type Row, toLabelSide, toRows, toScale } from './rows.ts'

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
    label: '/api failed with 500 after 40 ms',
  })
})

test('rounds the time span up to a full step', () => {
  expect(toScale(toRows([shown(903, 'A')]))).toEqual({ step: 200, span: 1000 })
  expect(toScale([])).toEqual({ step: 20, span: 100 })
})

test('puts a label where there is room', () => {
  const side = (start: number, end: number, normalStart?: number) =>
    toLabelSide({ kind: 'request', start, end, normalStart, label: '', detail: '' } as Row, 1000)
  expect(side(35, 640)).toBe('after')
  expect(side(900, 900)).toBe('before')
  expect(side(20, 980)).toBe('over')
  expect(side(700, 700, 100)).toBe('after')
})
