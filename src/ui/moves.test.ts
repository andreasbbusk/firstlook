import { expect, test } from 'vite-plus/test'
import type { Look, Motion } from '../events.ts'
import { addStep, type Run, runToLook } from '../recorder/look.ts'
import { describeMoves, describeTimings, toMoveRows } from './moves.ts'

const fade = { property: 'opacity', values: ['0', '1'] }
const motion = (id: number, text: string, look: Partial<Look> = {}): Motion => ({
  at: 0,
  id,
  thing: { id, tag: 'p', selector: 'p', text },
  look: {
    source: 'transition',
    from: 100,
    to: 600,
    delay: 0,
    duration: 500,
    easing: 'ease-out',
    changes: [fade],
    ...look,
  },
})

test('shows cards that follow each other as one movement', () => {
  const [row, ...others] = toMoveRows([
    motion(1, 'A'),
    motion(2, 'B', { from: 150, to: 650 }),
    motion(3, 'C', { from: 200, to: 700 }),
  ])
  expect(others).toEqual([])
  expect(row).toMatchObject({ label: '“A”, “B” and 1 more', outcome: '600 ms' })
  expect(describeMoves(row!.moves!)).toContainEqual(['Stagger', '50 ms'])
})

test('keeps movements apart that were made differently or come much later', () => {
  const rows = toMoveRows([
    motion(1, 'A'),
    motion(2, 'B', { duration: 200, to: 300 }),
    motion(3, 'C', { from: 900, to: 1400 }),
  ])
  expect(rows).toHaveLength(3)
})

test('joins what the browser and a script move on one element, and names the numbers to change', () => {
  const lift = { property: 'transform', values: ['translateY(8px)', 'none'] }
  const [row, ...others] = toMoveRows([
    motion(1, 'A', { source: 'frames', from: 98, to: 590, easing: '', changes: [fade, lift] }),
    motion(1, 'A', { delay: 40 }),
  ])
  expect(others).toEqual([])
  expect(row!.term).toBe('Transition')
  expect(describeMoves(row!.moves!)).toEqual([
    ['Duration', '500 ms'],
    ['Easing', 'ease-out'],
    ['Delay', '40 ms'],
    ['opacity', '0 → 1'],
    ['transform', 'translateY(8px) → none'],
    ['Cost', 'compositor only'],
  ])
})

test('joins them too when a busy page lets the script start late', () => {
  const late = motion(1, 'A', { source: 'frames', from: 340, to: 600, easing: '' })
  const [row, ...others] = toMoveRows([motion(1, 'A'), late])
  expect(others).toEqual([])
  expect(row).toMatchObject({ start: 100, end: 600 })
  expect(
    toMoveRows([motion(1, 'A'), { ...late, look: { ...late.look!, from: 700, to: 900 } }]),
  ).toHaveLength(2)
})

test('says what is heavy, and that endless motion is not loading', () => {
  const height = { property: 'height', values: ['0px', '90px'] }
  const [row] = toMoveRows([motion(1, 'A', { changes: [height] })])
  expect(describeMoves(row!.moves!)).toContainEqual(['Cost', 'layout on every frame'])
  expect(describeTimings([row!]).join(' ')).toContain('Animating height costs a layout')
  const spinners = toMoveRows([motion(1, '', { to: null }), motion(2, '', { to: null, from: 900 })])
  expect(spinners).toMatchObject([
    { label: 'p and 1 more', outcome: 'infinite', start: 100, end: 100 },
  ])
})

test('knows a script that moves something from one that sets it once', () => {
  const runs: Run[] = []
  for (let at = 100; at <= 200; at += 20) addStep(runs, at, `opacity: ${(at - 100) / 100}`)
  addStep(runs, 900, 'opacity: 0.5')
  expect(runs).toHaveLength(2)
  expect(runToLook(runs[0]!, 2000)).toMatchObject({ from: 100, to: 200, changes: [fade] })
  expect(runToLook(runs[1]!, 2000)).toBeUndefined()
})

test('says whether the page moves everything the same way', () => {
  const same = [motion(1, 'A'), motion(2, 'B')]
  expect(describeTimings(toMoveRows(same))).toEqual(['Everything uses 500 ms ease-out.'])
  const other = motion(3, 'C', { duration: 200, to: 300 })
  expect(describeTimings(toMoveRows([...same, other]))).toEqual([
    '2 different timings.',
    '500 ms ease-out (2) and 200 ms ease-out (1).',
  ])
  expect(describeTimings([])).toEqual(['No animations while the page loads.'])
})
