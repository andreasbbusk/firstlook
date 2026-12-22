import { memo, useEffect, useMemo, useRef } from 'react'
import { Controls } from './controls.tsx'
import { COLUMNS, Lanes } from './lanes.tsx'
import type { Recording } from './recording.ts'
import { toMoment, toStep } from './rows.ts'
import { toPictures } from './stills.ts'
import { useFirstlook, usePick } from './store.ts'
import { usePlayback } from './use-playback.ts'
import { formatTime } from './words.ts'
import { fit, toRowRange, useZoomWheel } from './zoom.ts'

type PlayerProps = {
  recording: Recording
  /** The moment on screen. */
  time: number | null
}

/** The time axis to drag along, and everything that happened below it. */
export function Player({ recording, time }: PlayerProps) {
  const { rows, span, finished, isEmpty, firstAt } = recording
  const { view, goTo, selected, zoom, zoomTo } = usePick(
    'view',
    'goTo',
    'selected',
    'zoom',
    'zoomTo',
  )
  const end = Math.max(0, ...rows.map((row) => row.end))
  const pictures = useMemo(() => toPictures(recording), [recording])
  const canPlay = finished && !isEmpty
  const playback = usePlayback(recording, canPlay, end, pictures)
  /** Only moves what is already drawn, because it happens on every frame of the playback. */
  const { from, to } = zoom ?? { from: 0, to: span }
  const place = (Math.min(span, time ?? end) - from) / (to - from)
  const position = { transform: `translateX(${place * 100}cqw)` }
  const area = useRef<HTMLDivElement>(null)
  const axis = useRef<HTMLDivElement>(null)
  useZoomWheel(area, axis, span, !canPlay)

  const row = rows[selected ?? -1]
  const seen = row && toMoment(row, firstAt)
  useEffect(() => {
    // The row someone goes to may lie outside what is in view.
    const { zoom: range } = useFirstlook.getState()
    if (seen === undefined || !range || (seen >= range.from && seen <= range.to)) return
    const length = range.to - range.from
    zoomTo(fit(seen - length / 2, length, span))
  }, [seen, span, zoomTo])
  const onZoom =
    canPlay && (zoom || row) ? () => zoomTo(zoom ? null : toRowRange(row!, span)) : undefined

  const isFull = view === 'page'
  // Without names to line up with, the axis takes the whole width.
  const columns = isFull ? 'px-4' : COLUMNS

  return (
    <section
      aria-label="Player"
      hidden={view === 'pictures'}
      className="relative z-20 rounded-t-2xl bg-sheet"
    >
      <Controls playback={playback} status={recording.status} onZoom={onZoom} />
      <div ref={area} className="relative">
        <div className={`${columns} h-8 border-y border-line`}>
          <div ref={axis} className="@container relative col-start-2 h-full">
            {!isEmpty && <Ticks from={from} to={to} />}
            <input
              type="range"
              aria-label="Moment"
              aria-valuetext={time === null ? 'Live page' : formatTime(time)}
              disabled={!canPlay}
              min={from}
              max={to}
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
        {canPlay && place >= 0 && place <= 1 && (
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

const Ticks = memo(function Ticks({ from, to }: { from: number; to: number }) {
  const step = toStep(to - from)
  const first = Math.ceil(from / step)
  return (
    <div aria-hidden className="absolute inset-0 text-xs leading-8 text-quiet">
      {Array.from({ length: Math.ceil(to / step) - first }, (_, index) => (
        <span
          key={index}
          className="absolute max-sm:even:hidden"
          style={{ left: `${(((first + index) * step - from) / (to - from)) * 100}%` }}
        >
          {formatTime((first + index) * step)}
        </span>
      ))}
    </div>
  )
})
