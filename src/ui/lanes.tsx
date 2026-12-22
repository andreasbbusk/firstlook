import { memo, useEffect, useRef } from 'react'
import { isWanted } from './filter.ts'
import { KINDS } from './kinds.ts'
import { PART_MARKS } from './lcp.ts'
import type { Recording } from './recording.ts'
import { type Row, toMoment } from './rows.ts'
import { usePick } from './store.ts'
import { toGroups } from './tracks.ts'
import { formatTime } from './words.ts'

/** Names, bars and sizes each have a column. The time axis above shares it, so the bars line up. */
export const COLUMNS =
  'grid grid-cols-[17rem_minmax(0,1fr)_8rem] gap-x-4 px-4 max-lg:grid-cols-[12rem_minmax(0,1fr)_6rem] max-sm:grid-cols-[8rem_minmax(0,1fr)] max-sm:gap-x-3'

/** One line for everything that happened, with a rule between the tracks. */
export const Lanes = memo(function Lanes({ recording }: { recording: Recording }) {
  const { rows, span, firstAt, finished, heldBack } = recording
  const { filters, focus, selected, goTo, zoom } = usePick(
    'filters',
    'focus',
    'selected',
    'goTo',
    'zoom',
  )
  const { from, to } = zoom ?? { from: 0, to: span }
  const groups = toGroups(rows, (row) => isWanted(row, filters, focus))
  return (
    <div
      role="group"
      aria-label="Timeline"
      aria-busy={!finished}
      className="h-full overflow-y-auto overscroll-contain [scrollbar-width:none]"
    >
      {finished && !groups.length && (
        <p className="px-4 py-3 text-quiet">
          {focus ? `Nothing recorded for ${focus.name}.` : 'Nothing here.'}
        </p>
      )}
      {groups.map(({ name, indexes }) => (
        <ol key={name} aria-label={name} className="border-line py-2 not-first:border-t">
          {indexes.map((index) => (
            <Lane
              key={index}
              row={rows[index]!}
              span={span}
              from={from}
              to={to}
              isHeld={heldBack !== undefined && rows[index]!.url === heldBack}
              isSelected={index === selected}
              isDisabled={!finished}
              onSelect={() =>
                index === selected ? goTo(null) : goTo(toMoment(rows[index]!, firstAt), index)
              }
            />
          ))}
        </ol>
      ))}
    </div>
  )
})

type LaneProps = {
  row: Row
  span: number
  /** What part of the load the timeline shows. */
  from: number
  to: number
  isHeld: boolean
  isSelected: boolean
  isDisabled: boolean
  onSelect: () => void
}

function Lane({ row, span, from, to, isHeld, isSelected, isDisabled, onSelect }: LaneProps) {
  const { kind, term, label, outcome, start, end, moves, parts } = row
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!isSelected) return
    button.current?.scrollIntoView({ block: 'nearest' })
    // The arrow keys open the next row, so the focus has to come along.
    if (button.current?.closest('[role="group"]')?.contains(document.activeElement)) {
      button.current.focus({ preventScroll: true })
    }
  }, [isSelected])
  const place = (left: number, right: number) => ({
    left: `${((left - from) / (to - from)) * 100}%`,
    width: `${((right - left) / (to - from)) * 100}%`,
  })
  const isEndless = kind === 'motion' && end === start
  const isBar = end > start || isEndless
  return (
    <li>
      <button
        ref={button}
        type="button"
        disabled={isDisabled}
        aria-pressed={isSelected}
        className={`${COLUMNS} h-8 w-full items-center text-left enabled:cursor-pointer focus-visible:-outline-offset-2 ${isSelected ? 'bg-signal/25' : 'enabled:hover:bg-ink/4'}`}
        onClick={onSelect}
      >
        <span className="flex min-w-0 items-baseline gap-2">
          <span
            className={`w-17 shrink-0 text-xs font-semibold max-sm:sr-only ${KINDS[kind].text}`}
          >
            {term}
          </span>{' '}
          <span className="truncate">{label}</span>
        </span>
        <span aria-hidden className="relative h-2 overflow-clip [overflow-clip-margin:0.25rem]">
          {moves && moves.delay > 0 && (
            <span
              className="absolute top-0.5 h-1 bg-motion/25"
              style={place(Math.max(0, start - moves.delay), start)}
            />
          )}
          {parts?.map((part) => (
            <span
              key={part.name}
              className={`absolute h-2 forced-color-adjust-none ${PART_MARKS[part.name]}`}
              style={place(part.from, part.to)}
            />
          ))}
          <span
            className={`absolute forced-color-adjust-none ${KINDS[kind].mark} ${isBar ? 'h-2!' : '-translate-x-1/2'} ${isEndless ? 'rounded-r-none opacity-25' : ''}`}
            style={isBar ? place(start, isEndless ? span : end) : { left: place(start, end).left }}
          />
        </span>{' '}
        <span className="flex items-baseline justify-end gap-1.5 whitespace-nowrap text-quiet max-sm:sr-only">
          <Difference row={row} isHeld={isHeld} />
          {outcome}
        </span>
      </button>
    </li>
  )
}

/** What delaying a request did to this row. */
function Difference({ row, isHeld }: { row: Row; isHeld: boolean }) {
  const text = isHeld
    ? 'delayed'
    : row.effect === 'late'
      ? `+${formatTime(row.start - (row.normalStart ?? 0))}`
      : row.effect === 'new' && 'only now'
  if (!text) return null
  return (
    <span
      className={`rounded-full px-1.5 text-xs leading-5 font-medium text-ink ${row.effect === 'late' && !isHeld ? 'bg-signal' : 'bg-ink/8'}`}
    >
      {text}
    </span>
  )
}
