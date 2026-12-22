const base =
  'inline-flex items-center gap-2 rounded-full font-medium transition-[scale,background-color,color,opacity] duration-150 ease-out active:scale-97 motion-reduce:active:scale-100 disabled:pointer-events-none disabled:opacity-35'

const text = `${base} min-h-8 px-3.5 py-1 text-sm`

export const inkButton = `${text} bg-ink text-sheet hover:bg-ink/85`
/** The one action to start with. */
export const signalButton = `${text} bg-signal hover:bg-signal/80`
export const quietButton = `${text} bg-ink/7 hover:bg-ink/14`
/** For what tests a cause: the one thing on screen that changes how the page loads. */
export const requestButton = `${text} bg-request text-left wrap-anywhere text-white hover:bg-request/85`
/** A tool in a bar. Always give it an `aria-label` and a `title`. */
export const iconButton = `${base} size-7 shrink-0 justify-center hover:bg-ink/8`
