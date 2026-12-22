import { expect, test } from 'vite-plus/test'
import type { Row } from './rows.ts'
import { toPictures } from './stills.ts'

const row = (kind: Row['kind'], start: number, label: string): Row => ({
  kind,
  start,
  end: start,
  label,
  outcome: kind === 'shown' ? 'appeared' : undefined,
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
    row('request', 60, '/api/list took 700 ms'),
    row('first', 100, 'First thing on screen'),
    row('shift', 300, 'Nothing you can see'),
    row('main', 520, 'Main content'),
    row('shown', 900, '“Ada”'),
    row('shift', 910, '“Save” moved down 18 px'),
  ]
  expect(toPictures({ rows, stills, motions: [], firstAt: 100 })).toEqual([
    { at: 0, duration: 100, changes: ['A blank screen'] },
    {
      at: 100,
      duration: 420,
      changes: ['“Menu” appeared', 'First thing on screen', 'Nothing you can see'],
    },
    { at: 520, duration: 380, changes: ['Main content'] },
    { at: 900, changes: ['“Ada” appeared', '“Save” moved down 18 px'] },
  ])
})

test('has no pictures before the page is recorded', () => {
  expect(toPictures({ rows: [], stills: [], motions: [], firstAt: 0 })).toEqual([])
})
