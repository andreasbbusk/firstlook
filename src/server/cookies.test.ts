import { expect, test } from 'vite-plus/test'
import { keepCookies, toCookieHeader, toJar } from './cookies.ts'

const toSession = (header = '') => {
  const jar = toJar(header)
  return { jar, borrowed: new Set(jar.keys()), renewed: new Map<string, string>() }
}

test('keeps values that contain an equals sign', () => {
  expect(toCookieHeader(toJar('a=1; token=abc==; broken'))).toBe('a=1; token=abc==')
})

test('follows what the app sets and removes', () => {
  const session = toSession('old=1; stale=1; session=before')
  keepCookies(session, [
    'session=after; HttpOnly; Path=/',
    'old=; Max-Age=0',
    'stale=; Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    'new=2; Max-Age=60; Expires=Thu, 01 Jan 1970 00:00:00 GMT',
  ])
  expect(toCookieHeader(session.jar)).toBe('session=after; new=2')
  // Only a login the user already had goes back to their browser, and never a logout.
  expect([...session.renewed]).toEqual([['session', 'session=after; HttpOnly; Path=/']])
})

test('never shows the page a cookie its code may not read', () => {
  expect(keepCookies(toSession(), ['secret=1; HttpOnly', 'theme=dark; SameSite=Lax'])).toEqual([
    'theme=dark; Path=/; SameSite=None; Secure; Partitioned',
  ])
})
