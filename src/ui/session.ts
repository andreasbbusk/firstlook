import { useFirstlook } from './store.ts'

const KEY = 'firstlook'

/**
 * Reloading the browser records the same page again, for the same visitor and in the same view.
 * What could hold a login, and what the user let through, is left out on purpose.
 */
export function continueSession() {
  let saved = sessionStorage.getItem(KEY)
  if (saved) useFirstlook.setState(JSON.parse(saved))
  useFirstlook.subscribe(({ app, asked, visitor, view, isOpen, built }) => {
    const next = JSON.stringify({ app, asked, path: asked, visitor, view, isOpen, built })
    // Playback changes the time on every frame, and writing waits for the disk.
    if (next !== saved) sessionStorage.setItem(KEY, next)
    saved = next
  })
}
