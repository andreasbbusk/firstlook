import { expect, test } from 'vite-plus/test'
import { toAddress } from './paths.ts'

const read = (input: string) => toAddress(input, 'http://localhost:3000', 4400)

test('understands what people type in an address bar', () => {
  expect(read('account')).toEqual({ path: '/account' })
  expect(read(' /account?tab=2 ')).toEqual({ path: '/account?tab=2' })
  expect(read('http://localhost:3000/account#top')).toEqual({ path: '/account#top' })
  expect(read('localhost:3000')).toEqual({ path: '/' })
  expect(read('localhost-guide')).toEqual({ path: '/localhost-guide' })
  expect(read('//evil.example')).toEqual({ path: '/evil.example' })
})

test('takes another port for another app', () => {
  expect(read('localhost:5173/account')).toEqual({ path: '/account', port: 5173 })
  expect(read('http://127.0.0.1:5173')).toEqual({ path: '/', port: 5173 })
  expect(read(':5173')).toEqual({ path: '/', port: 5173 })
})

test('refuses what it can’t show', () => {
  expect(read('https://example.com/account')).toBeUndefined()
  expect(read('localhost:4400')).toBeUndefined()
  expect(read(':99999')).toBeUndefined()
  expect(read(':nope')).toBeUndefined()
})
