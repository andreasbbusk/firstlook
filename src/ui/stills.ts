import type { Still } from '../events.ts'
import type { Recording } from './recording.ts'
import { describeRow, toMoment } from './rows.ts'
import { NOTHING_YET } from './words.ts'

/** The screen the page loads on, in pixels. */
export const SCREEN = { width: 1280, height: 800 }

/** What was on screen at a moment. Nothing, if the browser had not drawn anything yet. */
export function findStill(
  { stills, firstAt }: { stills: Still[]; firstAt: number },
  time: number,
): Still | undefined {
  if (time < firstAt) return undefined
  return stills.findLast(({ at }) => at <= time) ?? stills[0]
}

export type Picture = {
  at: number
  /** Empty while the screen was still blank. */
  html?: string
  /** How long it stayed that way. Not known for the last one. */
  duration?: number
  /** What was new since the picture before it. */
  changes: string[]
}

/** Nobody can tell pictures apart that follow each other faster than a screen draws. */
const ONE_FRAME = 17

/** The load as a series of pictures: one for each time something changed on screen. */
export function toPictures({
  rows,
  stills,
  firstAt,
}: Pick<Recording, 'rows' | 'stills' | 'firstAt'>) {
  if (!stills.length) return []
  const pictures: Picture[] = [{ at: 0, changes: ['A blank screen'] }]
  const seen = rows
    .filter(({ kind, label }) => kind !== 'request' && label !== NOTHING_YET)
    .map((row) => ({ at: toMoment(row, firstAt), change: describeRow(row) }))
    .toSorted((a, b) => a.at - b.at)
  for (const { at, change } of seen) {
    const html = findStill({ stills, firstAt }, at)?.html
    const last = pictures.at(-1)!
    const isSame = html === last.html || at - last.at < ONE_FRAME
    if (last.html !== undefined && isSame) Object.assign(last, { html }).changes.push(change)
    else pictures.push({ at, html, changes: [change] })
  }
  return pictures.map((picture, index) => {
    const next = pictures[index + 1]
    return next ? { ...picture, duration: next.at - picture.at } : picture
  })
}
