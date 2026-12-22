// A bar is 36 px high, and so is every button next to one. What lies inside a bar is 28 px, so the gap
// is 4 px all around and the round ends share one centre.
// The area that reacts is larger than what you see, and lies behind the text. In high contrast only a border shows a button.
const base =
  'relative inline-flex cursor-pointer select-none items-center gap-2 rounded-full font-medium transition-[scale,background-color,color,opacity] duration-150 ease-out active:scale-97 motion-reduce:active:scale-100 disabled:pointer-events-none disabled:opacity-35 aria-disabled:pointer-events-none aria-disabled:opacity-35 isolate after:absolute after:-z-1 forced-colors:border'

const text = `${base} after:inset-x-0 after:-inset-y-1 min-h-9 px-4 py-1.5 text-sm`

export const inkButton = `${text} bg-ink text-sheet hover:bg-ink/85`
/** The one action that is always there, so it is small and round. */
export const playButton = `${base} after:-inset-1 size-9 shrink-0 justify-center bg-signal hover:bg-signal/80`
/** The one action to start with. */
export const signalButton = `${text} bg-signal hover:bg-signal/80`
export const quietButton = `${text} bg-ink/7 hover:bg-ink/14`
/** Next to a bar, for an action whose sign everyone knows. */
export const roundButton = `${base} after:-inset-1 size-9 shrink-0 justify-center bg-ink/7 hover:bg-ink/14`
/** For what tests a cause: the one thing on screen that changes how the page loads. */
export const requestButton = `${text} bg-request text-left wrap-anywhere text-white hover:bg-request/85`
/** Lies inside a bar. It has its own size, because a class added to `quietButton` can lose from the one in it. */
export const barButton = `${base} after:inset-x-0 after:-inset-y-1.5 h-7 shrink-0 bg-ink/7 px-3 text-sm hover:bg-ink/14 max-sm:px-2`
/** A tool in a bar. Always give it an `aria-label` and a `tip`. */
export const iconButton = `${base} after:-inset-x-0.5 after:-inset-y-1.5 size-7 shrink-0 justify-center hover:bg-ink/8`
