import type { PageEvent } from '../events.ts'
import type { Row } from './rows.ts'
import { findAnswered, findEntrance, findSuspect } from './verdict.ts'
import { formatTime, nameUrl } from './words.ts'

/** What LCP waited for, one after the other. Together they are all of LCP. */
export type Part = {
  name: 'Server' | 'JavaScript' | 'Fetch' | 'Image' | 'Animation' | 'Render'
  from: number
  to: number
  /** The requests of a `Fetch`, in the order they were sent. */
  urls?: string[]
}

/** The network and what moves keep the colour of their track. */
export const PART_MARKS: Record<Part['name'], string> = {
  Server: 'bg-ink/20',
  JavaScript: 'bg-ink/55',
  Fetch: 'bg-request',
  Image: 'bg-request/50',
  Animation: 'bg-motion',
  Render: 'bg-shown/50',
}

export function toParts(events: PageEvent[], moves: Row[]): Part[] {
  const main = events.findLast((event) => event.kind === 'main')
  if (!main) return []
  const { at, addedAt, isFromHtml, respondedAt, thing } = main
  const parts: Part[] = []
  let from = 0
  const add = (name: Part['name'], until: number, urls?: string[]) => {
    const to = Math.min(until, at)
    // Less than this rounds to nothing.
    if (to - from < 0.5) return
    parts.push({ name, from, to, ...(urls && { urls }) })
    from = to
  }

  add('Server', isFromHtml ? Math.max(respondedAt, addedAt) : respondedAt)
  if (!isFromHtml) {
    const chain = toChain(events, addedAt)
    if (chain.length) {
      add('JavaScript', chain[0]!.at)
      add(
        'Fetch',
        Math.max(...chain.map((one) => one.at + one.duration)),
        chain.map(({ url }) => url),
      )
      add('Render', addedAt)
    } else add('JavaScript', addedAt)
  }
  if (thing.tag === 'img') add('Image', at)
  else if (findEntrance(events, moves)) add('Animation', at)
  else {
    // Getting it on screen started when the answer came.
    const last = parts.at(-1)
    if (last?.name === 'Render') last.to = at
    else add('Render', at)
  }
  return parts
}

/** The requests LCP waited for, each one sent right after the one before it answered. */
function toChain(events: PageEvent[], addedAt: number) {
  const requests = events.filter((event) => event.kind === 'request')
  const url = findSuspect(events) ?? findAnswered(requests, { url: '', at: addedAt })?.url
  const chain: typeof requests = []
  let next = requests.findLast((one) => one.url === url && one.at + one.duration <= addedAt)
  while (next && !chain.includes(next)) {
    chain.unshift(next)
    const before = findAnswered(requests, next)
    next = requests.findLast((one) => one.url === before?.url && one.at < chain[0]!.at)
  }
  return chain
}

/** `620 ms, /list and then /messages` */
export const describePart = ({ from, to, urls }: Part) =>
  [formatTime(to - from), urls?.map(nameUrl).join(' and then ')].filter(Boolean).join(', ')
