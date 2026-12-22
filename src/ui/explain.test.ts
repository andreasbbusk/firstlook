import { expect, test } from 'vite-plus/test'
import { explain } from './explain.ts'
import { describeRedirect, type Recording } from './recording.ts'
import type { Row } from './rows.ts'
import { parseStorage } from './storage.ts'
import { findStill } from './stills.ts'

const row = (change: Partial<Row>): Row => ({
  kind: 'shown',
  term: '',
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
    facts: [
      ['Added by', 'JavaScript'],
      ['Right after', '/api/user'],
    ],
  })
  expect(explain(user, record(user, name)).facts).toContainEqual(['Then entered', '“Ada”'])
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
  expect(explain(shift, record(banner, shift)).notes[0]).toContain('“Late banner” probably')
  expect(explain(shift, record(shift)).notes[0]).toContain('image without a set height')
  expect(explain(row({ kind: 'shift', start: 10 }), record()).notes[0]).toContain('Nobody saw it')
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

test('tells that the page asked twice at once', () => {
  const one = row({ kind: 'request', start: 10, end: 300, url: '/api/user' })
  const twin = row({ kind: 'request', start: 11, end: 600, url: '/api/user' })
  const later = row({ kind: 'request', start: 700, end: 800, url: '/api/user' })
  const recording = record(one, twin, later)
  const count = (some: Row) =>
    explain(some, recording).notes.filter((note) => note.includes('already sent')).length
  expect([one, twin, later].map(count)).toEqual([0, 1, 0])
})
