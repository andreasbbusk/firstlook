import { describeCode, explainMoves } from './moves.ts'
import type { Recording } from './recording.ts'
import type { Row } from './rows.ts'
import { DELAY } from './store.ts'
import { explainPush, explainWait, findSuspect, isPusher, TOGETHER } from './verdict.ts'
import { canHoldBack, formatTime, nameUrl } from './words.ts'

const TWIN =
  'The page had already asked for this and was still waiting. Browsers often let the second one wait for the first. Some frameworks ask twice, but only while you develop.'

export type Explanation = {
  /** What it means, for someone who has never seen this kind of thing. */
  meaning: string
  /** What else happened that may explain it. */
  clues: string[]
  /** The request to hold back to be sure. */
  check?: string
  /** What developers and other tools call it, one line each. */
  facts?: string[]
}

export function explain(row: Row, recording: Recording): Explanation {
  const own = explainKind(row, recording)
  return { ...own, clues: [...explainEffect(row, recording), ...own.clues] }
}

function explainKind(row: Row, { rows, events, firstAt }: Recording): Explanation {
  const cause = findAnswerBefore(row, rows)

  if (row.moves) {
    const [meaning = '', ...clues] = explainMoves(row.moves, row.end === row.start)
    if (cause) clues.push(`It was set off right after ${nameUrl(cause)} answered.`)
    return { meaning, clues, facts: describeCode(row.moves), check: cause }
  }

  if (row.blocked) {
    return {
      meaning: `firstlook stopped this ${row.blocked}, because it could change your data.`,
      clues: ['Let it through if it only reads.'],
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
      meaning: next
        ? `${next.label} appeared right after the answer.`
        : 'Nothing new appeared right after the answer.',
      clues: [
        ...(cause ? [`It started right after ${nameUrl(cause)} answered.`] : []),
        ...(isTwin ? [TWIN] : []),
        ...(isOwn ? [] : ['It goes to another server, so it can’t be held back.']),
      ],
      check: isOwn ? row.url : undefined,
    }
  }
  if (row.kind === 'shown') {
    return {
      meaning: row.isFromHtml
        ? 'It was in the HTML from your server.'
        : `JavaScript added it${cause ? `, right after ${nameUrl(cause)} answered` : ''}.`,
      clues:
        row.start < firstAt ? [`The screen was still blank until ${formatTime(firstAt)}.`] : [],
      check: cause,
    }
  }
  if (row.kind === 'shift') {
    if (row.start < firstAt) {
      return {
        meaning: 'Nobody saw it: the screen was still blank.',
        clues: [],
      }
    }
    const pusher = rows.findLast(
      ({ kind, start }) => kind === 'shown' && isPusher(start, row.start, firstAt),
    )
    return {
      meaning: 'People can lose their place or click the wrong thing.',
      clues: [explainPush(pusher?.label)],
      facts: ['Layout shift (CLS)'],
    }
  }
  if (row.kind === 'first') {
    return {
      meaning: 'The screen was blank until now.',
      clues: [],
      facts: ['First Contentful Paint (FCP)'],
    }
  }
  const moves = rows.filter(({ kind }) => kind === 'motion')
  const main = events.findLast((event) => event.kind === 'main')
  return {
    meaning: 'The largest text or image on the first screen.',
    clues: main && row.start > firstAt ? explainWait(events, main, moves) : [],
    check: findSuspect(events),
    facts: ['Largest Contentful Paint (LCP)'],
  }
}

function explainEffect({ effect, normalStart = 0, url }: Row, { heldBack }: Recording) {
  if (!heldBack) return []
  if (url === heldBack) return [`Held back for ${formatTime(DELAY)}.`]
  if (effect === 'late') {
    return [
      `It waits for ${nameUrl(heldBack)}. Normally it comes after ${formatTime(normalStart)}.`,
    ]
  }
  if (effect === 'new') return ['It only happened this time.']
  return [`It does not wait for ${nameUrl(heldBack)}.`]
}

function findAnswerBefore(row: Row, rows: Row[]) {
  const startedAt = row.start - (row.moves?.delay ?? 0)
  return rows.findLast(
    ({ kind, url, end }) =>
      kind === 'request' &&
      url !== row.url &&
      url !== undefined &&
      canHoldBack(url) &&
      end <= startedAt &&
      startedAt - end < TOGETHER,
  )?.url
}
