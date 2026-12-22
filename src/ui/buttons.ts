const base =
  'rounded-md px-3.5 py-1.5 font-medium transition-transform duration-150 ease-out active:scale-97 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-request disabled:pointer-events-none disabled:opacity-40'

export const inkButton = `${base} bg-ink text-panel hover:bg-ink/85`
export const quietButton = `${base} ring-1 ring-ink/40 ring-inset hover:bg-ink hover:text-panel`
/** For what tests a cause: the one thing on screen that changes how the page loads. */
export const requestButton = `${base} bg-request text-left wrap-anywhere text-white hover:bg-request/85`
