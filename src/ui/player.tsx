import { Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { type ReactNode, useMemo } from 'react'
import { iconButton, quietButton, signalButton } from './buttons.ts'
import { Filmstrip } from './filmstrip.tsx'
import { KINDS } from './kinds.ts'
import type { Recording } from './recording.ts'
import { describeRow, findCurrent, toLines } from './rows.ts'
import { Segments } from './segments.tsx'
import { toPictures } from './stills.ts'
import { useFirstlook } from './store.ts'
import { tip } from './tooltip.tsx'
import { usePlayback } from './use-playback.ts'
import { formatTime } from './words.ts'

const SPEEDS = [
  { value: 1, label: 'Real time', name: 'Real time', hint: tip('As fast as it really was') },
  { value: 0.25, label: 'Slow', name: 'Slow', hint: tip('4 times slower') },
  { value: 0.1, label: 'Very slow', name: 'Very slow', hint: tip('10 times slower') },
]

/** The frames of a load that is still being recorded. */
const NOT_YET = { stills: [], motions: [], firstAt: 0 }

type PlayerProps = {
  recording: Recording
  /** The moment on screen, also while the user only points at a row. */
  time: number | null
}

/** Plays the load like a video, with the page itself as the time axis. */
export function Player({ recording, time }: PlayerProps) {
  const { rows, span, finished, heldBack, isCompared, isEmpty, firstAt } = recording
  const { view, normal, goTo } = useFirstlook()
  const end = Math.max(0, ...rows.map((row) => row.end))
  const pictures = useMemo(() => toPictures(recording), [recording])
  const canPlay = finished && !isEmpty
  const playback = usePlayback(canPlay, end, pictures)
  const normalMoments = useMemo(
    () => ({ ...normal, firstAt: normal.events.find(({ kind }) => kind === 'first')?.at ?? 0 }),
    [normal],
  )
  const current = time === null ? undefined : rows[findCurrent(rows, firstAt, time)]
  const position = Math.min(100, ((time ?? end) / span) * 100)
  /** Only moves what is already drawn, because it happens on every frame of the playback. */
  const moveTo = (x: string) => ({ transform: `translateX(${x})` })
  const isFull = view === 'page'

  return (
    <section
      aria-label="Player"
      hidden={view === 'pictures'}
      className="relative z-20 rounded-t-2xl bg-sheet px-4 pb-2.5"
    >
      <Controls playback={playback} status={isEmpty && !isFull ? undefined : recording.status}>
        {isFull && current && (
          <p className="min-w-0 truncate max-sm:hidden">{describeRow(current)}</p>
        )}
      </Controls>

      <div className="@container relative">
        <div
          className={`overflow-hidden rounded-lg ring-1 ring-line transition-opacity duration-200 ${finished || isEmpty ? '' : 'opacity-45'}`}
        >
          {/* Hidden instead of removed, because drawing ten pages again takes most of a second. */}
          <div className={`grid gap-px bg-line ${isFull ? 'hidden' : ''}`}>
            {heldBack && <Filmstrip label="Normal" moments={normalMoments} span={span} />}
            <Filmstrip
              label={heldBack && 'Held back'}
              moments={heldBack && !isCompared ? NOT_YET : recording}
              span={span}
            />
          </div>
          <Marks recording={recording} />
        </div>
        {time !== null && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 overflow-hidden rounded-lg"
          >
            <div className="size-full bg-sheet/65" style={moveTo(`${position}%`)} />
          </div>
        )}
        {canPlay && (
          <div aria-hidden className="pointer-events-none">
            <div
              className="absolute -inset-y-1 -left-px w-0.5 rounded-full bg-ink"
              style={moveTo(`${position}cqw`)}
            />
            <p
              className="absolute -top-6 left-0 w-15 rounded-full bg-ink py-0.5 text-center text-xs font-semibold text-sheet"
              style={moveTo(`clamp(0px, ${position}cqw - 1.875rem, 100cqw - 3.75rem)`)}
            >
              {time === null ? 'Live' : formatTime(time)}
            </p>
          </div>
        )}
        <input
          type="range"
          aria-label="Moment"
          aria-valuetext={time === null ? 'Live page' : formatTime(time)}
          disabled={!canPlay}
          min={0}
          max={span}
          step={1}
          value={time ?? end}
          className="scrubber absolute inset-0 size-full cursor-ew-resize touch-none rounded-lg disabled:cursor-default"
          onChange={(event) => {
            playback.pause()
            goTo(Number(event.target.value))
          }}
        />
      </div>
      <Ticks span={isEmpty ? 0 : span} step={recording.step} />
    </section>
  )
}

/** What people could see on the first line, and the requests below it. */
function Marks({ recording: { rows, span } }: { recording: Recording }) {
  const lines = toLines(rows)
  // Always as high as three lines of requests, or the page above would change size with each load.
  return (
    <div aria-hidden className="relative h-10 bg-sheet">
      {rows.map(({ kind, start, end }, index) => {
        const isRequest = kind === 'request'
        return (
          <span
            key={index}
            className={`absolute ${KINDS[kind].mark} ${isRequest ? '' : '-translate-x-1/2'}`}
            style={{
              left: `${(start / span) * 100}%`,
              top: isRequest ? 17 + lines[index]! * 7 : 5,
              height: isRequest ? 5 : undefined,
              width: isRequest ? `${((end - start) / span) * 100}%` : undefined,
            }}
          />
        )
      })}
    </div>
  )
}

function Ticks({ span, step }: { span: number; step: number }) {
  return (
    <div aria-hidden className="relative mt-1.5 h-4 text-xs text-quiet">
      {Array.from({ length: Math.round(span / step) }, (_, index) => (
        <span
          key={index}
          className="absolute max-sm:even:hidden"
          style={{ left: `${((index * step) / span) * 100}%` }}
        >
          {formatTime(index * step)}
        </span>
      ))}
    </div>
  )
}

type ControlsProps = {
  playback: ReturnType<typeof usePlayback>
  status?: string
  children: ReactNode
}

function Controls({ playback, status, children }: ControlsProps) {
  const { isPlaying, speed, setSpeed, canPlay, toggle, step, pause } = playback
  const { time, goTo } = useFirstlook()
  const PlayIcon = isPlaying ? Pause : Play
  return (
    <div className="flex items-center gap-1 pt-2.5 pb-8">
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
        disabled={!canPlay || time === null}
        className={`${iconButton} max-sm:hidden`}
        onClick={() => step(1)}
      >
        <SkipForward aria-hidden className="size-3.5 fill-current" />
      </button>
      {time !== null && (
        <button
          type="button"
          className={`${quietButton} appear mx-2 whitespace-nowrap max-sm:hidden`}
          {...tip('Use the page again', { label: 'Esc', shortcut: 'Escape' })}
          onClick={() => {
            pause()
            goTo(null)
          }}
        >
          Back to live
        </button>
      )}
      {status && (
        <p role="status" className="appear mx-2 flex min-w-0 items-center gap-2">
          <span aria-hidden className="recording size-2 shrink-0 rounded-full bg-shift" />
          <span className="truncate">{status}</span>
        </p>
      )}
      {children}
      <div className="ml-auto pl-2">
        <Segments label="Playback speed" value={speed} options={SPEEDS} onChange={setSpeed} />
      </div>
    </div>
  )
}
