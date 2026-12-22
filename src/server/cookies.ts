/** The cookies one visit to the app uses, by name. */
export type Jar = Map<string, string>

export function toJar(header = ''): Jar {
  return new Map(
    header.split(/; */).flatMap((pair) => {
      const at = pair.indexOf('=')
      return at > 0 ? [[pair.slice(0, at), pair.slice(at + 1)] as const] : []
    }),
  )
}

export const toCookieHeader = (jar: Jar) =>
  [...jar].map(([name, value]) => `${name}=${value}`).join('; ')

export type Session = {
  jar: Jar
  /** The names of the cookies that came from the user's browser. */
  borrowed: Set<string>
  /** New values for those, as the app sent them. The user's own tab needs them to stay logged in. */
  renewed: Map<string, string>
}

/**
 * Keeps what the app sets, because a browser drops most cookies inside a frame.
 * Returns what the page's own code may read, in a form a frame does accept.
 */
export function keepCookies({ jar, borrowed, renewed }: Session, setCookies: string[]) {
  return setCookies.flatMap((cookie) => {
    const [pair = '', ...attributes] = cookie.split(/; */)
    const [[name, value] = ['', '']] = toJar(pair)
    if (!name) return []
    const read = (key: string) =>
      attributes.find((one) => one.toLowerCase().startsWith(`${key}=`))?.slice(key.length + 1)
    const maxAge = read('max-age')
    const expires = read('expires')
    const isGone =
      maxAge === undefined ? Date.parse(expires ?? '') <= Date.now() : Number(maxAge) <= 0
    if (isGone) jar.delete(name)
    else {
      if (borrowed.has(name) && jar.get(name) !== value) renewed.set(name, cookie)
      jar.set(name, value)
    }

    if (attributes.some((one) => one.toLowerCase() === 'httponly')) return []
    return [`${pair}; Path=/; SameSite=None; Secure; Partitioned${isGone ? '; Max-Age=0' : ''}`]
  })
}
