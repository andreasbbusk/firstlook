import { Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { type ReactNode, useRef } from 'react'
import { iconButton, quietButton, signalButton } from './buttons.ts'
import { Segments } from './segments.tsx'
import { useFirstlook } from './store.ts'
import { tip } from './tooltip.tsx'
import type { usePlayback } from './use-playback.ts'

const SPEEDS = [
  { value: 1, label: 'Real time', name: 'Real time', hint: tip('As fast as it really was') },
  { value: 0.25, label: 'Slow', name: 'Slow', hint: tip('4 times slower') },
  { value: 0.1, label: 'Very slow', name: 'Very slow', hint: tip('10 times slower') },
]

type ControlsProps = {
  playback: ReturnType<typeof usePlayback>
  status?: string
  /** What the moment on screen shows, where there is no list to say so. */
  note?: string
  children: ReactNode
}

/** Play, step and speed. */
export function Controls({ playback, status, note, children }: ControlsProps) {
  const { isPlaying, speed, setSpeed, canPlay, toggle, step, pause } = playback
  const isLive = useFirstlook(({ time }) => time === null)
  const goTo = useFirstlook((state) => state.goTo)
  const playButton = useRef<HTMLButtonElement>(null)
  const PlayIcon = isPlaying ? Pause : Play
  return (
    <div className="flex items-center gap-x-1 max-lg:flex-wrap gap-y-2 pt-2.5 pb-8">
      <button
        type="button"
        aria-label="Previous picture"
        {...tip('Previous picture', { label: '←', shortcut: 'ArrowLeft' })}
        disabled={!canPlay}
        className={`${iconButton} max-sm:hidden`}
        onClick={() => step(-1)}
      >
        <SkipBack aria-hidden className="size-3.5 fill-current" />
      </button>
      <button
        ref={playButton}
        type="button"
        disabled={!canPlay}
        className={`${signalButton} w-22 justify-center`}
        {...tip(isPlaying ? 'Stop here' : 'Watch the page load', {
          label: 'Space',
          shortcut: 'Space',
        })}
        onClick={toggle}
      >
        <PlayIcon aria-hidden className="size-3.5 fill-current" />
        {isPlaying ? 'Pause' : 'Play'}
      </button>
      <button
        type="button"
        aria-label="Next picture"
        {...tip('Next picture', { label: '→', shortcut: 'ArrowRight' })}
        disabled={!canPlay}
        // Still a stop for the keyboard, or stepping to the end would lose the focus.
        aria-disabled={isLive}
        className={`${iconButton} max-sm:hidden`}
        onClick={() => step(1)}
      >
        <SkipForward aria-hidden className="size-3.5 fill-current" />
      </button>
      {children}
      {/* What comes and goes stands after the rest, so nothing gets pushed. */}
      {!isLive && (
        <button
          type="button"
          className={`${quietButton} appear mx-2 shrink-0 whitespace-nowrap max-sm:hidden`}
          {...tip('Use the page again', { label: 'Esc', shortcut: 'Escape' })}
          onClick={() => {
            // This button goes away now.
            playButton.current?.focus()
            pause()
            goTo(null)
          }}
        >
          Back to live
        </button>
      )}
      {status && (
        <p
          role="status"
          className="appear mx-2 flex min-w-0 flex-1 items-center gap-2 max-sm:sr-only"
        >
          <span aria-hidden className="recording size-2 shrink-0 rounded-full bg-shift" />
          <span className="truncate">{status}</span>
        </p>
      )}
      {note && <p className="mx-2 min-w-0 flex-1 truncate max-sm:hidden">{note}</p>}
      <div className="ml-auto shrink-0 pl-2">
        <Segments label="Playback speed" value={speed} options={SPEEDS} onChange={setSpeed} />
      </div>
    </div>
  )
}
