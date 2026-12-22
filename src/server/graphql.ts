const KEYS = new Set(['query', 'variables', 'operationName', 'extensions'])

/**
 * The name of a GraphQL request that only reads, or nothing if it may change data. When in doubt
 * it is not a read: a request with anything unexpected in it could be some other kind of API.
 */
export function readQueryName(body: string): string | undefined {
  let requests: unknown
  try {
    requests = JSON.parse(body)
  } catch {
    return undefined
  }
  const names = (Array.isArray(requests) ? requests : [requests]).map(nameQuery)
  return names.length && names.every((name) => name !== undefined) ? names.join(' ') : undefined
}

function nameQuery(request: unknown): string | undefined {
  if (typeof request !== 'object' || request === null) return undefined
  if (Object.keys(request).some((key) => !KEYS.has(key))) return undefined
  const { query, operationName } = request as { query?: unknown; operationName?: unknown }
  if (typeof query !== 'string') return undefined

  // Text and comments can contain anything, so only what is left counts.
  const code = query.replace(/"""[\s\S]*?"""|"(?:\\.|[^"\\\n])*"|#[^\n]*/g, ' ')
  let depth = 0
  let outside = ''
  for (const character of code) {
    if ('{(['.includes(character)) outside += depth++ ? '' : character
    else if ('})]'.includes(character)) depth--
    else if (!depth) outside += character
    if (depth < 0) return undefined
  }
  const definitions = outside.split('{').slice(0, -1)
  const isRead = definitions.every((one) => /^\s*(query\b|fragment\b|$)/.test(one))
  if (depth || !definitions.length || outside.split('{').at(-1)?.trim() || !isRead) return undefined
  const name = typeof operationName === 'string' ? operationName : /\bquery\s+(\w+)/.exec(code)?.[1]
  return name && /^\w+$/.test(name) ? name : 'query'
}
