import type { Still } from '../events.ts'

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
