import type { Missed, PageEvent, Thing } from '../events.ts'
import type { Row } from './rows.ts'
import { type Comparison, toTimeline } from './compare.ts'
import {
  canHoldBack,
  describeMove,
  formatTime,
  list,
  nameThing,
  nameUrl,
  NOTHING_YET,
} from './words.ts'

const nameInSentence = (thing: Thing) =>
  nameThing(thing).replace(/^(An?|The) /, (article) => article.toLowerCase())

/** A shorter gap than this reads as one page appearing, not as two parts. */
const NOTICEABLE = 300
/** What moves less than this is easy to miss, in pixels. */
const JUMP = 20
/** Two things this close together probably belong together. A hint, never proof. */
export const TOGETHER = 50

/** The answer in plain words, one sentence each: when the page was there, and what it waited for. */
export function describeNormal(events: PageEvent[], moves: Row[] = []) {
  return [
    ...describeLoad(events, moves),
    ...describeFailed(events),
    ...describeBlocked(events),
    ...(isHalfFinished(events) ? [] : describeNext(events)),
  ]
}

/** Why there is nothing to show, and what to do about it. */
export function describeMissed(missed: Missed | null, app: string) {
  const address = app.replace('http://', '')
  switch (missed?.reason) {
    case 'down':
      return ['Your app isn’t running.', `Start it on ${address}. Your page then loads by itself.`]
    case 'broken':
      return [
        'Your app hung up.',
        `Something runs on ${address}, but it doesn’t answer over http. Does it use https?`,
      ]
    case 'away':
      return [
        `Your app sent you to ${missed.site}.`,
        'firstlook can only record your own app. If it wants you to log in, do that on your app’s own tab, then reload.',
      ]
    case 'no-page': {
      const { status, type } = missed
      return status >= 400
        ? [
            `Your app answered with ${status}.`,
            'There was no page in the answer. Try another address.',
          ]
        : [
            'This isn’t a page.',
            `Your app answered with ${type || 'nothing'}. Try another address.`,
          ]
    }
    default:
      return [
        'Nothing was recorded.',
        'Check that the page opens on your app’s own tab, then reload.',
      ]
  }
}

/** A page that says something went wrong loads like any other, so its speed is not the news. */
export function describeStatus(status: number, path: string) {
  if (status < 400) return []
  return [
    status === 404 ? `Your app has no page at ${path}.` : `Your app answered with error ${status}.`,
  ]
}

function describeFailed(events: PageEvent[]) {
  const failed = events.flatMap((event) =>
    event.kind === 'request' && event.status >= 400 && !event.blocked ? [nameUrl(event.url)] : [],
  )
  return failed.length ? [`${list(failed)} failed, so something may be missing.`] : []
}

function describeBlocked(events: PageEvent[]) {
  const blocked = events.flatMap((event) =>
    event.kind === 'request' && event.blocked ? [nameUrl(event.url)] : [],
  )
  if (!blocked.length) return []
  return [
    `firstlook blocked ${list(blocked)}, because it could change data. Pick it to let it through.`,
  ]
}

function describeLoad(events: PageEvent[], moves: Row[]) {
  const first = events.find(({ kind }) => kind === 'first')
  const main = events.findLast((event) => event.kind === 'main')
  if (!first || !main) return describeEnd(events)

  const jump = findJump(events, first.at)
  if (!isHalfFinished(events)) {
    const ready = `Your page was ready after ${formatTime(main.at)}`
    return [
      jump ? `${ready}, but jumped at ${formatTime(jump.at)}.` : `${ready}.`,
      ...(jump ? [jump.story] : []),
      ...explainBlank(events, first.at),
    ]
  }
  return [
    `Your page looked half finished for ${formatTime(main.at - first.at)}.`,
    ...explainWait(events, main, moves),
    ...(jump ? [`It also jumped at ${formatTime(jump.at)}. ${jump.story}`] : []),
  ]
}

