import { expect, test } from 'vite-plus/test'
import type { Look, Motion } from '../events.ts'
import { addStep, type Run, runToLook } from '../recorder/look.ts'
import { describeCode, explainMoves, toMoveRows } from './moves.ts'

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
  expect(row).toMatchObject({ label: '“A”, “B” and 1 more', outcome: 'faded in over 600 ms' })
  expect(explainMoves(row!.moves!, false)[0]).toBe('Each takes 500 ms, and they start 50 ms apart.')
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
  expect(describeCode(row!.moves!)).toEqual([
    'CSS transition, 500 ms, ease-out, 40 ms delay',
    'opacity: 0 → 1',
    'transform: translateY(8px) → none',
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
  expect(explainMoves(row!.moves!, false).join(' ')).toContain('Changing height makes the browser')
  const spinners = toMoveRows([motion(1, '', { to: null }), motion(2, '', { to: null, from: 900 })])
  expect(spinners).toMatchObject([
    { label: 'An empty box and 1 more', outcome: 'keep moving', start: 100, end: 100 },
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
