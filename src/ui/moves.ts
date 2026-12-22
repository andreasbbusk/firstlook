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
  /** How long after each other they start. */
  stagger: number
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
    const last = group.at(-1)!
    const { thing: _, from, to, ...look } = first
    const end = to === null ? from : Math.max(...group.map((one) => one.to ?? one.from))
    const count = new Set(group.map(({ thing }) => thing.id)).size
    const names = new Set(group.map(({ thing }) => nameThing(thing)))
    const verb = describeChange(look.changes)
    return {
      kind: 'motion',
      start: from,
      end,
      label:
        names.size === 1 && count > 1 ? `${[...names][0]} and ${count - 1} more` : list([...names]),
      outcome:
        to === null
          ? `${count > 1 ? 'keep' : 'keeps'} moving`
          : `${verb} over ${formatTime(end - from)}`,
      detail: [...new Set(group.map(({ thing }) => thing.selector))].join(', '),
      ids: group.map(({ thing }) => thing.id),
      moves: {
        ...look,
        count,
        stagger: count > 1 ? Math.round((last.from - from) / (group.length - 1)) : 0,
      },
    }
  })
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

function describeChange(changes: Look['changes']) {
  const has = (pattern: RegExp) => changes.some(({ property }) => pattern.test(property))
  const opacity = changes.find(({ property }) => property === 'opacity')?.values
  if (opacity && opacity.length > 1) {
    return Number(opacity.at(-1)) >= Number(opacity[0]) ? 'faded in' : 'faded out'
  }
  if (has(/^(transform|translate|scale|rotate|offset)/)) return 'moved'
  if (has(LAYOUT)) return 'changed size'
  if (has(/color|background|fill|stroke/)) return 'changed colour'
  return 'changed'
}

const SOURCES = {
  animation: 'CSS animation',
  transition: 'CSS transition',
  script: 'Started by JavaScript',
  frames: 'Moved by JavaScript on every frame',
}

/** What to look for in the code, and which numbers to change there. */
export function describeCode({ source, name, duration, easing, delay, changes }: Moves) {
  const facts = [name ? `${SOURCES[source]} “${name}”` : SOURCES[source]]
  if (source !== 'frames') facts.push(formatTime(duration), easing)
  if (delay) facts.push(`${formatTime(delay)} delay`)
  return [
    facts.join(', '),
    ...changes.map(({ property, values }) => `${property}: ${values.map(shorten).join(' → ')}`),
  ]
}

function shorten(value: string) {
  const rounded = value.replace(/\d+\.\d{3,}/g, (number) =>
    String(Number(Number(number).toFixed(2))),
  )
  return rounded.length > 44 ? `${rounded.slice(0, 43)}…` : rounded
}

export function explainMoves(
  { source, count, stagger, duration, delay, changes }: Moves,
  isEndless: boolean,
) {
  if (isEndless) return ['It repeats forever, so it does not count as loading.']
  const sentences: string[] = []
  if (stagger) {
    sentences.push(
      `Each takes ${formatTime(duration)}, and they start ${formatTime(stagger)} apart.`,
    )
  } else if (count > 1) sentences.push('They move together.')
  if (delay)
    sentences.push(
      `${count > 1 ? 'The first' : 'It'} waited ${formatTime(delay)} before it started.`,
    )
  const heavy = changes
    .filter(({ property }) => LAYOUT.test(property))
    .map(({ property }) => property)
  if (heavy.length) {
    sentences.push(
      `Changing ${list(heavy)} makes the browser lay the page out again on every frame. transform does not.`,
    )
  }
  if (source === 'frames') sentences.push('It can stutter while the page is busy.')
  return sentences.length ? sentences : ['It started right away.']
}
