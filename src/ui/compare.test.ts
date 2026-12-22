import { expect, test } from 'vite-plus/test'
import type { PageEvent } from '../events.ts'
import { compare } from './compare.ts'
import { describeDelay, describeNormal, findSuspect, isHalfFinished } from './verdict.ts'

const shown = (at: number, text: string): PageEvent => ({
  kind: 'shown',
  isFromHtml: false,
  at,
  thing: { id: 0, tag: 'p', selector: 'p', text },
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
    '“Ada” and 1 more wait for /api/user. When it was 1.0 s late, so were “Ada” and /api/messages.',
  )
})

test('mentions what only a slow load shows, and what never came', () => {
  const comparison = compare([shown(60, 'Ada')], [shown(20, 'Please wait')], '/api/user', 1000)
  expect(describeDelay('/api/user', 1000, comparison).join(' ')).toBe(
    'Nothing waits for /api/user. It was 1.0 s late, and everything else came as usual. This time the page also showed “Please wait”. It never showed “Ada”.',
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
    'The page was done after 1.2 s. Your browser didn’t report which part was the main content, so firstlook can’t say if it came late. Pick a request and hold it back to see what waits for it.',
  )
})

const main = (at: number, addedAt?: number): PageEvent => ({
  kind: 'main',
  at,
  addedAt,
  thing: { id: 0, tag: 'h1', selector: 'h1', text: 'Step 1' },
})
const first: PageEvent = { kind: 'first', at: 100 }

test('does not blame a request for what came before its answer', () => {
  const { events } = compare(
    [request(10, '/api'), shown(20, 'A')],
    [request(10, '/api', 1050), shown(900, 'A')],
    '/api',
    1000,
  )
  expect(events[1]?.effect).toBe('same')
})

test('explains main content that waits for browser storage', () => {
  const read: PageEvent = { kind: 'read', at: 890, storage: 'session', key: 'step' }
  expect(describeNormal([first, main(100), read, main(910, 900)]).join(' ')).toBe(
    "Your page looked half finished for 810 ms: something showed after 100 ms, but the main content, “Step 1”, came after 910 ms. It was not in the HTML and no request answered in between, so it waited for your JavaScript. Before that, the page read “step” from the browser's storage. If the main content needs that, a server can't send it ready-made.",
  )
})

test('points to the request to check when one answered just before', () => {
  expect(
    describeNormal([first, request(110, '/api/list', 600), main(730, 715)]).join(' '),
  ).toContain('JavaScript added it after /api/list answered. Hold that request back')
  expect(describeNormal([first, main(900)]).join(' ')).toContain(
    'already in the HTML but stayed hidden',
  )
  expect(describeNormal([first, main(900, 90)]).join(' ')).toContain(
    'already in the page after 90 ms',
  )
})

test('mentions the request that answered before main content on a fast page too', () => {
  const events = [first, request(110, '/api/messages', 60), main(172, 170)]
  expect(findSuspect(events)).toBe('/api/messages')
  expect(isHalfFinished(events)).toBe(false)
})
