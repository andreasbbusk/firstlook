import type { CSSProperties } from 'react'
import { Filmstrip } from './filmstrip.tsx'
import { KINDS } from './kinds.ts'
import type { Recording } from './recording.ts'
import { type Row, toLabelSide } from './rows.ts'
import { useFirstlook } from './store.ts'
import { usePlayback } from './use-playback.ts'
import { formatTime } from './words.ts'

const LEGEND = [KINDS.request, KINDS.shown, KINDS.first, KINDS.shift]
const SPEEDS = [
  { value: 1, label: 'Real speed' },
  { value: 0.25, label: '¼ speed' },
  { value: 0.1, label: '⅒ speed' },
]

type TimelineProps = {
  recording: Recording
  /** The moment on screen, also while the user only points at a row. */
  time: number | null
  onPeek: (index: number | null) => void
}

/** Every row sits at its moment, so order reads downwards and time reads across. */
export function Timeline({ recording, time, onPeek }: TimelineProps) {
  const { rows, span, step, finished, heldBack, stills, firstAt } = recording
  const { normal, selected, time: chosen, goTo } = useFirstlook()
  const end = Math.max(0, ...rows.map((row) => row.end))
  const { isPlaying, speed, setSpeed, canPlay, toggle, pause } = usePlayback(end)
  const lines = Array.from({ length: Math.round(span / step) }, (_, index) => index * step)
  const normalFirst = normal.events.find(({ kind }) => kind === 'first')?.at ?? 0

  return (
    <section aria-label="What happened" className="flex min-h-0 flex-col bg-panel px-5 pt-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pb-3">
        <button
          type="button"
          disabled={!canPlay}
          className="w-20 rounded-md bg-ink py-1.5 font-medium text-panel hover:bg-ink/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-request disabled:opacity-40"
          onClick={toggle}
        >
          {isPlaying ? 'Pause' : 'Play'}
        </button>
        <select
          aria-label="Playback speed"
          value={speed}
          className="rounded-md bg-transparent py-1.5 focus-visible:outline-2 focus-visible:outline-request"
          onChange={(event) => setSpeed(Number(event.target.value))}
        >
          {SPEEDS.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <p className="w-16 font-medium tabular-nums">{time === null ? 'Live' : formatTime(time)}</p>
        {chosen !== null && (
          <button
            type="button"
            className="rounded-sm underline underline-offset-4 hover:text-quiet focus-visible:outline-2 focus-visible:outline-request"
            onClick={() => {
              pause()
              goTo(null)
            }}
          >
            Back to the live page
          </button>
        )}
        <ul className="ml-auto flex flex-wrap gap-x-4 text-quiet">
          {LEGEND.map(({ name, mark }) => (
            <li key={name} className="flex items-center gap-2">
              <span aria-hidden className={`${mark} ${name === 'Request' ? 'w-4' : ''}`} />
              {name}
            </li>
          ))}
          {heldBack && (
            <li className="flex items-center gap-2">
              <span aria-hidden className="size-2 rounded-full border border-ink" />
              When it normally happens
            </li>
          )}
        </ul>
      </div>

      <div className="relative flex min-h-0 flex-1 flex-col">
        <div className="relative grid shrink-0 gap-px">
          {heldBack && (
            <Filmstrip label="Normal" stills={normal.stills} firstAt={normalFirst} span={span} />
          )}
          <Filmstrip
            label={heldBack && 'Held back'}
            stills={stills}
            firstAt={firstAt}
            span={span}
          />
          <input
            type="range"
            aria-label="Moment"
            aria-valuetext={time === null ? 'Live page' : formatTime(time)}
            title="Drag to move through the load"
            disabled={!finished}
            min={0}
            max={span}
            step={1}
            value={time ?? end}
            className="scrubber absolute inset-0 size-full cursor-ew-resize focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-request disabled:cursor-default"
            onChange={(event) => {
              pause()
              goTo(Number(event.target.value))
            }}
          />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto pb-4 [scrollbar-width:none]">
          <div className="relative min-h-full">
            <div aria-hidden className="absolute inset-0">
              {lines.map((line) => (
                <div
                  key={line}
                  className="absolute inset-y-0 border-l border-line pt-1 pl-1.5 text-xs text-quiet tabular-nums"
                  style={{ left: `${(line / span) * 100}%` }}
                >
                  {formatTime(line)}
                </div>
              ))}
            </div>
            <ol className="relative pt-6" onMouseLeave={() => onPeek(null)}>
              {rows.map((row, index) => (
                <TimelineRow
                  key={index}
                  row={row}
                  span={span}
                  isHeld={row.url !== undefined && row.url === heldBack}
                  isSelected={index === selected}
                  isAhead={chosen !== null && selected === null && row.start > chosen}
                  isDisabled={!finished}
                  onPeek={(isOver) => onPeek(isOver && !isPlaying ? index : null)}
                  onSelect={() => {
                    pause()
                    goTo(
                      index === selected ? null : toMoment(row, firstAt),
                      index === selected ? null : index,
                    )
                  }}
                />
              ))}
            </ol>
          </div>
        </div>

        {time !== null && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-ink"
            style={{ left: `${Math.min(100, (time / span) * 100)}%` }}
          />
        )}
      </div>
    </section>
  )
}

