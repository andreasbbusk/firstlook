import { expect, test } from 'vite-plus/test'
import { useRecording } from './store.ts'

test('orders events by time and starts over on a new page load', () => {
  const { receive } = useRecording.getState()
  receive({
    source: 'firstlook',
    type: 'events',
    events: [{ kind: 'shown', at: 90, thing: { tag: 'ul', selector: '#list', text: 'Done' } }],
  })
  receive({
    source: 'firstlook',
    type: 'events',
    events: [{ kind: 'request', at: 10, url: '/api/list', duration: 70, status: 200 }],
  })
  expect(useRecording.getState().events.map(({ at }) => at)).toEqual([10, 90])

  receive({ source: 'firstlook', type: 'start' })
  expect(useRecording.getState().events).toEqual([])
})
