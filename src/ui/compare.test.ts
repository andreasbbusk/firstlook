import { expect, test } from 'vite-plus/test'
import type { PageEvent } from '../events.ts'
import { compare, toTimeline } from './compare.ts'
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
    '“Ada” and /api/messages wait for /api/user.',
  )
})

test('mentions what only a slow load shows, and what never came', () => {
  const comparison = compare([shown(60, 'Ada')], [shown(20, 'Please wait')], '/api/user', 1000)
  expect(describeDelay('/api/user', 1000, comparison).join(' ')).toBe(
    'Nothing waits for /api/user. It came 1.0 s late, and the rest came as usual. Meanwhile the page showed “Please wait”. It never showed “Ada”.',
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
  expect(describeNormal([shown(5, 'A'), request(10, '/api', 1200)]).join(' ')).toBe(
    'The page was done after 1.2 s. Your browser reported no LCP. Pick a request to see what waits for it.',
  )
})

const main = (at: number, addedAt = 0, isFromHtml = false): PageEvent => ({
  kind: 'main',
  at,
  addedAt,
  isFromHtml,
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
    'LCP waited for your JavaScript. “Step 1” was not in the HTML. It may need “step” from the browser’s storage, which a server can’t see.',
  )
})

test('points to the request to check when one answered just before', () => {
  expect(
    describeNormal([first, request(110, '/api/list', 600), main(730, 715)]).join(' '),
  ).toContain('LCP probably waited for /api/list. “Step 1” came right after it answered. Delay it')
  expect(describeNormal([first, main(900, 5, true)]).join(' ')).toContain(
    '“Step 1” was there from the start. Look for an entrance animation',
  )
  expect(describeNormal([first, main(900, 90)]).join(' ')).toContain('“Step 1” was there at 90 ms.')
})

test('does not blame the page for what the server sent late', () => {
  const answer = describeNormal([first, request(110, '/api', 600), main(730, 715, true)]).join(' ')
  expect(answer).toContain('LCP waited for your server. It sent “Step 1” later than the rest')
  expect(answer).not.toContain('Delay it')
})

test('says when something on the page failed', () => {
  const failed = { ...request(10, '/api/user'), status: 500 } as PageEvent
  expect(describeNormal([shown(5, 'A'), failed]).join(' ')).toContain('/api/user failed')
})

test('says what kept the screen blank', () => {
  const html = (at: number): PageEvent => ({ ...shown(at, 'Shop'), isFromHtml: true }) as PageEvent
  const drawn = (at: number, ...events: PageEvent[]) =>
    describeNormal([...events, { kind: 'first', at }, main(at, at)]).join(' ')
  expect(drawn(900, shown(890, 'Shop'))).toContain('FCP waited for your JavaScript.')
  expect(drawn(900, html(850))).toContain('FCP waited for your server. The HTML came after 850 ms.')
  expect(drawn(900, html(50))).toContain('FCP waited for blocking CSS or JavaScript.')
  expect(drawn(100, html(50))).toBe('Nothing held LCP back.')
  const empty = { id: 0, tag: 'body', selector: 'body', text: '' }
  expect(describeNormal([{ ...html(5), thing: empty } as PageEvent])[0]).toBe(
    'Your page stayed blank.',
  )
})

test('mentions the request that answered before main content on a fast page too', () => {
  const events = [first, request(110, '/api/messages', 60), main(172, 170)]
  expect(findSuspect(events)).toBe('/api/messages')
  expect(isHalfFinished(events)).toBe(false)
})

test('sees a slow push as one move', () => {
  const thing = { id: 1, tag: 'p', selector: 'p', text: 'Text' }
  const push = (at: number): PageEvent => ({
    kind: 'shift',
    at,
    score: 0.25,
    moved: [{ ...thing, x: 0, y: 4 }],
  })
  const shifts = toTimeline([push(100), push(116), push(132), push(900)])
  expect(shifts).toEqual([
    { kind: 'shift', at: 100, score: 0.75, moved: [{ ...thing, x: 0, y: 12 }] },
    push(900),
  ])
})

test('says when the whole page waits, and leaves out what nobody saw', () => {
  const drawn = (at: number): PageEvent => ({ kind: 'first', at })
  const answer = describeDelay(
    '/api',
    1000,
    compare(
      [request(10, '/api'), shown(70, 'A'), drawn(80), main(80, 70)],
      [
        request(10, '/api', 1050),
        shown(30, 'Spinner'),
        shown(1070, 'A'),
        drawn(1080),
        main(1080, 1070),
      ],
      '/api',
      1000,
    ),
  ).join(' ')
  expect(answer).toBe('Your whole page waits for /api. The screen stays blank until it answers.')
})

test('says that a page which was ready jumped afterwards', () => {
  const text = { id: 1, tag: 'h1', selector: 'h1', text: 'Shop' }
  const jump = (at: number, y: number): PageEvent => ({
    kind: 'shift',
    at,
    score: 0.1,
    moved: [{ ...text, x: 0, y }],
  })
  const ready = [first, main(100)]
  expect(describeNormal([...ready, shown(890, 'Banner'), jump(900, 80)]).join(' ')).toBe(
    'A layout shift came at 900 ms, after LCP. “Shop” moved 80 px down. “Banner” probably pushed it. Keep a space ready for it.',
  )
  expect(describeNormal([...ready, jump(900, 80)]).join(' ')).toContain(
    'image without a set height',
  )
  // Too small to notice, or while the page was still coming.
  expect(describeNormal([...ready, jump(200, 80), jump(900, 6)]).join(' ')).toBe(
    'Nothing held LCP back.',
  )
})

test('says when the request it waited for had to wait itself', () => {
  const orders = [request(701, '/api/orders', 400), main(1110, 1105)]
  const queued = describeNormal([first, request(90, '/api/me', 610), ...orders]).join(' ')
  expect(queued).toContain('only sent at 701 ms, right after /api/me answered')
  expect(describeNormal([first, request(90, '/api/me', 100), ...orders]).join(' ')).not.toContain(
    'only sent at',
  )
})
