import { Readable } from 'node:stream'
import { buffer } from 'node:stream/consumers'
import { expect, test } from 'vite-plus/test'
import { injectScript } from './inject.ts'

const run = async (...chunks: (string | Buffer)[]) =>
  (
    await buffer(Readable.from(chunks.map((chunk) => Buffer.from(chunk))).pipe(injectScript('<S>')))
  ).toString()

test('adds the script first in head', async () => {
  expect(await run('<html><head lang="da"><title>x</title>')).toBe(
    '<html><head lang="da"><S><title>x</title>',
  )
})

test('finds a head tag split across chunks', async () => {
  expect(await run('<html><he', 'ad></head>')).toBe('<html><head><S></head>')
})

test('does not mistake <header> for <head>', async () => {
  expect(await run('<!doctype html><header>x</header>')).toBe(
    '<!doctype html><S><header>x</header>',
  )
})

test('does not hold up a page without a head', async () => {
  const stream = injectScript('<S>')
  stream.write('<!doctype html><html lang="en"')
  expect(stream.read()).toBeNull()
  stream.write('><title>Shop</title>')
  expect(String(stream.read())).toBe('<!doctype html><S><html lang="en"><title>Shop</title>')
})

test('keeps characters that are split across chunks', async () => {
  const bytes = Buffer.from('<head>æøå')
  expect(await run(bytes.subarray(0, 7), bytes.subarray(7))).toBe('<head><S>æøå')
})
