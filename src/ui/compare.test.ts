import { expect, test } from 'vite-plus/test'
import type { PageEvent } from '../events.ts'
import { compare } from './compare.ts'
import { describeDelay, describeNormal } from './verdict.ts'

const shown = (at: number, text: string): PageEvent => ({
  kind: 'shown',
  at,
  thing: { tag: 'p', selector: 'p', text },
})
const request = (at: number, url: string, duration = 50): PageEvent => ({
  kind: 'request',
  at,
  url,
  duration,
  status: 200,
})

test('tells what waited from what did not', () => {
  const comparison = compare(
    [request(10, '/api/user'), shown(60, 'Ada'), request(61, '/api/messages'), shown(300, 'Ad')],
    [
      request(12, '/api/user', 1050),
      shown(310, 'Ad'),
      shown(1070, 'Ada'),
      request(1071, '/api/messages'),
    ],
    '/api/user',
    1000,
  )
  expect(comparison.events.map(({ effect }) => effect)).toEqual(['same', 'same', 'late', 'late'])
  expect(describeDelay('/api/user', 1000, comparison).join(' ')).toBe(
    'When /api/user is 1.0 s late, so are “Ada” and /api/messages.',
  )
})

test('mentions what only a slow load shows, and what never came', () => {
  const comparison = compare([shown(60, 'Ada')], [shown(20, 'Please wait')], '/api/user', 1000)
  expect(describeDelay('/api/user', 1000, comparison).join(' ')).toBe(
    'Nothing else is late when /api/user is 1.0 s late. This time the page also showed “Please wait”. It never showed “Ada”.',
  )
})

test('pairs repeated things in order', () => {
  const { events } = compare(
    [shown(10, 'A'), shown(50, 'A')],
    [shown(11, 'A'), shown(52, 'A')],
    '/api/user',
    1000,
  )
  expect(events.map(({ normalAt }) => normalAt)).toEqual([10, 50])
})

test('sums up a normal load', () => {
  expect(describeNormal([request(10, '/api', 1200)]).join(' ')).toBe(
    'The page was done after 1.2 s. Pick a request to see what waits for it.',
  )
})

test('does not blame a request for what came before its answer', () => {
  const { events } = compare(
    [request(10, '/api'), shown(20, 'A')],
    [request(10, '/api', 1050), shown(900, 'A')],
    '/api',
    1000,
  )
  expect(events[1]?.effect).toBe('same')
})
