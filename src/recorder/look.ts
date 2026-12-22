import type { Look } from '../events.ts'

const NOT_STYLES = new Set(['offset', 'computedOffset', 'easing', 'composite'])

/** Says how an animation moves something, in the words of the code that made it. */
export function toLook(animation: Animation, at: number): Look {
  const effect = animation.effect as KeyframeEffect
  const frames = effect.getKeyframes()
  const { delay = 0, easing = 'linear' } = effect.getTiming()
  const { activeDuration, duration } = effect.getComputedTiming()
  const first = frames[0]
  const last = frames.at(-1)
  const isCss = animation instanceof CSSAnimation
  // The browser tells about a CSS animation when its delay is over, and about others before it.
  const from = isCss ? at : at + Math.max(0, delay)
  const end = from + Number(activeDuration)
  return {
    source: isCss ? 'animation' : animation instanceof CSSTransition ? 'transition' : 'script',
    from,
    to: Number.isFinite(end) ? end : null,
    delay: Math.max(0, delay),
    duration: Number(duration),
    // CSS animations keep their easing on each keyframe.
    easing: easing === 'linear' ? (first?.easing ?? easing) : easing,
    changes: Object.keys({ ...first, ...last })
      .filter((name) => !NOT_STYLES.has(name))
      .map((name) => ({
        property: name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`),
        // One that ends where it began moves in between.
        values: [
          ...new Set(frames.flatMap((frame) => (frame[name] == null ? [] : [String(frame[name])]))),
        ],
      }))
      .filter(({ values }) => values.length > 1),
  }
}

/** Fewer steps than this are a few changes, not a movement. */
const STEPS = 5
/** Steps further apart than this are not one movement, in milliseconds. */
const BREAK = 100

/** Something a script moves by hand: it writes a new style on every frame. */
export type Run = { from: number; to: number; steps: number; first: string; last: string }

export function addStep(runs: Run[], at: number, style: string) {
  const run = runs.at(-1)
  if (!run || at - run.to > BREAK)
    runs.push({ from: at, to: at, steps: 1, first: style, last: style })
  else if (run.to !== at) Object.assign(run, { to: at, steps: run.steps + 1, last: style })
  else run.last = style
}

export function runToLook({ from, to, steps, first, last }: Run, now: number): Look | undefined {
  if (steps < STEPS) return undefined
  const before = readStyle(first)
  const after = readStyle(last)
  return {
    source: 'frames',
    from,
    to: now - to < BREAK ? null : to,
    delay: 0,
    duration: to - from,
    easing: '',
    changes: [...after]
      .filter(([property, value]) => before.get(property) !== value)
      .map(([property, value]) => ({
        property,
        values: [before.get(property), value].filter((one) => one !== undefined),
      })),
  }
}

const readStyle = (style: string) =>
  new Map(
    style.split(';').flatMap((declaration) => {
      const colon = declaration.indexOf(':')
      if (colon < 0) return []
      return [[declaration.slice(0, colon).trim(), declaration.slice(colon + 1).trim()] as const]
    }),
  )
