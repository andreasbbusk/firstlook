import { Maximize, Minimize } from 'lucide-react'
import { memo } from 'react'
import { roundButton } from './buttons.ts'
import { tip, useKeys } from './hotkeys.ts'
import { usePick } from './store.ts'

export const FullPageButton = memo(function FullPageButton() {
  const { view, show } = usePick('view', 'show')
  const isFull = view === 'page'
  const toggle = () => show(isFull ? 'overview' : 'page')
  useKeys([{ hotkey: 'F', callback: toggle }])
  const Icon = isFull ? Minimize : Maximize
  return (
    <button
      type="button"
      aria-label="Full page"
      aria-pressed={isFull}
      className={roundButton}
      {...tip(isFull ? 'Back to the timeline' : 'Give the page the whole window', 'F')}
      onClick={toggle}
    >
      <Icon aria-hidden className="size-3.5" />
    </button>
  )
})
