import type { Film, Still } from '../events.ts'
import type { Recording } from './recording.ts'
import { toMoment } from './rows.ts'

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

/** Nobody can tell moments apart that follow each other faster than a screen draws. */
const ONE_FRAME = 17

/** Every moment something changed on screen, for the arrow keys. */
export function toSteps({ rows, ...moments }: Moments & Pick<Recording, 'rows'>) {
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
  const steps = [0]
  const seen = rows
    .filter(({ kind }) => kind !== 'request' && kind !== 'script' && kind !== 'motion')
    .map((row) => toMoment(row, firstAt))
    .toSorted((a, b) => a - b)
  for (const at of seen) {
    const last = steps.at(-1)!
    if (steps.length === 1 || (at - last >= ONE_FRAME && isDifferent(last, at))) steps.push(at)
  }
  return steps
}
