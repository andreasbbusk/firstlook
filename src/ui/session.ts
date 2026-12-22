import { useFirstlook } from './store.ts'

const KEY = 'firstlook'

/**
 * Reloading the browser records the same page again, for the same visitor and in the same view.
 * What could hold a login, and what the user let through, is left out on purpose.
 */
export function continueSession() {
  const saved = sessionStorage.getItem(KEY)
  if (saved) useFirstlook.setState(JSON.parse(saved))
  useFirstlook.subscribe(({ asked, visitor, view }) => {
    sessionStorage.setItem(KEY, JSON.stringify({ asked, path: asked, visitor, view }))
  })
}
