import { Pause, Play } from 'lucide-react'
import { tip } from './hotkeys.ts'
import type { Row } from './rows.ts'
import { useFirstlook, usePick } from './store.ts'

type RepeatButtonProps = { row: Row; firstAt: number; className: string }

/** Watching a transition takes more than one go, so it starts over until someone stops it. */
export function RepeatButton({ row, firstAt, className }: RepeatButtonProps) {
  const { playing, playPart } = usePick('playing', 'playPart')
  const Icon = playing ? Pause : Play
  return (
    <button
      type="button"
      {...tip('Only this animation, over and over', 'Space')}
      className={className}
      onClick={() => {
        if (playing) useFirstlook.setState({ playing: false })
        else playPart(Math.max(row.start, firstAt), row.end)
      }}
    >
      <Icon aria-hidden className="size-3.5 shrink-0 fill-current" />
      {playing ? 'Pause' : 'Loop'}
    </button>
  )
}
