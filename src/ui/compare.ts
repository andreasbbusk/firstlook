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
  for (const event of toTimeline(normal)) {
    const same = unpaired.get(identify(event))
    if (same) same.push(event)
    else unpaired.set(identify(event), [event])
  }

  const events = toTimeline(delayed).map((event): Compared => {
    const before = unpaired.get(identify(event))?.shift()
    if (!before) return { event, effect: 'new' }
    // Two loads never take exactly the same time. Half the delay is far beyond that noise.
    // And nothing that waited for the answer can come before it.
    const isLate = event.at - before.at > delay / 2 && event.at >= answeredAt
    return { event, effect: isLate ? 'late' : 'same', normalAt: before.at }
  })
  return { events, missing: [...unpaired.values()].flat() }
}

/** What belongs on the timeline: the page can have several candidates for its main content. */
export function toTimeline(events: PageEvent[]) {
  const main = events.findLast(({ kind }) => kind === 'main')
  const wanted = events.filter(
    (event) =>
      event.kind !== 'read' && event.kind !== 'script' && (event.kind !== 'main' || event === main),
  )
  return joinShifts(wanted)
}

/** Shifts that follow each other this quickly are one movement, in milliseconds. */
const FLOWING = 100

/** Something that grows slowly pushes the same things on every frame. People see that as one move. */
function joinShifts(events: PageEvent[]) {
  const joined: PageEvent[] = []
  let last: { index: number; at: number } | undefined
  for (const event of events) {
    const before = last && joined[last.index]
    if (event.kind !== 'shift') joined.push(event)
    else if (
      last &&
      before?.kind === 'shift' &&
      event.at - last.at < FLOWING &&
      identify(before) === identify(event)
    ) {
      const moved = before.moved.map((thing, index) => ({
        ...thing,
        x: thing.x + event.moved[index]!.x,
        y: thing.y + event.moved[index]!.y,
      }))
      joined[last.index] = { ...before, score: before.score + event.score, moved }
      last.at = event.at
    } else {
      last = { index: joined.length, at: event.at }
      joined.push(event)
    }
  }
  return joined
}

function identify(event: PageEvent) {
  if (event.kind === 'request') return `request ${event.url}`
  if (event.kind === 'shown') return `shown ${event.thing.text || event.thing.selector}`
  if (event.kind === 'shift') return `shift ${event.moved.map(({ selector }) => selector).join()}`
  if (event.kind === 'main') return `main ${event.thing.text || event.thing.selector}`
  return event.kind
}
