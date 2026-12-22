import { describeMoves } from './moves.ts'
import type { Recording } from './recording.ts'
import type { Row } from './rows.ts'
import { DELAY } from './store.ts'
import { explainPush, explainWait, findSuspect, isPusher, TOGETHER } from './verdict.ts'
import { canHoldBack, formatScore, formatTime, nameUrl } from './words.ts'

const TWIN =
  'The page had already sent this and was still waiting. Browsers often let the second one wait for the first. Some frameworks send it twice, but only in development.'

export type Fact = [name: string, value: string]

export type Explanation = {
  /** What to know that no single value says. */
  notes: string[]
  /** Everything we know about it, by the name developers use. */
  facts: Fact[]
  /** The request to delay to be sure. */
  check?: string
}

export function explain(row: Row, recording: Recording): Explanation {
  const { notes, facts, check } = explainKind(row, recording)
  return {
    notes: [...explainEffect(row, recording), ...notes],
    facts: [...facts, ...(row.detail && !row.url ? [['Element', row.detail] satisfies Fact] : [])],
    check,
  }
}

function explainKind(row: Row, { rows, events, firstAt }: Recording): Explanation {
  const cause = findAnswerBefore(row, rows)?.url
  // Timing is a hint and no proof, so it says when and not why.
  const after: Fact[] = cause ? [['Right after', nameUrl(cause)]] : []

  if (row.moves) {
    return { notes: [], facts: [...describeMoves(row.moves), ...after], check: cause }
  }
  if (row.blocked) {
    return {
      notes: [
        `firstlook blocked this ${row.blocked}, because it could change your data. Let it through if it only reads.`,
      ],
      facts: [],
    }
  }
  if (row.kind === 'request') {
    const isOwn = row.url !== undefined && canHoldBack(row.url)
    const isTwin = rows.some(
      (one) => one !== row && one.url === row.url && one.start <= row.start && one.end > row.start,
    )
    const next = rows.find(
      ({ kind, start }) => kind === 'shown' && start >= row.end && start - row.end < TOGETHER,
    )
    return {
      notes: [
        ...(isTwin ? [TWIN] : []),
        ...(isOwn ? [] : ['It goes to another server, so firstlook can’t delay it.']),
      ],
      facts: [
        ['Answered', formatTime(row.end)],
        ...after,
        ['Then entered', next?.label ?? 'nothing'],
      ],
      check: isOwn ? row.url : undefined,
    }
  }
  if (row.kind === 'shown') {
    return {
      notes: [],
      facts: [
        ['Added by', row.isFromHtml ? 'the HTML from your server' : 'JavaScript'],
        ...after,
        ...(row.start < firstAt
          ? [['Painted', `with FCP, at ${formatTime(firstAt)}`] as Fact]
          : []),
      ],
      check: cause,
    }
  }
  if (row.kind === 'shift') {
    const pusher = rows.findLast(
      ({ kind, start }) => kind === 'shown' && isPusher(start, row.start, firstAt),
    )
    return {
      notes: [
        row.start < firstAt
          ? 'Nobody saw it: the screen was still blank.'
          : explainPush(pusher?.label),
      ],
      facts: [
        ['Score', formatScore(row.score ?? 0)],
        ...(row.outcome ? [['Moved', row.outcome] as Fact] : []),
      ],
    }
  }
  if (row.kind === 'first') {
    return { notes: ['The screen was blank until now.'], facts: [] }
  }
  const main = events.findLast((event) => event.kind === 'main')
  return {
    notes:
      main && row.start > firstAt
        ? explainWait(
            events,
            main,
            rows.filter(({ kind }) => kind === 'motion'),
          )
        : [],
    facts: main ? [['In the DOM', formatTime(main.addedAt)]] : [],
    check: findSuspect(events),
  }
}

function explainEffect({ effect, normalStart = 0, url }: Row, { heldBack }: Recording) {
  if (!heldBack) return []
  if (url === heldBack) return [`Delayed by ${formatTime(DELAY)}.`]
  if (effect === 'late') {
    return [`It waits for ${nameUrl(heldBack)}. Normally it comes at ${formatTime(normalStart)}.`]
  }
  if (effect === 'new') return ['It only happened this time.']
  return [`It does not wait for ${nameUrl(heldBack)}.`]
}

/** The request that was answered right before this started. */
export function findAnswerBefore(row: Row, rows: Row[]) {
  const startedAt = row.start - (row.moves?.delay ?? 0)
  return rows.findLast(
    ({ kind, url, end }) =>
      kind === 'request' &&
      url !== row.url &&
      url !== undefined &&
      canHoldBack(url) &&
      end <= startedAt &&
      startedAt - end < TOGETHER,
  )
}
