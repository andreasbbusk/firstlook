import { expect, test } from 'vite-plus/test'
import type { Row } from './rows.ts'
import { toPictures } from './stills.ts'

const row = (kind: Row['kind'], start: number, label: string): Row => ({
  kind,
  start,
  end: start,
  label,
  detail: '',
  ids: [],
})
const stills = [
  { at: 50, html: 'shell' },
  { at: 900, html: 'list' },
  { at: 910, html: 'done' },
]

test('makes one picture for each time the screen changed', () => {
  const rows = [
    row('shown', 10, 'An empty page'),
    row('shown', 50, '“Menu”'),
    row('request', 60, '/api/list took 700 ms'),
    row('first', 100, 'First thing to see'),
    row('shown', 900, '“Ada”'),
    row('shift', 910, '“Save” moved down 18 px'),
  ]
  expect(toPictures({ rows, stills, firstAt: 100 })).toEqual([
    { at: 0, duration: 100, changes: ['A blank screen'] },
    {
      at: 100,
      html: 'shell',
      duration: 800,
      changes: ['“Menu” appeared', 'First thing to see'],
    },
    { at: 900, html: 'done', changes: ['“Ada” appeared', '“Save” moved down 18 px'] },
  ])
})

test('has no pictures before the page is recorded', () => {
  expect(toPictures({ rows: [], stills: [], firstAt: 0 })).toEqual([])
})
