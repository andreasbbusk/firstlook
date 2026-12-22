import type { PageEvent, Thing } from '../events.ts'

const TEXT_LIMIT = 36

export const NOTHING_YET = 'An empty page'

/** Names an element by the words on it, or else the way the code and DevTools do. */
export function nameThing({
  tag,
  text,
  selector,
}: Omit<Thing, 'id' | 'selector'> & { selector?: string }) {
  if (tag === 'body' || tag === 'html') return text ? 'The page' : NOTHING_YET
  if (!text) return selector || `<${tag}>`
  if (text.length <= TEXT_LIMIT) return `“${text}”`
  const cut = text.slice(0, TEXT_LIMIT)
  const lastSpace = cut.lastIndexOf(' ')
  return `“${cut.slice(0, lastSpace > TEXT_LIMIT / 2 ? lastSpace : TEXT_LIMIT)}…”`
}

/** What moved, and how far. */
export function describeMove({
  moved,
}: Extract<PageEvent, { kind: 'shift' }>): [name: string, outcome: string] {
  // Something with words on it is the easiest to recognise, and "the page" says too little.
  const isClear = ({ tag, text }: Thing) => text !== '' && tag !== 'body' && tag !== 'html'
  const thing =
    moved.find((one) => isClear(one) && (one.x || one.y)) ?? moved.find(isClear) ?? moved[0]
  if (!thing) return ['Something', '']
  const { x, y } = thing
  const [distance, direction] =
    Math.abs(y) >= Math.abs(x) ? [y, y > 0 ? 'down' : 'up'] : [x, x > 0 ? 'right' : 'left']
  const others = moved.length - 1
  const subject = nameThing(thing) + (others > 0 ? ` and ${others} more` : '')
  // The page itself also shrinks and grows, so its own position says little about what moved.
  return distance && isClear(thing)
    ? [subject, `${Math.abs(distance)} px ${direction}`]
    : [subject, '']
}

/** "A, B and 2 more" */
export function list(names: string[], limit = 2) {
  const unique = [...new Set(names)]
  const rest = unique.length - limit
  if (rest > 0) return `${unique.slice(0, limit).join(', ')} and ${rest} more`
  return unique.length > 1
    ? `${unique.slice(0, -1).join(', ')} and ${unique.at(-1)}`
    : (unique[0] ?? '')
}

export const formatTime = (ms: number) =>
  Math.round(ms) < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`

/** In kilobytes, as DevTools counts them. */
export const formatSize = (bytes: number) =>
  bytes < 1_000_000
    ? `${(bytes / 1000).toFixed(bytes < 10_000 ? 1 : 0)} kB`
    : `${(bytes / 1_000_000).toFixed(1)} MB`

/** A layout shift score, with enough digits to tell a small one from none. */
export const formatScore = (score: number) => score.toFixed(score > 0 && score < 0.01 ? 4 : 2)

/** Another server's requests do not pass through firstlook, so they cannot be delayed. */
export const canHoldBack = (url: string) => !/^\w+:\/\//.test(url)

/** An address as short as it can be while a developer still recognises it. */
export function nameUrl(url: string) {
  const [, address = '', operation = ''] = /^(.*?)( \([\w ]+\))?$/.exec(url) ?? []
  const [path = '', query] = address.split('?')
  const shortQuery = query && query.length > 24 ? '…' : query
  return path.split('/').map(nameSegment).join('/') + (query ? `?${shortQuery}` : '') + operation
}

function nameSegment(segment: string) {
  const [first = '', ...others] = segment.split(',')
  if (others.length) return `${first} and ${others.length} more`
  if (segment.length <= 32) return segment
  try {
    // While developing, TanStack Start packs a server function's file and name into its address.
    const json = atob(segment.replaceAll('-', '+').replaceAll('_', '/'))
    const { export: name } = JSON.parse(json) as { export?: unknown }
    if (typeof name === 'string') return name.replace(/_createServerFn_handler$/, '')
  } catch {
    // It is just a long word.
  }
  return `${segment.slice(0, 12)}…`
}
