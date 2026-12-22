import type { Film, Still } from '../events.ts'
import type { Recording } from './recording.ts'
import { describeRow, toMoment } from './rows.ts'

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

/** What a view needs to draw any moment. */
export type Moments = Film & Pick<Recording, 'firstAt'>

export type Picture = {
  at: number
  /** How long it stayed that way. Not known for the last one. */
  duration?: number
  /** What was new since the picture before it. */
  changes: string[]
}

/** Nobody can tell pictures apart that follow each other faster than a screen draws. */
const ONE_FRAME = 17

/** The load as a series of pictures: one for each time something changed on screen. */
export function toPictures({ rows, ...moments }: Moments & Pick<Recording, 'rows'>) {
  const { stills, motions, firstAt } = moments
  if (!stills.length) return []
  const isDifferent = (before: number, after: number) => {
    const still = findStill(moments, after)
    const isBetween = ({ at }: { at: number }) => at > before && at <= after
    return (
      still?.html !== findStill(moments, before)?.html ||
      still?.changes.some(isBetween) ||
      motions.some(isBetween)
    )
  }

  const pictures: Picture[] = [{ at: 0, changes: ['A blank screen'] }]
  const seen = rows
    .filter(({ kind }) => kind !== 'request' && kind !== 'motion')
    .map((row) => ({ at: toMoment(row, firstAt), change: describeRow(row) }))
    .toSorted((a, b) => a.at - b.at)
  for (const { at, change } of seen) {
    const last = pictures.at(-1)!
    const isNew = at - last.at >= ONE_FRAME && isDifferent(last.at, at)
    if (pictures.length > 1 && !isNew) last.changes.push(change)
    else pictures.push({ at, changes: [change] })
  }
  return pictures.map((picture, index) => {
    const next = pictures[index + 1]
    return next ? { ...picture, duration: next.at - picture.at } : picture
  })
}
