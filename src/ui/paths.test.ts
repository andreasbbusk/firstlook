import { expect, test } from 'vite-plus/test'
import { toPath } from './paths.ts'

test('understands what people type in an address bar', () => {
  expect(toPath('account', 'http://localhost:3000')).toBe('/account')
  expect(toPath(' /account?tab=2 ', 'http://localhost:3000')).toBe('/account?tab=2')
  expect(toPath('http://localhost:3000/account#top', 'http://localhost:3000')).toBe('/account#top')
  expect(toPath('localhost:3000', 'http://localhost:3000')).toBe('/')
  expect(toPath('localhost-guide', 'http://localhost:3000')).toBe('/localhost-guide')
  expect(toPath('//evil.example', 'http://localhost:3000')).toBe('/evil.example')
})

test('does not take the address of something else for a page in the app', () => {
  expect(toPath('localhost:5173/account', 'http://localhost:3000')).toBeUndefined()
  expect(toPath('https://example.com/account', 'http://localhost:3000')).toBeUndefined()
  // Before the first answer it does not know which app it looks at.
  expect(toPath('localhost:5173/account', '')).toBe('/account')
})
