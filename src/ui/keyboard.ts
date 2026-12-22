import { useEffect, useEffectEvent } from 'react'

/** Calls `react` for each key that is meant for firstlook, and not for what has the focus. */
export function useKeys(react: (event: KeyboardEvent) => void) {
  const listen = useEffectEvent((event: KeyboardEvent) => {
    // With one of these, a key belongs to the browser: Alt and an arrow go back a page.
    if (event.metaKey || event.ctrlKey || event.altKey) return
    // An open panel closes on Escape, and has fields and buttons of its own.
    if (isTyping(event.target) || document.querySelector('[popover="auto"]:popover-open')) return
    react(event)
  })
  useEffect(() => {
    const stop = new AbortController()
    window.addEventListener('keydown', (event) => listen(event), { signal: stop.signal })
    return () => stop.abort()
  }, [])
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  target.matches('textarea, input:not([type="range"], [type="radio"])')
