import { expect, test } from 'vite-plus/test'
import { explain } from './explain.ts'
import { describeRedirect, type Recording } from './recording.ts'
import type { Row } from './rows.ts'
import { parseStorage } from './storage.ts'
import { findStill } from './stills.ts'

const row = (change: Partial<Row>): Row => ({
  kind: 'shown',
  start: 0,
  end: change.start ?? 0,
  label: '',
  detail: '',
  ids: [],
  ...change,
})
const record = (...rows: Row[]) => ({ rows, events: [], firstAt: 20 }) as unknown as Recording

test('suggests the request that answered right before', () => {
  const user = row({ kind: 'request', start: 10, end: 100, url: '/api/user' })
  const name = row({ start: 101, label: '“Ada”' })
  expect(explain(name, record(user, name))).toMatchObject({
    check: '/api/user',
    meaning: 'JavaScript added it, right after /api/user answered.',
  })
  expect(explain(user, record(user, name)).meaning).toBe('“Ada” appeared right after the answer.')
})

test('never suggests holding back a request to another server', () => {
  const other = row({ kind: 'request', start: 10, end: 100, url: 'https://api.example/user' })
  const name = row({ start: 101 })
  expect(explain(other, record(other, name)).check).toBeUndefined()
  expect(explain(name, record(other, name)).check).toBeUndefined()
})

test('finds what pushed something away', () => {
  const banner = row({ start: 900, label: '“Late banner”' })
  const shift = row({ kind: 'shift', start: 904 })
  expect(explain(shift, record(banner, shift)).meaning).toContain('“Late banner” probably')
  expect(explain(row({ kind: 'shift', start: 10 }), record()).meaning).toContain('Nobody saw it')
})

test('shows a blank screen until the browser draws', () => {
  const recording = {
    stills: [
      { at: 5, html: 'a', changes: [] },
      { at: 50, html: 'b', changes: [] },
    ],
    firstAt: 20,
  }
  expect([10, 20, 60].map((time) => findStill(recording, time)?.html)).toEqual([
    undefined,
    'a',
    'b',
  ])
})

test('tells when the app opened another page', () => {
  expect(describeRedirect('/account', '/login?next=/account')[0]).toBe(
    'Your app opened /login?next=/account instead of /account.',
  )
  expect(describeRedirect('/?a', '/')).toEqual([])
})

test('only accepts storage with text in it', () => {
  expect(parseStorage('{"local":{"a":"1"},"session":{}}')).toEqual({
    local: { a: '1' },
    session: {},
  })
  for (const text of ['', 'null', '{}', '{"local":{"a":1},"session":{}}']) {
    expect(parseStorage(text)).toBeNull()
  }
})
