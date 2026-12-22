import {
  ChevronRight,
  ChevronsDown,
  ChevronsUp,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  SquareMousePointer,
} from 'lucide-react'
import { useRef } from 'react'
import { barButton, iconButton, playButton } from './buttons.ts'
import { type Filter, toggleFilter } from './filter.ts'
import { Filters } from './filters.tsx'
import { tip, useKeys } from './hotkeys.ts'
import type { Row } from './rows.ts'
import { usePick, useFirstlook } from './store.ts'
import { TRACKS } from './tracks.ts'
import type { usePlayback } from './use-playback.ts'

const SPEEDS = [1, 0.25, 0.1]

type ControlsProps = {
  playback: ReturnType<typeof usePlayback>
  rows: Row[]
  status?: string
  /** The finding, or what the moment on screen shows. */
  line: string
}

/** One quiet line under the page: play, the finding, and three tools. The rest waits for the large timeline. */
export function Controls({ playback, rows, status, line }: ControlsProps) {
  const { isPlaying, speed, setSpeed, canPlay, toggle, step, pause } = playback
  const isLive = useFirstlook(({ time }) => time === null)
  const { goTo, look, show, toggleTall, view, filters, focus, isPicking, isTall, isOpen } = usePick(
    'goTo',
    'look',
    'show',
    'toggleTall',
    'view',
    'filters',
    'focus',
    'isPicking',
    'isTall',
    'isOpen',
  )
  const play = useRef<HTMLButtonElement>(null)
  const PlayIcon = isPlaying ? Pause : Play
  const TallIcon = isTall ? ChevronsDown : ChevronsUp
  const isShown = isOpen && view === 'overview'

  const pick = (filter: Filter) => {
    const next = toggleFilter(filters, filter, false)
    look({ filters: next, isOpen: isOpen || !isTall })
  }
  const inspect = () => (focus ? look({ focus: null }) : look({ isPicking: !isPicking }))
  const toggleFindings = () => {
    // Outside the overview there is no room for them.
    show('overview')
    look({ isOpen: !isShown })
  }
  useKeys([
    ...TRACKS.map(({ key, value }) => ({ hotkey: key, callback: () => pick(value) })),
    { hotkey: 'F', callback: toggleFindings },
    { hotkey: 'I', callback: inspect, isOff: !canPlay },
    { hotkey: 'E', callback: toggleTall, isOff: !canPlay },
  ])

  return (
    <div className="flex items-center gap-1 py-3 max-lg:flex-wrap max-lg:gap-y-2">
      {isTall && (
        <button
          type="button"
          aria-label="Previous picture"
          {...tip('Previous picture', 'ArrowLeft')}
          disabled={!canPlay}
          className={`${iconButton} max-sm:hidden`}
          onClick={() => step(-1)}
        >
          <SkipBack aria-hidden className="size-3.5 fill-current" />
        </button>
      )}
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
      {isTall && (
        <button
          type="button"
          aria-label="Next picture"
          {...tip('Next picture', 'ArrowRight')}
          disabled={!canPlay}
          // Still a stop for the keyboard, or stepping to the end would lose the focus.
          aria-disabled={isLive}
          className={`${iconButton} max-sm:hidden`}
          onClick={() => step(1)}
        >
          <SkipForward aria-hidden className="size-3.5 fill-current" />
        </button>
      )}
      {isTall && <Filters rows={rows} />}
      <div className="flex min-w-0 flex-1 basis-0 items-center px-1">
        {status ? (
          <p role="status" className="appear flex min-w-0 items-center gap-2 px-3">
            <span aria-hidden className="recording size-2 shrink-0 rounded-full bg-shift" />
            <span className="truncate">{status}</span>
          </p>
        ) : (
          <button
            type="button"
            aria-label={isShown ? 'Hide findings' : `Show findings. ${line}`}
            aria-expanded={isShown}
            className="group flex h-9 min-w-0 cursor-pointer items-center gap-1 rounded-full pr-2 pl-3 font-medium transition-colors duration-150 hover:bg-ink/5"
            {...tip(isShown ? 'Give the page the room' : 'What was found', 'F')}
            onClick={toggleFindings}
          >
            <span className="line-clamp-2 text-left leading-tight wrap-anywhere sm:line-clamp-1">
              {isShown && isLive ? 'Hide findings' : line}
            </span>
            <ChevronRight
              aria-hidden
              className={`size-4 shrink-0 text-quiet ${isShown ? 'rotate-180' : ''}`}
            />
          </button>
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
      <button
        type="button"
        aria-label="Large timeline"
        aria-pressed={isTall}
        disabled={!canPlay}
        className={iconButton}
        {...tip(isTall ? 'Smaller timeline' : 'Filmstrip, and a line for everything', 'E')}
        onClick={toggleTall}
      >
        <TallIcon aria-hidden className="size-4" />
      </button>
    </div>
  )
}
