import { expect, test } from 'vite-plus/test'
import type { Row } from './rows.ts'
import { toPictures } from './stills.ts'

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

test('makes one picture for each time the screen changed', () => {
  const rows = [
    row('shown', 50, '“Menu”'),
    row('request', 60, '/api/list'),
    row('first', 100, 'First'),
    row('shift', 300, 'Nothing you can see'),
    row('main', 520, 'Main content'),
    row('shown', 900, '“Ada”'),
    row('shift', 910, '“Save”'),
  ]
  expect(toPictures({ rows, stills, motions: [], firstAt: 100 })).toEqual([
    { at: 0, duration: 100, changes: ['A blank screen'] },
    {
      at: 100,
      duration: 420,
      changes: ['JS “Menu”', 'JS First', 'JS Nothing you can see'],
    },
    { at: 520, duration: 380, changes: ['JS Main content'] },
    { at: 900, changes: ['JS “Ada”', 'JS “Save”'] },
  ])
})

test('has no pictures before the page is recorded', () => {
  expect(toPictures({ rows: [], stills: [], motions: [], firstAt: 0 })).toEqual([])
})
