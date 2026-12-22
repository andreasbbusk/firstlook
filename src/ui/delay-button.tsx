import { focusAnswer } from './answer-focus.ts'
import { requestButton } from './buttons.ts'
import { tip } from './hotkeys.ts'
import { DELAY, useFirstlook } from './store.ts'
import { formatTime, nameUrl } from './words.ts'

export function DelayButton({ url, isDisabled }: { url: string; isDisabled?: boolean }) {
  const delay = useFirstlook((state) => state.delay)
  return (
    <button
      type="button"
      disabled={isDisabled}
      className={requestButton}
      {...tip(
        `Loads the page again with this answer ${formatTime(DELAY)} later, to see what waits for it`,
      )}
      onClick={() => {
        focusAnswer()
        delay(url)
      }}
    >
      Delay {nameUrl(url)}
    </button>
  )
}
