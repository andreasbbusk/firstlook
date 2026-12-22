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

/** What decided when the page was there, one sentence each. */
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
    const reasons = [
      ...explainBlank(events, first.at),
      ...(jump
        ? [`A layout shift came at ${formatTime(jump.at)}, after LCP.`, jump.what, jump.why]
        : []),
    ]
    return reasons.length ? reasons : ['Nothing held LCP back.']
  }
  return [
    ...explainWait(events, main, moves),
    ...(jump ? [`A layout shift came at ${formatTime(jump.at)}.`, jump.what, jump.why] : []),
  ]
}

/** The biggest shift that people saw after they could have started reading. */
export function findJump(events: PageEvent[], firstAt: number) {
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
    what: `${describeMove(biggest).filter(Boolean).join(' moved ')}.`,
    why: explainPush(list(pushers)),
  }
}

/** Whether something that came at `at` can have moved the rest at `movedAt`. */
export const isPusher = (at: number, movedAt: number, firstAt: number) =>
  at > firstAt && at <= movedAt && movedAt - at < TOGETHER

export const explainPush = (pusher?: string) =>
  pusher
    ? `${pusher} probably pushed it. Keep a space ready for it.`
    : 'Look for something near it that changed size, such as an image without a set height.'

/** Why FCP was late, if it was. The headline first. */
function explainBlank(events: PageEvent[], firstAt: number) {
  if (firstAt < NOTICEABLE) return []
  const html = events.find(
    (event) => event.kind === 'shown' && event.isFromHtml && isSomething(event.thing),
  )
  if (!html)
    return ['FCP waited for your JavaScript.', 'The HTML had nothing to show before it ran.']
  if (firstAt - html.at < NOTICEABLE) {
    return ['FCP waited for your server.', `The HTML came after ${formatTime(html.at)}.`]
  }
  return [
    'FCP waited for blocking CSS or JavaScript.',
    `The HTML was there after ${formatTime(html.at)}. Look for stylesheets and scripts in the head.`,
  ]
}

const isSomething = (thing: Thing) => nameThing(thing) !== NOTHING_YET

/** What held LCP back. The headline first. */
export function explainWait(
  events: PageEvent[],
  { at, addedAt, isFromHtml, thing }: Extract<PageEvent, { kind: 'main' }>,
  moves: Row[] = [],
) {
  const name = nameThing(thing)
  if (at - addedAt > NOTICEABLE) {
    const firstAt = events.find(({ kind }) => kind === 'first')?.at ?? 0
    const since = isFromHtml && addedAt <= firstAt ? 'from the start' : `at ${formatTime(addedAt)}`
    if (thing.tag === 'img') {
      return [
        'LCP waited for an image file.',
        `${name} was in the DOM ${since}. The file came ${formatTime(at - addedAt)} later: look for a large image, or preload it.`,
      ]
    }
    const { delay, duration } = findEntrance(events, moves)?.moves ?? {}
    if (duration !== undefined) {
      return [
        'An animation held LCP back.',
        `${name} was in the DOM ${since}. It ${delay ? `waited ${formatTime(delay)}, then took` : 'took'} ${formatTime(duration)} to come in.`,
      ]
    }
    return [
      'LCP was in the DOM, but hidden.',
      `${name} was there ${since}. Look for an entrance animation or a slow font.`,
    ]
  }
  if (isFromHtml) {
    return [
      'LCP waited for your server.',
      `It sent ${name} later than the rest. Look for slow data on the server.`,
    ]
  }
  const answered = findSuspect(events)
  const reads = events.filter((event) => event.kind === 'read').filter(({ at }) => at <= addedAt)
  const sentences = [
    ...(answered
      ? [
          `LCP probably waited for ${nameUrl(answered)}.`,
          `${name} came right after it answered. Delay it to be sure.`,
        ]
      : ['LCP waited for your JavaScript.', `${name} was not in the HTML.`]),
    ...explainQueue(events, answered),
  ]
  if (reads.length) {
    const keys = list(reads.toReversed().map(({ key }) => `“${key}”`))
    sentences.push(`It may need ${keys} from the browser’s storage, which a server can’t see.`)
  }
  return sentences
}

/** The animation that LCP came in with. */
export function findEntrance(events: PageEvent[], moves: Row[]) {
  const main = events.findLast((event) => event.kind === 'main')
  if (!main || main.at - main.addedAt <= NOTICEABLE || main.thing.tag === 'img') return undefined
  return moves.findLast(
    ({ moves: own, ids, start, end }) =>
      own && end > main.addedAt && start < main.at && ids.some((id) => main.within?.includes(id)),
  )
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
    `${nameUrl(last.url)} was only sent at ${formatTime(last.at)}, right after ${nameUrl(before.url)} answered. If it doesn’t need that answer, send both at once.`,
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
  return [`The page was done after ${formatTime(end)}.`, 'Your browser reported no LCP.']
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
    sentences.push(`LCP waits for ${name}.`)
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
