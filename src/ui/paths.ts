/** The page someone means, whether they type `account`, `/account` or paste the full address. */
export function toPath(input: string) {
  const path = input.trim().replace(/^(https?:\/\/)?(localhost|127\.0\.0\.1)(:\d+)?(?=\/|$)/, '')
  return `/${path.replace(/^\/+/, '')}`
}
