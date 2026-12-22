import type { PageEvent, Thing } from '../events.ts'
import type { Comparison } from './compare.ts'
import { canHoldBack, formatTime, list, nameThing, nameUrl } from './words.ts'

const nameInSentence = (thing: Thing) =>
  nameThing(thing).replace(/^(An?|The) /, (article) => article.toLowerCase())

/** A shorter gap than this reads as one page appearing, not as two parts. */
const NOTICEABLE = 300

/** The answer in plain words, one sentence each: when the page was there, and what it waited for. */
export function describeNormal(events: PageEvent[]) {
  return [...describeLoad(events), ...describeBlocked(events)]
}

function describeBlocked(events: PageEvent[]) {
  const blocked = events.flatMap((event) =>
    event.kind === 'request' && event.blocked ? [nameUrl(event.url)] : [],
  )
  if (!blocked.length) return []
  return [
    `firstlook blocked ${list(blocked)}, because it could change data. If something is missing on the page, pick the request to let it through.`,
  ]
}

function describeLoad(events: PageEvent[]) {
  if (!events.length) {
    return ['Nothing was recorded.', 'Check that your app is running, then reload.']
  }
  const first = events.find(({ kind }) => kind === 'first')
  const main = events.findLast((event) => event.kind === 'main')
  if (!first || !main) return describeEnd(events)

  const name = nameInSentence(main.thing)
  const gap = main.at - first.at
  if (!isHalfFinished(events)) {
    return [
      `The main content was there after ${formatTime(main.at)}.`,
      `Your browser counts ${name} as the main content.`,
      describeNext(events),
    ]
  }
  return [
    `Your page looked half finished for ${formatTime(gap)}.`,
    `Something showed after ${formatTime(first.at)}, but the main content, ${name}, came after ${formatTime(main.at)}.`,
    ...explainWait(events, main),
  ]
}

/** Why the main content came later than the first thing to see. */
export function explainWait(
  events: PageEvent[],
  { at, addedAt }: Extract<PageEvent, { kind: 'main' }>,
) {
  if (addedAt === undefined || at - addedAt > NOTICEABLE) {
    const since = addedAt === undefined ? 'in the HTML' : `in the page after ${formatTime(addedAt)}`
    return [
      `It was already ${since} but stayed hidden, so look for an entrance animation or a slow image, font or stylesheet.`,
    ]
  }
  const answered = findSuspect(events)
  const reads = events.filter((event) => event.kind === 'read').filter(({ at }) => at <= addedAt)
  const sentences = [
    answered
      ? `JavaScript added it after ${nameUrl(answered)} answered. Hold that request back to check if it waited for it.`
      : 'It was not in the HTML and no request answered in between, so it waited for your JavaScript.',
  ]
  if (reads.length) {
    const keys = list(reads.toReversed().map(({ key }) => `“${key}”`))
    sentences.push(
      `Before that, the page read ${keys} from the browser's storage. If the main content needs that, a server can't send it ready-made.`,
    )
  }
  return sentences
}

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
  if (!first || !main?.addedAt) return undefined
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
  const end = Math.max(
    ...events.map((event) => event.at + (event.kind === 'request' ? event.duration : 0)),
  )
  return [
    `The page was done after ${formatTime(end)}.`,
    'Your browser didn’t report which part was the main content, so firstlook can’t say if it came late.',
    describeNext(events),
  ]
}

const describeNext = (events: PageEvent[]) =>
  events.some((event) => event.kind === 'request' && canHoldBack(event.url))
    ? 'Pick a request and hold it back to see what waits for it.'
    : 'It made no requests to your app after loading, so there is nothing to hold back.'

export function describeDelay(url: string, delay: number, { events, missing }: Comparison) {
  const things = (effect: string) =>
    events.flatMap(({ event, effect: own }) =>
      own === effect && event.kind === 'shown' ? [nameInSentence(event.thing)] : [],
    )
  const lateRequests = events.flatMap(({ event, effect }) =>
    effect === 'late' && event.kind === 'request' && event.url !== url ? [nameUrl(event.url)] : [],
  )
  const isMainLate = events.some(({ event, effect }) => effect === 'late' && event.kind === 'main')
  const late = [...things('late'), ...lateRequests]
  const meanwhile = things('new')
  const gone = missing.flatMap((event) =>
    event.kind === 'shown' ? [nameInSentence(event.thing)] : [],
  )

  const name = nameUrl(url)
  const sentences = [
    isMainLate
      ? `The main content waits for ${name}.`
      : late.length
        ? `${toStart(list(late, 1))} ${isPlural(late) ? 'wait' : 'waits'} for ${name}.`
        : `Nothing waits for ${name}.`,
    late.length
      ? `When it was ${formatTime(delay)} late, so ${isPlural(late) ? 'were' : 'was'} ${list(late, 3)}.`
      : `It was ${formatTime(delay)} late, and ${isMainLate ? 'so was the main content' : 'everything else came as usual'}.`,
  ]
  if (meanwhile.length) sentences.push(`This time the page also showed ${list(meanwhile)}.`)
  if (gone.length) sentences.push(`It never showed ${list(gone)}.`)
  return sentences
}

const isPlural = (names: string[]) => new Set(names).size > 1

const toStart = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
