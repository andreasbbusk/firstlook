import { expect, test } from 'vite-plus/test'
import { keepCookies, toCookieHeader, toJar } from './cookies.ts'

test('keeps values that contain an equals sign', () => {
  expect(toCookieHeader(toJar('a=1; token=abc==; broken'))).toBe('a=1; token=abc==')
})

test('follows what the app sets and removes', () => {
  const jar = toJar('old=1; stale=1; session=before')
  keepCookies(jar, [
    'session=after; HttpOnly; Path=/',
    'old=; Max-Age=0',
    'stale=; Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    'new=2; Max-Age=60; Expires=Thu, 01 Jan 1970 00:00:00 GMT',
  ])
  expect(toCookieHeader(jar)).toBe('session=after; new=2')
})

test('never shows the page a cookie its code may not read', () => {
  expect(keepCookies(toJar(), ['secret=1; HttpOnly', 'theme=dark; SameSite=Lax'])).toEqual([
    'theme=dark; Path=/; SameSite=None; Secure; Partitioned',
  ])
})
