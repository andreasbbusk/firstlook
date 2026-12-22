import { Pause, Play, SkipBack, SkipForward, X } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { iconButton, signalButton, quietButton } from './buttons.ts'
import { Filmstrip } from './filmstrip.tsx'
import { KINDS } from './kinds.ts'
import type { Recording } from './recording.ts'
import { describeRow, type Row, toLabelSide, toMoment } from './rows.ts'
import { Segments } from './segments.tsx'
import { toPictures } from './stills.ts'
import { useFirstlook } from './store.ts'
import { usePlayback } from './use-playback.ts'
import { formatTime } from './words.ts'

const SPEEDS = [
  { value: 1, label: 'Real time', name: 'Real time' },
  { value: 0.25, label: 'Slow', name: 'Slow' },
  { value: 0.1, label: 'Very slow', name: 'Very slow' },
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
  const { view, normal, selected, time: chosen, goTo } = useFirstlook()
  const end = Math.max(0, ...rows.map((row) => row.end))
  const playback = usePlayback(end, toPictures(recording))
  const { isPlaying, pause } = playback
  const lines = Array.from({ length: Math.round(span / step) }, (_, index) => index * step)
  const normalFirst = normal.events.find(({ kind }) => kind === 'first')?.at ?? 0
  const isFull = view === 'page'
  // Rows can lie behind one another in time, so this is not always the last one.
  const latest = rows
    .filter(({ kind }) => kind !== 'request')
    .filter((row) => time !== null && toMoment(row, firstAt) <= time)
    .toSorted((a, b) => a.start - b.start)
    .at(-1)

  const scrubber = (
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
      className="scrubber absolute inset-0 size-full cursor-ew-resize rounded-md disabled:cursor-default"
      onChange={(event) => {
        pause()
        goTo(Number(event.target.value))
      }}
    />
  )
  const playhead = finished && (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 ${time === null ? '' : 'bg-ink'}`}
      style={{ left: `${Math.min(100, ((time ?? end) / span) * 100)}%` }}
    >
      <span className="absolute -top-1.5 left-1/2 size-2.5 -translate-x-1/2 rounded-full bg-ink" />
    </div>
  )

  return (
    <section
      aria-label="What happened"
      hidden={view === 'pictures'}
      className={`flex flex-col bg-sheet px-4 ${isFull ? '' : 'h-[42dvh] rounded-t-2xl'}`}
    >
      <Controls playback={playback} time={time}>
        {isFull && latest && (
          <p className="min-w-0 truncate max-sm:hidden">{describeRow(latest)}</p>
        )}
      </Controls>

      {isFull ? (
        <div className="relative mb-3 h-6 shrink-0 rounded-md bg-ink/5">
          {rows.map((row, index) => (
            <span
              key={index}
              aria-hidden
              className={`absolute top-1/2 -translate-y-1/2 ${KINDS[row.kind].mark}`}
              style={{
                left: `${(row.start / span) * 100}%`,
                width:
                  row.kind === 'request' ? `${((row.end - row.start) / span) * 100}%` : undefined,
              }}
            />
          ))}
          {scrubber}
          {playhead}
        </div>
      ) : (
        <div className="relative flex min-h-0 flex-1 flex-col">
          <div className="relative grid shrink-0 gap-1">
            {heldBack && (
              <Filmstrip label="Normal" stills={normal.stills} firstAt={normalFirst} span={span} />
            )}
            <Filmstrip
              label={heldBack && 'Held back'}
              stills={stills}
              firstAt={firstAt}
              span={span}
            />
            {scrubber}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto pb-4 [scrollbar-width:none]">
            <div className="relative min-h-full">
              <div aria-hidden className="absolute inset-0">
                {lines.map((line) => (
                  <div
                    key={line}
                    className="absolute inset-y-0 border-l border-line pt-1.5 pl-1.5 text-xs text-quiet first:border-transparent first:pl-0"
                    style={{ left: `${(line / span) * 100}%` }}
                  >
                    {formatTime(line)}
                  </div>
                ))}
              </div>
              <ol className="relative pt-7" onMouseLeave={() => onPeek(null)}>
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
          {playhead}
        </div>
      )}
    </section>
  )
}

type ControlsProps = {
  playback: ReturnType<typeof usePlayback>
  time: number | null
  children: ReactNode
}

function Controls({ playback, time, children }: ControlsProps) {
  const { isPlaying, speed, setSpeed, canPlay, toggle, step, pause } = playback
  const { time: chosen, goTo } = useFirstlook()
  const PlayIcon = isPlaying ? Pause : Play
  return (
    <div className="flex items-center gap-1 py-2.5">
      <button
        type="button"
        aria-label="Previous picture"
        title="Previous picture (left arrow)"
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
        title={`${isPlaying ? 'Pause' : 'Play'} (space)`}
        onClick={toggle}
      >
        <PlayIcon aria-hidden className="size-3.5 fill-current" />
        {isPlaying ? 'Pause' : 'Play'}
      </button>
      <button
        type="button"
        aria-label="Next picture"
        title="Next picture (right arrow)"
        disabled={!canPlay || chosen === null}
        className={`${iconButton} max-sm:hidden`}
        onClick={() => step(1)}
      >
        <SkipForward aria-hidden className="size-3.5 fill-current" />
      </button>
      <p className="ml-2 w-16 shrink-0 text-base font-bold tracking-tight">
        {time === null ? 'Live' : formatTime(time)}
      </p>
      {children}
      <div className="ml-auto flex items-center gap-2 pl-2">
        {chosen !== null && (
          <button
            type="button"
            className={`${quietButton} whitespace-nowrap max-sm:px-3`}
            title="Back to the live page (Escape)"
            onClick={() => {
              pause()
              goTo(null)
            }}
          >
            <X aria-hidden className="size-4 sm:hidden" />
            <span className="max-sm:sr-only">Back to live</span>
          </button>
        )}
        <Segments label="Playback speed" value={speed} options={SPEEDS} onChange={setSpeed} />
      </div>
    </div>
  )
}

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
  const { text, mark } = KINDS[row.kind]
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
        className={`group relative flex h-7 w-full items-center rounded-lg enabled:cursor-pointer focus-visible:-outline-offset-2 ${isSelected ? 'bg-signal/45' : 'enabled:hover:bg-ink/5'} ${isAhead ? 'opacity-25 hover:opacity-100 focus-visible:opacity-100' : ''}`}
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
              className={`absolute size-2 rounded-full border border-current bg-sheet ${text}`}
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
          className={`absolute truncate rounded-sm px-1.5 ${isSelected ? '' : 'bg-sheet group-hover:bg-transparent'} ${isQuiet ? 'text-quiet' : text}`}
          style={position}
        >
          <span className="sr-only">{formatTime(row.start)}: </span>
          {describeRow(row)}
          {row.effect === 'late' && `, ${formatTime(row.start - (row.normalStart ?? 0))} later`}
          {row.effect === 'new' && ', only this time'}
          {isHeld && ', held back'}
        </span>
      </button>
    </li>
  )
}
