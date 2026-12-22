import { expect, test } from 'vite-plus/test'
import { nameUrl, describeMove, list, nameThing } from './words.ts'

const thing = (tag: string, text = '') => ({ id: 0, tag, text, selector: '.x' })

test('names things by their words, or by what they are', () => {
  expect(nameThing(thing('p', 'Loading'))).toBe('“Loading”')
  expect(nameThing(thing('p', 'QUIBBLE trivia uden nåde Sæson 4 Fem quizzer'))).toBe(
    '“QUIBBLE trivia uden nåde Sæson 4…”',
  )
  expect(nameThing({ tag: 'img', text: '', selector: 'img.hero' })).toBe('img.hero')
  expect(nameThing({ tag: 'span', text: '' })).toBe('<span>')
  expect(nameThing(thing('body', 'Everything'))).toBe('The page')
})

test('says how far something moved', () => {
  const moved = [
    { ...thing('body', 'Everything'), x: 0, y: -13 },
    { ...thing('span'), x: 0, y: 12 },
    { ...thing('p', 'Sæson 4'), x: 2, y: -12 },
  ]
  expect(describeMove({ kind: 'shift', at: 0, score: 0, moved })).toEqual([
    '“Sæson 4” and 2 more',
    '12 px up',
  ])
})

test('does not trust how far the page itself moved', () => {
  const moved = [{ ...thing('body', 'Everything'), x: 0, y: -13 }]
  expect(describeMove({ kind: 'shift', at: 0, score: 0, moved })).toEqual(['The page', ''])
})

test('lists names', () => {
  expect(list(['A'])).toBe('A')
  expect(list(['A', 'B', 'A'])).toBe('A and B')
  expect(list(['A', 'B', 'C', 'D'])).toBe('A, B and 2 more')
})

test('shortens addresses nobody can read', () => {
  expect(nameUrl('/api/user?id=1')).toBe('/api/user?id=1')
  expect(nameUrl('/graphql (GetUser)')).toBe('/graphql (GetUser)')
  expect(nameUrl(`/api/trpc/user.me,cart.list?batch=1&input=${'x'.repeat(50)}`)).toBe(
    '/api/trpc/user.me and 1 more?…',
  )
  const id = btoa('{"file":"/src/savings.ts","export":"calculateSavings_createServerFn_handler"}')
  expect(nameUrl(`/_serverFn/${id.replace(/=+$/, '')}`)).toBe('/_serverFn/calculateSavings')
  expect(nameUrl(`/files/${'a'.repeat(64)}`)).toBe('/files/aaaaaaaaaaaa…')
})
