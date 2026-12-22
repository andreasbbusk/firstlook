import type { Look, Motion, Thing } from '../events.ts'
import type { Row } from './rows.ts'
import { formatTime, list, nameThing } from './words.ts'

/** What is over faster than the screen draws twice, nobody sees. In milliseconds. */
const SEEN = 34
/** What starts this close together on one element is one movement. */
const TOGETHER = 17
/** Equal movements that follow each other this quickly were made as one. */
const STAGGER = 250

type Move = Look & { thing: Thing; name?: string }
export type Moves = Omit<Look, 'from' | 'to'> & {
  name?: string
  count: number
  /** How long after each other they start. 0 when that differs. */
  stagger: number
  /** The slowest of them, when they are not all as fast. */
  slowest: number
}

/**
 * One row for what people see as one movement. A page has dozens of animations: one per property,
 * and one per word or card.
 */
export function toMoveRows(motions: Motion[]): Row[] {
  const groups: Move[][] = []
  for (const move of toMoves(motions)) {
    const group = groups.findLast((one) => {
      const last = one.at(-1)!
      if (identify(last) !== identify(move)) return false
      return move.to === null || move.from - last.from <= STAGGER
    })
    if (group) group.push(move)
    else groups.push([move])
  }
  return groups.map((group) => {
    const [first] = group as [Move]
    const { thing: _, from, to, ...look } = first
    const end = to === null ? from : Math.max(...group.map((one) => one.to ?? one.from))
    const count = new Set(group.map(({ thing }) => thing.id)).size
    const names = new Set(group.map(({ thing }) => nameThing(thing)))
    return {
      kind: 'motion',
      term: TERMS[look.source],
      start: from,
      end,
      label:
        look.name && group.every(({ thing }) => !thing.text)
          ? // Without words, the name of the keyframes says more than the first class.
            look.name + (count > 1 ? ` on ${count} elements` : '')
          : names.size === 1 && count > 1
            ? `${[...names][0]} and ${count - 1} more`
            : list([...names]),
      outcome: to === null ? 'infinite' : formatTime(end - from),
      detail: [...new Set(group.map(({ thing }) => thing.selector))].join(', '),
      ids: group.map(({ thing }) => thing.id),
      moves: {
        ...look,
        count,
        stagger: count > 1 ? findStagger(group) : 0,
        slowest: Math.max(...group.map(({ duration }) => duration)),
      },
    }
  })
}

/** Reads it from the delays in the code if they have any, because a measured start waits for a frame. */
function findStagger(group: Move[]) {
  const toGaps = (times: number[]) =>
    times
      .toSorted((a, b) => a - b)
      .slice(1)
      .map((time, index, later) => time - (index ? later[index - 1]! : Math.min(...times)))
  const delays = toGaps(group.map(({ delay }) => delay))
  const isSet = delays.some((gap) => gap > 0)
  const gaps = isSet ? delays : toGaps(group.map(({ from }) => from))
  const isEven = Math.max(...gaps) - Math.min(...gaps) <= (isSet ? 1 : SEEN)
  return isEven ? Math.round(gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length) : 0
}

/** Everything that starts on one element in the same instant, as one. */
function toMoves(motions: Motion[]) {
  const moves: Move[] = []
  const all = motions
    .flatMap(({ look, thing, name, until }): Move[] => {
      if (!look || !thing) return []
      const to = look.to === null || until === undefined ? look.to : Math.min(look.to, until)
      return to !== null && to - look.from < SEEN ? [] : [{ ...look, to, thing, name }]
    })
    .toSorted((a, b) => a.from - b.from)
  for (const move of all) {
    const index = moves.findLastIndex(
      (one) =>
        one.thing.id === move.thing.id &&
        (one.to === null) === (move.to === null) &&
        // A script that moves things by hand starts later than the browser, and how much later
        // depends on how busy the page is.
        (move.source === 'frames' && one.source !== 'frames'
          ? move.from <= (one.to ?? Infinity)
          : move.from - one.from < TOGETHER),
    )
    const same = moves[index]
    if (!same) {
      moves.push(move)
      continue
    }
    // Libraries let the browser run some properties and move others by hand. The first says more.
    const isByHand = move.source === 'frames' && same.source !== 'frames'
    const isBetter = same.source === 'frames' && move.source !== 'frames'
    const isLonger = (move.to ?? 0) > (same.to ?? 0)
    const base = isBetter || (isLonger && !isByHand) ? move : same
    const others = (base === move ? same : move).changes.filter(
      ({ property }) => !base.changes.some((one) => one.property === property),
    )
    moves[index] = { ...base, changes: [...base.changes, ...others] }
  }
  return moves.toSorted((a, b) => a.from - b.from)
}

