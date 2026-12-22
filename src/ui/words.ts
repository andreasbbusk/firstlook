import type { PageEvent, Thing } from '../events.ts'

const TEXT_LIMIT = 36

const NAMES: Record<string, string> = {
  img: 'An image',
  picture: 'An image',
  svg: 'An icon',
  canvas: 'A drawing',
  video: 'A video',
  iframe: 'An embedded page',
  button: 'A button',
  a: 'A link',
  input: 'A form field',
  textarea: 'A form field',
  select: 'A form field',
  ul: 'A list',
  ol: 'A list',
  li: 'A list item',
  table: 'A table',
}

/** Names something the way a person would point at it: by the words on it, or by what it is. */
export function nameThing({ tag, text }: Pick<Thing, 'tag' | 'text'>) {
  if (tag === 'body' || tag === 'html') return text ? 'The whole page' : 'An empty page'
  if (!text) return NAMES[tag] ?? 'A box without text'
  if (text.length <= TEXT_LIMIT) return `“${text}”`
  const cut = text.slice(0, TEXT_LIMIT)
  const lastSpace = cut.lastIndexOf(' ')
  return `“${cut.slice(0, lastSpace > TEXT_LIMIT / 2 ? lastSpace : TEXT_LIMIT)}…”`
}

export function describeMove({ moved }: Extract<PageEvent, { kind: 'shift' }>) {
  // Something with words on it is the easiest to recognise, and "the whole page" says too little.
  const isClear = ({ tag, text }: Thing) => text !== '' && tag !== 'body' && tag !== 'html'
  const thing =
    moved.find((one) => isClear(one) && (one.x || one.y)) ?? moved.find(isClear) ?? moved[0]
  if (!thing) return 'Something moved'
  const { x, y } = thing
  const [distance, direction] =
    Math.abs(y) >= Math.abs(x) ? [y, y > 0 ? 'down' : 'up'] : [x, x > 0 ? 'right' : 'left']
  const others = moved.length - 1
  const subject = nameThing(thing) + (others > 0 ? ` and ${others} more` : '')
  // The page itself also shrinks and grows, so its own position says little about what moved.
  return distance && isClear(thing)
    ? `${subject} moved ${direction} ${Math.abs(distance)} px`
    : `${subject} moved`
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
  ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`

/** Another server's requests do not pass through firstlook, so they cannot be held back. */
export const canHoldBack = (url: string) => !/^\w+:\/\//.test(url)
