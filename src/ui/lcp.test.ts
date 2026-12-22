import { expect, test } from 'vite-plus/test'
import type { PageEvent } from '../events.ts'
import { describePart, toParts } from './lcp.ts'

const first: PageEvent = { kind: 'first', at: 50 }
const request = (url: string, at: number, duration: number): PageEvent => ({
  kind: 'request',
  at,
  url,
  duration,
  status: 200,
})
const main = (at: number, addedAt: number, isFromHtml = false, tag = 'h1'): PageEvent => ({
  kind: 'main',
  at,
  addedAt,
  isFromHtml,
  respondedAt: 20,
  thing: { id: 1, tag, selector: tag, text: 'Hello' },
})
const read = (...events: PageEvent[]) =>
  toParts(events, []).map((part) => `${part.name} ${part.from}-${part.to}`)

test('splits LCP into what it waited for, without a gap', () => {
  expect(read(first, main(300, 290))).toEqual([
    'Server 0-20',
    'JavaScript 20-290',
    'Render 290-300',
  ])
  expect(read(first, main(30, 25, true))).toEqual(['Server 0-25', 'Render 25-30'])
  expect(read(first, main(900, 25, true, 'img'))).toEqual(['Server 0-25', 'Image 25-900'])
})

test('counts requests that wait for each other as one wait', () => {
  const events = [
    first,
    request('/other', 60, 900),
    request('/list', 100, 300),
    request('/messages', 410, 190),
    main(620, 610),
  ]
  expect(read(...events)).toEqual([
    'Server 0-20',
    'JavaScript 20-100',
    'Fetch 100-600',
    'Render 600-620',
  ])
  expect(describePart(toParts(events, [])[2]!)).toBe('500 ms, /list and then /messages')
})
