import { expect, test } from 'vite-plus/test'
import { toPath } from './paths.ts'

test('understands what people type in an address bar', () => {
  expect(toPath('account')).toBe('/account')
  expect(toPath(' /account?tab=2 ')).toBe('/account?tab=2')
  expect(toPath('http://localhost:3000/account#top')).toBe('/account#top')
  expect(toPath('localhost:3000')).toBe('/')
  expect(toPath('localhost-guide')).toBe('/localhost-guide')
  expect(toPath('//evil.example')).toBe('/evil.example')
})
