import { expect, test } from 'vite-plus/test'
import type { PageEvent } from '../events.ts'
import type { Filter } from './filter.ts'
import { toRows } from './rows.ts'
import { summarize, toCls } from './summary.ts'

const thing = (text: string) => ({ id: 1, tag: 'p', selector: 'p', text })
const request = (at: number, url: string, duration: number): PageEvent => ({
  kind: 'request',
  at,
  url,
  duration,
  status: 200,
})
const shown = (at: number, text: string, isFromHtml = false): PageEvent => ({
  kind: 'shown',
  at,
  isFromHtml,
  thing: thing(text),
})
const shift = (at: number, score: number): PageEvent => ({
  kind: 'shift',
  at,
  score,
  moved: [{ ...thing('Save'), x: 0, y: 40 }],
})
const ask = (filter: Filter, ...events: PageEvent[]) =>
  summarize(
    {
      answer: ['Everything'],
      rows: toRows(events.map((event) => ({ event }))),
      events,
      firstAt: 100,
      isEmpty: false,
    },
    [filter],
    null,
  ).join(' ')

test('names the request that cost another one its time, but only when it is worth it', () => {
  expect(ask('network', request(10, '/me', 300), request(320, '/orders', 50))).toContain(
    '/orders waited 300 ms for /me.',
  )
  expect(ask('network', request(10, '/me', 4), request(20, '/orders', 50))).toBe(
    'No request waited long for another. The slowest is /orders, with 50 ms.',
  )
})

test('says in how many steps content came, and who added it', () => {
  const events = [shown(50, 'A', true), shown(400, 'B'), shown(420, 'C'), shown(900, 'D')]
  expect(ask('paint', ...events)).toBe(
    'Content was added in 2 steps after FCP. At 400 ms and 900 ms. JavaScript added “B”, “C” and 1 more.',
  )
  expect(ask('paint', shown(50, 'A'))).toContain('nothing shows until it runs')
})

test('counts CLS as browsers do: the worst group, not the sum', () => {
  expect(toCls([shift(0, 0.1), shift(500, 0.1), shift(3000, 0.15)])).toBeCloseTo(0.2)
  // Shifts that never pause still end after 5 s.
  const steady = Array.from({ length: 10 }, (_, index) => shift(index * 900, 0.1))
  expect(toCls(steady)).toBeCloseTo(0.6)
  expect(ask('shift', shift(900, 0.1))).toContain('“Save” moved 40 px down.')
  expect(ask('shift')).toBe('No layout shifts.')
})