/** The biggest move that people saw after they could have started reading. */
function findJump(events: PageEvent[], firstAt: number) {
  const measure = ({ moved }: Extract<PageEvent, { kind: 'shift' }>) =>
    Math.max(0, ...moved.map(({ x, y }) => Math.max(Math.abs(x), Math.abs(y))))
  const [biggest] = toTimeline(events)
    .filter((event) => event.kind === 'shift')
    .filter((event) => event.at - firstAt >= NOTICEABLE && measure(event) >= JUMP)
    .toSorted((a, b) => measure(b) - measure(a))
  if (!biggest) return undefined
  const { at } = biggest
  const pushers = events.flatMap((event) =>
    event.kind === 'shown' && isPusher(event.at, at, firstAt) ? [nameThing(event.thing)] : [],
  )
  return {
    at,
    story: `${describeMove(biggest).join(' ')}. ${explainPush(list(pushers))}`,
  }
}

/** Whether something that came at `at` can have moved the rest at `movedAt`. */
export const isPusher = (at: number, movedAt: number, firstAt: number) =>
  at > firstAt && at <= movedAt && movedAt - at < TOGETHER

export const explainPush = (pusher?: string) =>
  pusher
    ? `${pusher} probably pushed it. Keep a space ready for it.`
    : 'Look for something near it that changed size, such as an image without a set height.'

/** Why the screen stayed blank for so long, if it did. */
function explainBlank(events: PageEvent[], firstAt: number) {
  if (firstAt < NOTICEABLE) return []
  const html = events.find(
    (event) => event.kind === 'shown' && event.isFromHtml && isSomething(event.thing),
  )
  if (!html) return ['The screen was blank until your JavaScript had built the page.']
  if (firstAt - html.at < NOTICEABLE) return [`Your server took ${formatTime(html.at)} to answer.`]
  return [
    `Your server had answered after ${formatTime(html.at)}. Look for styles or scripts that have to load first.`,
  ]
}

const isSomething = (thing: Thing) => nameThing(thing) !== NOTHING_YET

/** Why the main content came later than the first thing to see. */
export function explainWait(
  events: PageEvent[],
  { at, addedAt, isFromHtml, thing, within = [] }: Extract<PageEvent, { kind: 'main' }>,
  moves: Row[] = [],
) {
  const name = nameThing(thing)
  if (at - addedAt > NOTICEABLE) {
    const firstAt = events.find(({ kind }) => kind === 'first')?.at ?? 0
    const since =
      isFromHtml && addedAt <= firstAt ? 'from the start' : `after ${formatTime(addedAt)}`
    if (thing.tag === 'img') {
      return [
        `${name} was in the page ${since}, but its file came later. Look for a large or slow image.`,
      ]
    }
    const entrance = moves.findLast(
      ({ ids, start, end }) => end > addedAt && start < at && ids.some((id) => within.includes(id)),
    )
    if (entrance?.moves) {
      const { delay, duration, stagger } = entrance.moves
      const turn = delay || stagger ? 'waited its turn and then ' : ''
      return [
        `${name} was there ${since}, but an animation held it back.`,
        `It ${turn}took ${formatTime(duration)} to come in. Pick its “${entrance.outcome!.split(' over ')[0]}” row to watch it slowly.`,
      ]
    }
    return [
      `${name} was there ${since}, but hidden. Look for an entrance animation or a slow image or font.`,
    ]
  }
  if (isFromHtml) {
    return [`Your server sent ${name} later than the rest. Look for slow data on the server.`]
  }
  const answered = findSuspect(events)
  const reads = events.filter((event) => event.kind === 'read').filter(({ at }) => at <= addedAt)
  const sentences = [
    answered
      ? `${name} came right after ${nameUrl(answered)} answered. Hold that back to be sure.`
      : `${name} had to wait for your JavaScript.`,
    ...explainQueue(events, answered),
  ]
  if (reads.length) {
    const keys = list(reads.toReversed().map(({ key }) => `“${key}”`))
    sentences.push(`It may need ${keys} from the browser’s storage, which a server can’t see.`)
  }
  return sentences
}

/** A request that waited for another one costs both their times, and the last one gets the blame. */
function explainQueue(events: PageEvent[], url?: string) {
  const requests = events.filter((event) => event.kind === 'request')
  const last = requests.findLast((one) => one.url === url)
  const firstAt = events.find(({ kind }) => kind === 'first')?.at ?? 0
  if (!last || last.at - firstAt < NOTICEABLE) return []
  const before = findAnswered(requests, last)
  if (!before) return []
  return [
    `${nameUrl(last.url)} was only asked for after ${formatTime(last.at)}, right after ${nameUrl(before.url)} answered. If it doesn’t need that answer, ask for both at once.`,
  ]
}

