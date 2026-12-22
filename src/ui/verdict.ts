import type { PageEvent, Thing } from '../events.ts'
import type { Comparison } from './compare.ts'
import { formatTime, list, nameThing } from './words.ts'

const nameInSentence = (thing: Thing) =>
  nameThing(thing).replace(/^(An?|The) /, (article) => article.toLowerCase())

/** A shorter gap than this reads as one page appearing, not as two parts. */
const NOTICEABLE = 300

/** The answer in plain words, one sentence each: when the page was there, and what it waited for. */
export function describeNormal(events: PageEvent[]) {
  if (!events.length) {
    return ['Nothing was recorded.', 'Check that your app is running, then reload.']
  }
  const first = events.find(({ kind }) => kind === 'first')
  const main = events.findLast((event) => event.kind === 'main')
  if (!first || !main) return describeEnd(events)

  const name = nameInSentence(main.thing)
  const gap = main.at - first.at
  if (gap < NOTICEABLE) {
    return [
      `The main content, ${name}, was there after ${formatTime(main.at)}.`,
      describeNext(events),
    ]
  }
  return [
    `Your page looked half finished for ${formatTime(gap)}: something showed after ${formatTime(first.at)}, but the main content, ${name}, came after ${formatTime(main.at)}.`,
    ...explainWait(events, first.at, main),
  ]
}

function explainWait(
  events: PageEvent[],
  firstAt: number,
  { at, addedAt }: Extract<PageEvent, { kind: 'main' }>,
) {
  if (addedAt === undefined || at - addedAt > NOTICEABLE) {
    const since = addedAt === undefined ? 'in the HTML' : `in the page after ${formatTime(addedAt)}`
    return [
      `It was already ${since} but stayed hidden, so look for an entrance animation or a slow image, font or stylesheet.`,
    ]
  }
  const answered = events
    .filter((event) => event.kind === 'request')
    .filter(({ url, at, duration }) => {
      return url.startsWith('/') && at + duration > firstAt && at + duration <= addedAt
    })
    .toSorted((a, b) => a.at + a.duration - b.at - b.duration)
    .at(-1)
  const reads = events.filter((event) => event.kind === 'read').filter(({ at }) => at <= addedAt)
  const sentences = [
    answered
      ? `JavaScript added it after ${answered.url} answered. Pick that request to check if it waited for it.`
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

function describeEnd(events: PageEvent[]) {
  const end = Math.max(
    ...events.map((event) => event.at + (event.kind === 'request' ? event.duration : 0)),
  )
  return [`The page was done after ${formatTime(end)}.`, describeNext(events)]
}

const describeNext = (events: PageEvent[]) =>
  events.some((event) => event.kind === 'request' && event.url.startsWith('/'))
    ? 'Pick a request to see what waits for it.'
    : 'It made no requests to your app after loading, so there is nothing to delay.'

export function describeDelay(url: string, delay: number, { events, missing }: Comparison) {
  const things = (effect: string) =>
    events.flatMap(({ event, effect: own }) =>
      own === effect && event.kind === 'shown' ? [nameInSentence(event.thing)] : [],
    )
  const lateRequests = events.flatMap(({ event, effect }) =>
    effect === 'late' && event.kind === 'request' && event.url !== url ? [event.url] : [],
  )
  const isMainLate = events.some(({ event, effect }) => effect === 'late' && event.kind === 'main')
  const late = [...(isMainLate ? ['the main content'] : []), ...things('late'), ...lateRequests]
  const meanwhile = things('new')
  const gone = missing.flatMap((event) =>
    event.kind === 'shown' ? [nameInSentence(event.thing)] : [],
  )

  const sentences = [
    late.length
      ? `When ${url} is ${formatTime(delay)} late, so ${isPlural(late) ? 'are' : 'is'} ${list(late, 3)}.`
      : `Nothing else is late when ${url} is ${formatTime(delay)} late.`,
  ]
  if (meanwhile.length) sentences.push(`This time the page also showed ${list(meanwhile)}.`)
  if (gone.length) sentences.push(`It never showed ${list(gone)}.`)
  return sentences
}

const isPlural = (names: string[]) => new Set(names).size > 1
