import { Transform } from 'node:stream'

const SEARCH_LIMIT = 64 * 1024

/** Adds a script at the top of `<head>` and lets the rest of the page stream through untouched. */
export function injectScript(script: string) {
  let pending: string | null = ''

  const insert = (html: string) => {
    const anchor = /<head(?:\s[^>]*)?>/i.exec(html) ?? /<!doctype[^>]*>/i.exec(html)
    const at = anchor ? anchor.index + anchor[0].length : 0
    return Buffer.from(html.slice(0, at) + script + html.slice(at), 'latin1')
  }

  return new Transform({
    transform(chunk: Buffer, _encoding, done) {
      if (pending === null) return done(null, chunk)
      // latin1 maps every byte to one character, so split multi-byte characters survive.
      pending += chunk.toString('latin1')
      if (!/<head(?:\s[^>]*)?>/i.test(pending) && pending.length < SEARCH_LIMIT) return done()
      const html = insert(pending)
      pending = null
      done(null, html)
    },
    flush(done) {
      done(null, pending ? insert(pending) : undefined)
    },
  })
}
