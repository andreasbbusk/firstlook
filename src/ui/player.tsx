import { memo, useMemo } from 'react'
import { Controls } from './controls.tsx'
import { COLUMNS, Lanes } from './lanes.tsx'
import type { Recording } from './recording.ts'
import { toPictures } from './stills.ts'
import { usePick } from './store.ts'
import { usePlayback } from './use-playback.ts'
import { formatTime } from './words.ts'

type PlayerProps = {
  recording: Recording
  /** The moment on screen. */
  time: number | null
}

/** The time axis to drag along, and everything that happened below it. */
export function Player({ recording, time }: PlayerProps) {
  const { rows, span, step, finished, isEmpty } = recording
  const { view, goTo } = usePick('view', 'goTo')
  const end = Math.max(0, ...rows.map((row) => row.end))
  const pictures = useMemo(() => toPictures(recording), [recording])
  const canPlay = finished && !isEmpty
  const playback = usePlayback(recording, canPlay, end, pictures)
  /** Only moves what is already drawn, because it happens on every frame of the playback. */
  const position = { transform: `translateX(${Math.min(100, ((time ?? end) / span) * 100)}cqw)` }

  const isFull = view === 'page'
  // Without names to line up with, the axis takes the whole width.
  const columns = isFull ? 'px-4' : COLUMNS

  return (
    <section
      aria-label="Player"
      hidden={view === 'pictures'}
      className="relative z-20 rounded-t-2xl bg-sheet"
    >
      <Controls playback={playback} status={recording.status} />
      <div className="relative">
        <div className={`${columns} h-8 border-y border-line`}>
          <div className="@container relative col-start-2 h-full">
            <Ticks span={isEmpty ? 0 : span} step={step} />
            <input
              type="range"
              aria-label="Moment"
              aria-valuetext={time === null ? 'Live page' : formatTime(time)}
              disabled={!canPlay}
              min={0}
              max={span}
              step={1}
              value={time ?? end}
              className="scrubber absolute inset-0 z-1 size-full cursor-ew-resize touch-none rounded-md disabled:cursor-default"
              onChange={(event) => {
                playback.pause()
                goTo(Number(event.target.value))
              }}
            />
          </div>
        </div>
        {/* The page needs the room more in full view, and there the axis is enough to move along. */}
        {!isFull && (
          <div
            className={`h-[36dvh] transition-opacity duration-200 ${finished || isEmpty ? '' : 'opacity-45'}`}
          >
            <Lanes recording={recording} />
          </div>
        )}
        {canPlay && (
          <div aria-hidden className={`${columns} pointer-events-none absolute inset-0`}>
            <div className="@container relative col-start-2 h-full">
              <div
                className="absolute inset-y-0 -left-px w-0.5 bg-ink forced-colors:bg-[CanvasText]"
                style={position}
              >
                <span className="absolute top-1 left-1/2 flex h-6 min-w-3 -translate-x-1/2 items-center rounded-md bg-ink px-1.5 text-xs font-medium whitespace-nowrap text-sheet">
                  {time !== null && formatTime(time)}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}

const Ticks = memo(function Ticks({ span, step }: { span: number; step: number }) {
  return (
    <div aria-hidden className="absolute inset-0 text-xs leading-8 text-quiet">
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
