import { expect, test } from 'vite-plus/test'
import type { Row } from './rows.ts'
import { toSteps } from './stills.ts'

const row = (kind: Row['kind'], start: number, label: string): Row => ({
  kind,
  term: 'JS',
  start,
  end: start,
  label,
  detail: '',
  ids: [],
})
const stills = [
  { at: 50, html: 'shell', changes: [{ at: 500, id: 1, name: 'class', value: 'in' }] },
  { at: 900, html: 'list', changes: [] },
  { at: 910, html: 'done', changes: [] },
]

test('steps to each time the screen changed', () => {
  const rows = [
    row('shown', 50, '“Menu”'),
    row('request', 60, '/api/list'),
    row('first', 100, 'First'),
    row('shift', 300, 'Nothing you can see'),
    row('main', 520, 'Main content'),
    row('shown', 900, '“Ada”'),
    row('shift', 910, '“Save”'),
  ]
  expect(toSteps({ rows, stills, motions: [], firstAt: 100 })).toEqual([0, 100, 520, 900])
})

test('has no steps before the page is recorded', () => {
  expect(toSteps({ rows: [], stills: [], motions: [], firstAt: 0 })).toEqual([])
})
