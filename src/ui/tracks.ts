import type { Filter } from './filter.ts'
import { KINDS } from './kinds.ts'

/** The four things to look at, each with its question, colour and key. */
export const TRACKS = [
  {
    value: 'network',
    name: 'Network',
    text: 'Fetch and XHR: what waits for what?',
    key: 'N',
    mark: `${KINDS.request.mark} w-3`,
  },
  {
    value: 'paint',
    name: 'Paint',
    text: 'FCP, LCP and what enters: when, and from HTML or JavaScript?',
    key: 'P',
    mark: KINDS.shown.mark,
  },
  {
    value: 'animation',
    name: 'Animation',
    text: 'Transitions, keyframes, WAAPI and rAF: are the timings the same?',
    key: 'A',
    mark: `${KINDS.motion.mark} w-3`,
  },
  {
    value: 'shift',
    name: 'Layout shift',
    text: 'What moved, how far, and what pushed it?',
    key: 'L',
    mark: KINDS.shift.mark,
  },
] as const satisfies { value: Filter; name: string; text: string; key: string; mark: string }[]

export const ALL: Filter[] = TRACKS.map(({ value }) => value)