/** When to look at a row: something can be in the page before the browser draws it. */
export const toMoment = ({ start }: Row, firstAt: number) => Math.max(start, firstAt)

type TimelineRowProps = {
  row: Row
  span: number
  isHeld: boolean
  isSelected: boolean
  /** It has not happened yet at the moment on screen. */
  isAhead: boolean
  isDisabled: boolean
  onPeek: (isOver: boolean) => void
  onSelect: () => void
}

function TimelineRow({
  row,
  span,
  isHeld,
  isSelected,
  isAhead,
  isDisabled,
  onPeek,
  onSelect,
}: TimelineRowProps) {
  const { name, text, mark } = KINDS[row.kind]
  const percent = (time: number) => (time / span) * 100
  const start = percent(row.start)
  const end = percent(row.end)
  const ghost = row.effect === 'late' ? percent(row.normalStart ?? row.start) : undefined
  const labelStart = Math.min(start, ghost ?? start)
  const position: CSSProperties = {
    after: { left: `calc(${end}% + 0.75rem)`, maxWidth: `calc(${100 - end}% - 0.75rem)` },
    before: {
      right: `calc(${100 - labelStart}% + 0.5rem)`,
      maxWidth: `calc(${labelStart}% - 0.5rem)`,
    },
    over: { left: `calc(${labelStart}% + 1rem)`, maxWidth: `calc(${100 - labelStart}% - 1rem)` },
  }[toLabelSide(row, span)]
  const isQuiet = row.effect === 'same' && !isHeld

  return (
    <li>
      <button
        type="button"
        disabled={isDisabled}
        aria-pressed={isSelected}
        className={`group relative flex h-7 w-full items-center rounded-sm enabled:cursor-pointer enabled:hover:bg-ink/6 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-request ${isSelected ? 'bg-ink/10' : ''} ${isAhead ? 'opacity-25 hover:opacity-100 focus-visible:opacity-100' : ''}`}
        onMouseEnter={() => onPeek(true)}
        onFocus={() => onPeek(true)}
        onBlur={() => onPeek(false)}
        onClick={onSelect}
      >
        {ghost !== undefined && (
          <>
            <span
              aria-hidden
              className={`absolute border-t border-dashed border-current ${text}`}
              style={{ left: `${ghost}%`, width: `${start - ghost}%` }}
            />
            <span
              aria-hidden
              className={`absolute size-2 rounded-full border border-current bg-panel ${text}`}
              style={{ left: `${ghost}%` }}
            />
          </>
        )}
        <span
          aria-hidden
          className={`absolute ${mark}`}
          style={{
            left: `${start}%`,
            width: row.kind === 'request' ? `${end - start}%` : undefined,
          }}
        />
        <span
          className={`absolute truncate rounded-sm bg-panel px-1.5 ${isQuiet ? 'text-quiet' : text}`}
          style={position}
        >
          <span className="sr-only">
            {formatTime(row.start)}, {name}:{' '}
          </span>
          {row.label}
          {row.effect === 'late' && `, ${formatTime(row.start - (row.normalStart ?? 0))} later`}
          {row.effect === 'new' && ', only this time'}
          {isHeld && ', held back'}
        </span>
      </button>
    </li>
  )
}
