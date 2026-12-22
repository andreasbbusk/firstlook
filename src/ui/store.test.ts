import { beforeEach, expect, test, vi } from 'vite-plus/test'
import type { PageEvent } from '../events.ts'
import { useFirstlook } from './store.ts'

const request = (at: number): PageEvent => ({
  kind: 'request',
  at,
  url: '/api/list',
  duration: 70,
  status: 200,
})
const start = (path: string) =>
  useFirstlook.getState().receive({ source: 'firstlook', type: 'start', app: '', path, cookies: 0 })
const record = (...events: PageEvent[]) =>
  useFirstlook.getState().receive({ source: 'firstlook', type: 'events', events })
const quiet = () => useFirstlook.getState().receive({ source: 'firstlook', type: 'quiet' })
const develop = () =>
  useFirstlook
    .getState()
    .receive({ source: 'firstlook', type: 'stills', film: { stills: [], motions: [] } })
const finish = () => {
  vi.advanceTimersByTime(2500)
  develop()
}

beforeEach(() => {
  vi.useFakeTimers()
  useFirstlook.setState({ ...useFirstlook.getInitialState(), isWarmUp: false })
})

test('orders events by time and starts over on a new page load', () => {
  record(request(90))
  record(request(10))
  finish()
  expect(useFirstlook.getState().normal.events.map(({ at }) => at)).toEqual([10, 90])
  start('/')
  finish()
  expect(useFirstlook.getState().normal.events).toEqual([])
})

test('is finished once the page has been quiet', () => {
  start('/')
  vi.advanceTimersByTime(1400)
  record(request(1400))
  vi.advanceTimersByTime(1400)
  expect(useFirstlook.getState().isDeveloping).toBe(false)
  vi.advanceTimersByTime(200)
  expect(useFirstlook.getState()).toMatchObject({ isDeveloping: true, finished: false })
  develop()
  expect(useFirstlook.getState().finished).toBe(true)
})

test('does not wait when the page says it is quiet, except on a first visit', () => {
  start('/')
  quiet()
  develop()
  expect(useFirstlook.getState().finished).toBe(true)
  useFirstlook.getState().open('/new')
  const { load } = useFirstlook.getState()
  start('/new')
  quiet()
  expect(useFirstlook.getState().load).toBe(load)
})

test('keeps the last results in place until the new ones are complete', () => {
  start('/')
  record(request(10))
  finish()
  useFirstlook.getState().reload()
  start('/')
  record(request(20))
  const at = () => useFirstlook.getState().normal.events.map((event) => event.at)
  expect(at()).toEqual([10])
  finish()
  expect(at()).toEqual([20])
  // Something late adds to them without starting over.
  record(request(900))
  expect(useFirstlook.getState().finished).toBe(true)
  finish()
  expect(at()).toEqual([20, 900])
})

test('finishes when the page never hands over its film, or never starts', () => {
  start('/')
  vi.advanceTimersByTime(3500)
  expect(useFirstlook.getState().finished).toBe(true)
  useFirstlook.getState().reload()
  vi.advanceTimersByTime(1500)
  expect(useFirstlook.getState().finished).toBe(true)
})

test('keeps the normal load to compare a delayed one with', () => {
  start('/')
  record(request(10))
  finish()
  useFirstlook.getState().delay('/api/list')
  start('/')
  record(request(20))
  finish()
  const { normal, delayed } = useFirstlook.getState()
  expect(normal.events).toHaveLength(1)
  expect(delayed?.events[0]?.at).toBe(20)
})

test('drops the delay when the user goes to another page', () => {
  start('/')
  useFirstlook.getState().delay('/api/list')
  start('/other')
  expect(useFirstlook.getState()).toMatchObject({
    path: '/other',
    holding: null,
    normal: { events: [] },
  })
})

test('loads a page once more after warming up, also when it redirects every time', () => {
  useFirstlook.getState().open('/new')
  const { load } = useFirstlook.getState()
  start('/new?visit=1')
  vi.advanceTimersByTime(1500)
  expect(useFirstlook.getState()).toMatchObject({ load: load + 1, finished: false })
  start('/new?visit=2')
  finish()
  expect(useFirstlook.getState()).toMatchObject({ load: load + 1, finished: true })
})

test('remembers what the user asked for when the app opens a login page instead', () => {
  useFirstlook.getState().open('/account')
  start('/login')
  expect(useFirstlook.getState()).toMatchObject({ asked: '/account', path: '/login' })
})

test('keeps a load in place while someone looks at it', () => {
  start('/')
  record(request(10))
  finish()
  useFirstlook.getState().goTo(10)
  record(request(4000))
  finish()
  const { finished, normal } = useFirstlook.getState()
  expect([finished, normal.events.length]).toEqual([true, 1])
})

test('starts over when the page changes size halfway through a load', () => {
  start('/')
  record(request(10))
  const { load, show } = useFirstlook.getState()
  show('pictures')
  expect(useFirstlook.getState().load).toBe(load)
  show('page')
  expect(useFirstlook.getState().load).toBe(load + 1)
  start('/')
  finish()
  show('overview')
  expect(useFirstlook.getState().load).toBe(load + 1)
})
