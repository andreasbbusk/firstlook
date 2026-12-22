/**
 * The page someone means, whether they type `account`, `/account` or paste the full address. Nothing,
 * if the address is not in their app: opening the same path there would show another page.
 */
export function toPath(input: string, app: string) {
  const address = input.trim()
  const local = /^(?:https?:\/\/)?(?:localhost|127\.0\.0\.1)(:\d+)?(?=\/|$)/.exec(address)
  const isOther = local ? local[1] && app && !app.endsWith(local[1]) : /^\w+:\/\//.test(address)
  if (isOther) return undefined
  return `/${address.slice(local?.[0].length ?? 0).replace(/^\/+/, '')}`
}
