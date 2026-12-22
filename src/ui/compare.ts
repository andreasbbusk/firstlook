import type { PageEvent } from '../events.ts'

/** What holding a request back did to something on the page. */
export type Effect =
  | 'late' /** It had to wait too. */
  | 'same' /** It did not need the request. */
  | 'new' /** It only happens when the request is slow. */

export type Compared = { event: PageEvent; effect: Effect; normalAt?: number }

export type Comparison = {
  events: Compared[]
  /** What the normal load showed and the delayed one never did. */
  missing: PageEvent[]
}

/** Finds each event of a delayed load in the normal one. Repeated events are paired in order. */
export function compare(
  normal: PageEvent[],
  delayed: PageEvent[],
  url: string,
  delay: number,
): Comparison {
  const held = delayed.find((event) => event.kind === 'request' && event.url === url)
  const answeredAt = held?.kind === 'request' ? held.at + held.duration : 0

  const unpaired = new Map<string, PageEvent[]>()
  for (const event of normal) {
    const same = unpaired.get(identify(event))
    if (same) same.push(event)
    else unpaired.set(identify(event), [event])
  }

  const events = delayed.map((event): Compared => {
    const before = unpaired.get(identify(event))?.shift()
    if (!before) return { event, effect: 'new' }
    // Two loads never take exactly the same time. Half the delay is far beyond that noise.
    // And nothing that waited for the answer can come before it.
    const isLate = event.at - before.at > delay / 2 && event.at >= answeredAt
    return { event, effect: isLate ? 'late' : 'same', normalAt: before.at }
  })
  return { events, missing: [...unpaired.values()].flat() }
}

function identify(event: PageEvent) {
  if (event.kind === 'request') return `request ${event.url}`
  if (event.kind === 'shown') return `shown ${event.thing.text || event.thing.selector}`
  return `shift ${event.moved.map(({ selector }) => selector).join()}`
}