const identify = ({ source, name, duration, easing, to, changes }: Move) =>
  [
    source,
    name,
    // Someone who watches things that never stop does not tell a fast one from a slow one.
    ...(source === 'frames' || to === null ? [to === null] : [duration, easing]),
    ...changes.map(({ property }) => property).toSorted(),
  ].join()

const LAYOUT =
  /^(width|height|top|left|right|bottom|inset|margin|padding|(min|max)-(width|height)|font-size|border(-\w+)?-width|line-height|gap|flex-basis|grid-template-\w+)/
const COMPOSITED = /^(opacity|transform|translate|scale|rotate|offset|filter|backdrop-filter)/

/** The API that made it, which is also what to search the code for. */
const TERMS = {
  animation: 'Keyframes',
  transition: 'Transition',
  script: 'WAAPI',
  frames: 'rAF',
}

/** What it costs the browser on every frame. */
function describeCost({ source, changes }: Moves) {
  if (changes.some(({ property }) => LAYOUT.test(property))) return 'layout on every frame'
  if (source === 'frames') return 'style on every frame, on the main thread'
  return changes.every(({ property }) => COMPOSITED.test(property))
    ? undefined
    : 'paint on every frame'
}

/** The numbers to change in the code, by the name they have there. */
export function describeMoves(moves: Moves): [name: string, value: string][] {
  const { source, name, duration, slowest, easing, delay, stagger, changes } = moves
  const cost = describeCost(moves)
  const range = slowest - duration > 1 ? ` to ${formatTime(slowest)}` : ''
  const facts: [string, string][] = []
  if (name) facts.push(['Name', name])
  if (source !== 'frames')
    facts.push(['Duration', formatTime(duration) + range], ['Easing', easing])
  if (delay) facts.push(['Delay', formatTime(delay)])
  if (stagger) facts.push(['Stagger', formatTime(stagger)])
  return [
    ...facts,
    ...changes.map(({ property, values }): [string, string] => [
      property,
      values.map(shorten).join(' → '),
    ]),
    // Only what is worth a change.
    ...(cost ? [['Cost', cost] as [string, string]] : []),
  ]
}

function shorten(value: string) {
  const rounded = value.replace(/\d+\.\d{3,}/g, (number) =>
    String(Number(Number(number).toFixed(2))),
  )
  return rounded.length > 44 ? `${rounded.slice(0, 43)}…` : rounded
}

/** Whether everything that moves does so in the same time and the same way. */
export function describeTimings(rows: Row[]) {
  const all = rows.flatMap(({ moves }) => moves ?? [])
  if (!all.length) return ['No animations while the page loads.']
  const timings = new Map<string, number>()
  for (const moves of rows.flatMap((row) => (row.end > row.start && row.moves) || [])) {
    if (moves.source === 'frames') continue
    const timing = `${formatTime(moves.duration)} ${moves.easing}`
    timings.set(timing, (timings.get(timing) ?? 0) + moves.count)
  }
  const [first, ...others] = [...timings].toSorted(([, a], [, b]) => b - a)
  const heavy = all.flatMap(({ changes }) =>
    changes.map(({ property }) => property).filter((property) => LAYOUT.test(property)),
  )
  return [
    !first
      ? 'Nothing here has a fixed duration.'
      : others.length
        ? `${timings.size} different timings.`
        : `Everything uses ${first[0]}.`,
    ...(others.length
      ? [
          `${list(
            [first!, ...others].map(([name, count]) => `${name} (${count})`),
            4,
          )}.`,
        ]
      : []),
    ...(heavy.length ? [`Animating ${list(heavy)} costs a layout on every frame.`] : []),
  ]
}
