import { expect, test } from 'vite-plus/test'
import { readQueryName } from './graphql.ts'

const name = (query: string, rest = {}) => readQueryName(JSON.stringify({ query, ...rest }))

test('names requests that only read', () => {
  expect(name('query GetUser($id: ID = "}") { user(id: $id) { name } }')).toBe('GetUser')
  expect(name('{ user { name } }')).toBe('query')
  expect(name('query A @live { a { ...F } } fragment F on User { name } # mutation')).toBe('A')
  expect(name('query A { a } query B { b }', { operationName: 'B' })).toBe('B')
  expect(readQueryName('[{"query":"query A { a }"},{"query":"query B { b }"}]')).toBe('A B')
})

test('takes nothing for a read that may change data', () => {
  for (const query of [
    'mutation Save { save }',
    'query A { a } mutation B { b }',
    'fragment F on User { name } mutation B { b }',
    '# query\nmutation B { b }',
    'subscription S { s }',
    'query A { a',
    '} mutation B { b }',
    'shoes',
    '',
  ]) {
    expect(name(query), query).toBeUndefined()
  }
  expect(name('{ a }', { delete: true })).toBeUndefined()
  expect(readQueryName('[{"query":"{ a }"},{"query":"mutation { b }"}]')).toBeUndefined()
  for (const body of ['', '[]', 'null', '{"id":1}', '{"query":{}}']) {
    expect(readQueryName(body), body).toBeUndefined()
  }
})
