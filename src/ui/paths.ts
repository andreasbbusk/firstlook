export type Address = {
  path: string
  /** Only when it is another app than the one on screen. */
  port?: number
}

/**
 * The page someone means, whether they type `account`, `/account`, `:5173/account` or paste the full
 * address. Nothing, if firstlook can't show it: another website, or firstlook itself.
 */
export function toAddress(input: string, app: string, ownPort: number): Address | undefined {
  const address = input.trim()
  const [host = '', digits] =
    /^(?:(?:http:\/\/)?(?:localhost|127\.0\.0\.1)(?::(\d+))?|:(\d+))(?=\/|$)/
      .exec(address)
      ?.filter((part) => part !== undefined) ?? []
  if (!host && /^(\w+:\/\/|:)/.test(address)) return undefined
  const path = `/${address.slice(host.length).replace(/^\/+/, '')}`
  if (!digits || app.endsWith(`:${digits}`)) return { path }
  const port = Number(digits)
  return port > 0 && port <= 65535 && port !== ownPort ? { path, port } : undefined
}