/** The request that answered right before this one was sent. */
const findAnswered = (
  requests: Extract<PageEvent, { kind: 'request' }>[],
  { url, at }: { url: string; at: number },
) =>
  requests
    .map((one) => ({ url: one.url, end: one.at + one.duration }))
    .filter((one) => one.url !== url && one.end <= at && at - one.end < TOGETHER)
    .toSorted((a, b) => a.end - b.end)
    .at(-1)

/** Whether the page looked half finished for long enough to notice. */
export function isHalfFinished(events: PageEvent[]) {
  const first = events.find(({ kind }) => kind === 'first')
  const main = events.findLast(({ kind }) => kind === 'main')
  return first !== undefined && main !== undefined && main.at - first.at >= NOTICEABLE
}

/** The request that answered last between the first thing to see and the main content. */
export function findSuspect(events: PageEvent[]) {
  const first = events.find(({ kind }) => kind === 'first')
  const main = events.findLast((event) => event.kind === 'main')
  if (!first || !main || main.isFromHtml) return undefined
  const { addedAt } = main
  if (main.at - addedAt > NOTICEABLE) return undefined
  return events
    .filter((event) => event.kind === 'request')
    .map(({ url, at, duration }) => ({ url, end: at + duration }))
    .filter(({ url, end }) => canHoldBack(url) && end > first.at && end <= addedAt)
    .toSorted((a, b) => a.end - b.end)
    .at(-1)?.url
}

function describeEnd(events: PageEvent[]) {
  const isBlank = !events.some(
    (event) => event.kind === 'first' || (event.kind === 'shown' && isSomething(event.thing)),
  )
  if (isBlank) {
    return ['Your page stayed blank.', 'Look for an error in the console on your app’s own tab.']
  }
  const end = Math.max(
    ...events.map((event) => event.at + (event.kind === 'request' ? event.duration : 0)),
  )
  return [
    `The page was done after ${formatTime(end)}.`,
    'Your browser didn’t say which part was the main content.',
  ]
}

const describeNext = (events: PageEvent[]) =>
  events.some((event) => event.kind === 'request' && canHoldBack(event.url))
    ? ['Pick a request to see what waits for it.']
    : []

export function describeDelay(url: string, delay: number, { events, missing }: Comparison) {
  const first = events.find(({ event }) => event.kind === 'first')
  const things = (effect: string, from = 0) =>
    events.flatMap(({ event, effect: own }) =>
      own === effect && event.kind === 'shown' && event.at >= from
        ? [nameInSentence(event.thing)]
        : [],
    )
  const lateRequests = events.flatMap(({ event, effect }) =>
    effect === 'late' && event.kind === 'request' && event.url !== url ? [nameUrl(event.url)] : [],
  )
  const isMainLate = events.some(({ event, effect }) => effect === 'late' && event.kind === 'main')
  const late = [...things('late'), ...lateRequests]
  // On a blank screen nobody saw it.
  const meanwhile = things('new', first?.event.at)
  const gone = missing.flatMap((event) =>
    event.kind === 'shown' ? [nameInSentence(event.thing)] : [],
  )

  const name = nameUrl(url)
  const sentences: string[] = []
  if (first?.effect === 'late') {
    sentences.push(`Your whole page waits for ${name}.`, 'The screen stays blank until it answers.')
  } else if (isMainLate) {
    sentences.push(`The main content waits for ${name}.`)
    if (late.length) sentences.push(`So ${isPlural(late) ? 'do' : 'does'} ${list(late)}.`)
  } else if (late.length) {
    sentences.push(`${toStart(list(late))} ${isPlural(late) ? 'wait' : 'waits'} for ${name}.`)
  } else {
    sentences.push(`Nothing waits for ${name}.`)
    sentences.push(`It came ${formatTime(delay)} late, and the rest came as usual.`)
  }
  if (meanwhile.length) sentences.push(`Meanwhile the page showed ${list(meanwhile)}.`)
  if (gone.length) sentences.push(`It never showed ${list(gone)}.`)
  return sentences
}

const isPlural = (names: string[]) => new Set(names).size > 1

const toStart = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
