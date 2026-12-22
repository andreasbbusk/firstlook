import { expect, test } from 'vite-plus/test'
import { parseBackend } from './proxy.ts'

test('only accepts servers on this machine', () => {
  expect(parseBackend('localhost:8000/a?b=c')).toEqual({
    hostname: 'localhost',
    port: 8000,
    path: '/a?b=c',
  })
  for (const address of [
    'evil.example/',
    'localhost:80@evil.example/',
    'localhost.evil.example/',
    '192.168.1.1/',
    '',
  ]) {
    expect(parseBackend(address)).toBeUndefined()
  }
})
