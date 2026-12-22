import { Fragment, memo, useMemo } from 'react'
import { Controls } from './controls.tsx'
import { Filters } from './filters.tsx'
import { isWanted } from './filter.ts'
import { Lanes } from './lanes.tsx'
import { Filmstrip } from './filmstrip.tsx'
import { KINDS } from './kinds.ts'
import type { Recording } from './recording.ts'
import { describeRow, findCurrent, toLines } from './rows.ts'
import { toPictures } from './stills.ts'
import { usePick } from './store.ts'
import { usePlayback } from './use-playback.ts'
import { formatTime } from './words.ts'

/** The frames of a load that is still being recorded. */
const NOT_YET = { stills: [], motions: [], firstAt: 0 }

type PlayerProps = {
  recording: Recording
  /** The moment on screen, also while the user only points at a row. */
  time: number | null
  /** The moment is that of a row, so the playhead shows the way there. */
  isRow: boolean
}

/** Plays the load like a video, with the page itself as the time axis. */
export function Player({ recording, time, isRow }: PlayerProps) {
  const { rows, span, finished, heldBack, isCompared, isEmpty, firstAt } = recording
  const { view, normal, goTo, isTall } = usePick('view', 'normal', 'goTo', 'isTall')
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
  const glide = isRow ? 'glide' : ''
  const isFull = view === 'page'

  return (
    <section
      aria-label="Player"
      hidden={view === 'pictures'}
      className="relative z-20 rounded-t-2xl bg-sheet px-4 pb-2.5"
    >
      <Controls
        playback={playback}
        status={isEmpty && !isFull ? undefined : recording.status}
        note={isFull && !isTall && current ? describeRow(current) : undefined}
      >
        <Filters rows={rows} isDisabled={!canPlay} />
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
          {/* A strip to drag in, where the page itself is large enough to do without pictures. */}
          {isTall && isFull && <div className="h-6 border-b border-line bg-sheet" />}
          {isTall ? <Lanes recording={recording} /> : <Marks recording={recording} />}
        </div>
        {time !== null && (
          <div
            aria-hidden
            // Not over the names in the large timeline, or half of them would be hard to read.
            className={`pointer-events-none absolute inset-x-0 top-0 overflow-hidden rounded-lg ${isTall ? 'bottom-[36dvh] rounded-b-none' : 'bottom-0'}`}
          >
            <div className={`${glide} size-full bg-sheet/65`} style={moveTo(`${position}%`)} />
          </div>
        )}
        {canPlay && (
          <div aria-hidden className="pointer-events-none">
            <div
              className={`${glide} absolute -inset-y-1 -left-px w-0.5 rounded-full bg-ink forced-colors:bg-[CanvasText]`}
              style={moveTo(`${position}cqw`)}
            />
            <p
              className={`${glide} absolute -top-6 left-0 w-15 rounded-full bg-ink py-0.5 text-center text-xs font-semibold text-sheet tabular-nums forced-colors:border`}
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
          className={`scrubber absolute inset-x-0 top-0 w-full ${isTall ? 'bottom-[36dvh] h-[calc(100%-36dvh)]' : 'h-full'} cursor-ew-resize touch-none rounded-lg disabled:cursor-default`}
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
const Marks = memo(function Marks({ recording: { rows, span } }: { recording: Recording }) {
  const { filter, focus } = usePick('filter', 'focus')
  const lines = toLines(rows)
  // Always as high as three lines of requests and five of motion, or the page above would change size with each load.
  return (
    <div aria-hidden className="relative h-16 bg-sheet">
      {rows.map((row, index) => {
        const { kind, start, end, moves } = row
        // The rest stays in sight, because one thing is often late because of another.
        const faded = isWanted(row, filter, focus) ? '' : 'opacity-15'
        if (kind === 'motion' && start === end) return null
        const isBar = kind === 'request' || kind === 'motion'
        const isMotion = kind === 'motion'
        const top = isMotion ? 39 + lines[index]! * 5 : 17 + lines[index]! * 7
        return (
          <Fragment key={index}>
            {moves && moves.delay > 0 && (
              <span
                className={`absolute h-px bg-motion ${faded}`}
                style={{
                  left: `${(Math.max(0, start - moves.delay) / span) * 100}%`,
                  width: `${(Math.min(start, moves.delay) / span) * 100}%`,
                  top: top + 1,
                }}
              />
            )}
            <span
              className={`absolute forced-color-adjust-none ${KINDS[kind].mark} ${faded} ${isBar ? '' : '-translate-x-1/2'}`}
              style={{
                left: `${(start / span) * 100}%`,
                top: isBar ? top : 5,
                height: isMotion ? 3 : isBar ? 5 : undefined,
                width: isBar ? `${((end - start) / span) * 100}%` : undefined,
              }}
            />
          </Fragment>
        )
      })}
    </div>
  )
})

const Ticks = memo(function Ticks({ span, step }: { span: number; step: number }) {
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
})
