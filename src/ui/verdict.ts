import type { PageEvent, Thing } from '../events.ts'
import type { Comparison } from './compare.ts'
import { formatTime, list, nameThing } from './words.ts'

const nameInSentence = (thing: Thing) =>
  nameThing(thing).replace(/^(An?|The) /, (article) => article.toLowerCase())

/** The answer in plain words, one sentence each. */
export function describeNormal(events: PageEvent[]) {
  if (!events.length) {
    return ['Nothing was recorded.', 'Check that your app is running, then reload.']
  }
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
  const late = [...things('late'), ...lateRequests]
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
