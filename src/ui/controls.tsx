import { Pause, Play, SquareMousePointer } from 'lucide-react'
import { useRef } from 'react'
import { barButton, iconButton, playButton } from './buttons.ts'
import { toggleFilter } from './filter.ts'
import { Filters } from './filters.tsx'
import { tip, useKeys } from './hotkeys.ts'
import { useFirstlook, usePick } from './store.ts'
import { TRACKS } from './tracks.ts'
import type { usePlayback } from './use-playback.ts'

const SPEEDS = [1, 0.25, 0.1]

type ControlsProps = {
  playback: ReturnType<typeof usePlayback>
  status?: string
}

/** Play, what to look at, and two tools. */
export function Controls({ playback, status }: ControlsProps) {
  const { isPlaying, speed, setSpeed, canPlay, toggle, pause } = playback
  const isLive = useFirstlook(({ time }) => time === null)
  const { goTo, look, filters, focus, isPicking, view } = usePick(
    'goTo',
    'look',
    'filters',
    'focus',
    'isPicking',
    'view',
  )
  const play = useRef<HTMLButtonElement>(null)
  const PlayIcon = isPlaying ? Pause : Play

  const inspect = () => (focus ? look({ focus: null }) : look({ isPicking: !isPicking }))
  useKeys([
    ...TRACKS.map(({ key, value }) => ({
      hotkey: key,
      callback: () => look({ filters: toggleFilter(filters, value, false) }),
    })),
    { hotkey: 'I', callback: inspect, isOff: !canPlay || view !== 'overview' },
  ])

  return (
    <div className="flex items-center gap-1 px-4 py-3 max-sm:flex-wrap max-sm:gap-y-2">
      <button
        ref={play}
        type="button"
        aria-label={isPlaying ? 'Pause' : 'Play'}
        disabled={!canPlay}
        className={playButton}
        {...tip(isPlaying ? 'Stop here' : 'Watch the page load', 'Space')}
        onClick={toggle}
      >
        {/* A triangle looks centred when it stands a little to the right. */}
        <PlayIcon aria-hidden className={`size-4 fill-current ${isPlaying ? '' : 'ml-0.5'}`} />
      </button>
      {view !== 'page' && <Filters />}
      <div className="min-w-0 flex-1 basis-0 px-2">
        {status && (
          <p role="status" className="appear flex min-w-0 items-center gap-2">
            <span aria-hidden className="recording size-2 shrink-0 rounded-full bg-shift" />
            <span className="truncate">{status}</span>
          </p>
        )}
      </div>
      {!isLive && (
        <button
          type="button"
          className={`${barButton} appear mr-1 whitespace-nowrap`}
          {...tip('Use the page again', 'Escape')}
          onClick={() => {
            // This button goes away now.
            play.current?.focus()
            pause()
            goTo(null)
          }}
        >
          Back to live
        </button>
      )}
      <button
        type="button"
        aria-label={`Playback speed, ${speed}×`}
        className={`${iconButton} w-12! text-xs`}
        {...tip('Playback speed')}
        onClick={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]!)}
      >
        {speed}×
      </button>
      {view !== 'page' && (
        <button
          type="button"
          aria-label="Inspect an element"
          aria-pressed={isPicking || focus !== null}
          disabled={!canPlay}
          className={`${iconButton} aria-pressed:bg-ink aria-pressed:text-sheet`}
          {...tip(focus ? 'Show the rest again' : 'Pick an element to see only that', 'I')}
          onClick={inspect}
        >
          <SquareMousePointer aria-hidden className="size-4" />
        </button>
      )}
    </div>
  )
}
