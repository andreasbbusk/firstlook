import { expect, test } from 'vite-plus/test'
import { describeMove, list, nameThing } from './words.ts'

const thing = (tag: string, text = '') => ({ id: 0, tag, text, selector: '.x' })

test('names things by their words, or by what they are', () => {
  expect(nameThing(thing('p', 'Loading'))).toBe('“Loading”')
  expect(nameThing(thing('p', 'QUIBBLE trivia uden nåde Sæson 4 Fem quizzer'))).toBe(
    '“QUIBBLE trivia uden nåde Sæson 4…”',
  )
  expect(nameThing(thing('img'))).toBe('An image')
  expect(nameThing(thing('span'))).toBe('A box without text')
  expect(nameThing(thing('body', 'Everything'))).toBe('The whole page')
})

test('says how far something moved', () => {
  const moved = [
    { ...thing('body', 'Everything'), x: 0, y: -13 },
    { ...thing('span'), x: 0, y: 12 },
    { ...thing('p', 'Sæson 4'), x: 2, y: -12 },
  ]
  expect(describeMove({ kind: 'shift', at: 0, moved })).toBe('“Sæson 4” and 2 more moved up 12 px')
})

test('does not trust how far the page itself moved', () => {
  const moved = [{ ...thing('body', 'Everything'), x: 0, y: -13 }]
  expect(describeMove({ kind: 'shift', at: 0, moved })).toBe('The whole page moved')
})

test('lists names', () => {
  expect(list(['A'])).toBe('A')
  expect(list(['A', 'B', 'A'])).toBe('A and B')
  expect(list(['A', 'B', 'C', 'D'])).toBe('A, B and 2 more')
})
