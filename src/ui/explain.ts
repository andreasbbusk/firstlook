import type { Recording } from './recording.ts'
import type { Row } from './rows.ts'
import { DELAY } from './store.ts'
import { explainWait, findSuspect } from './verdict.ts'
import { canHoldBack, formatTime, nameUrl } from './words.ts'

/** Two things this close together probably belong together. A hint, never proof. */
const TOGETHER = 50

export type Explanation = {
  /** What it means, for someone who has never seen this kind of thing. */
  meaning: string
  /** What else happened that may explain it. */
  clues: string[]
  /** The request to hold back to be sure. */
  check?: string
  /** What developers and other tools call it. */
  term?: string
}

export function explain(row: Row, recording: Recording): Explanation {
  const own = explainKind(row, recording)
  return { ...own, clues: [...explainEffect(row, recording), ...own.clues] }
}

function explainKind(row: Row, { rows, events, firstAt }: Recording): Explanation {
  const cause = findAnswerBefore(row, rows)

  if (row.blocked) {
    return {
      meaning: `firstlook stopped this ${row.blocked}, because it could change your data.`,
      clues: ['Let it through if it only reads.'],
    }
  }
  if (row.kind === 'request') {
    const isOwn = row.url !== undefined && canHoldBack(row.url)
    const next = rows.find(
      ({ kind, start }) => kind === 'shown' && start >= row.end && start - row.end < TOGETHER,
    )
    return {
      meaning: next
        ? `${next.label} appeared right after the answer.`
        : 'Nothing new appeared right after the answer.',
      clues: [
        ...(cause ? [`It started right after ${nameUrl(cause)} answered.`] : []),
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
      ({ kind, start }) =>
        kind === 'shown' && start > firstAt && start <= row.start && row.start - start < TOGETHER,
    )
    return {
      meaning: pusher
        ? `${pusher.label} probably pushed it. Keep a space ready for it.`
        : 'People can lose their place or click the wrong thing.',
      clues: [],
      term: 'Layout shift (CLS)',
    }
  }
  if (row.kind === 'first') {
    return {
      meaning: 'The screen was blank until now.',
      clues: [],
      term: 'First Contentful Paint (FCP)',
    }
  }
  const main = events.findLast((event) => event.kind === 'main')
  return {
    meaning: 'The largest text or image on the first screen.',
    clues: main && row.start > firstAt ? explainWait(events, main) : [],
    check: findSuspect(events),
    term: 'Largest Contentful Paint (LCP)',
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
  return rows.findLast(
    ({ kind, url, end }) =>
      kind === 'request' &&
      url !== row.url &&
      url !== undefined &&
      canHoldBack(url) &&
      end <= row.start &&
      row.start - end < TOGETHER,
  )?.url
}
