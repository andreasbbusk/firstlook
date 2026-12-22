import { ChevronsDown, ChevronsUp, SquareMousePointer, X } from 'lucide-react'
import { iconButton, quietButton } from './buttons.ts'
import { countRows, type Filter, toggleFilter } from './filter.ts'
import { tip, useKeys } from './hotkeys.ts'
import { KINDS } from './kinds.ts'
import type { Row } from './rows.ts'
import { usePick } from './store.ts'

const TRACKS = [
  {
    value: 'network',
    name: 'Network',
    text: 'Fetch and XHR: what waits for what?',
    key: 'N',
    mark: `${KINDS.request.mark} w-3`,
  },
  {
    value: 'paint',
    name: 'Paint',
    text: 'FCP, LCP and what enters: when, and from HTML or JavaScript?',
    key: 'P',
    mark: KINDS.shown.mark,
  },
  {
    value: 'animation',
    name: 'Animation',
    text: 'Transitions, keyframes, WAAPI and rAF: are the timings the same?',
    key: 'A',
    mark: `${KINDS.motion.mark} w-3`,
  },
  {
    value: 'shift',
    name: 'Layout shift',
    text: 'What moved, how far, and what pushed it?',
    key: 'L',
    mark: KINDS.shift.mark,
  },
] as const satisfies { value: Filter; name: string; text: string; key: string; mark: string }[]

const pill =
  'relative flex h-7 cursor-pointer select-none isolate after:absolute after:-z-1 after:inset-x-0 after:-inset-y-1 items-center gap-1.5 rounded-full px-3 font-medium whitespace-nowrap max-sm:px-2.5 transition-colors duration-150 text-ink/65 hover:text-ink aria-pressed:bg-sheet aria-pressed:text-ink aria-pressed:shadow-[0_1px_2px_rgb(23_21_15/0.08)] forced-colors:aria-pressed:border-2'

/** The key to the colours, and the way to look at one track, or a few of them, at a time. */
export function Filters({ rows, isDisabled }: { rows: Row[]; isDisabled: boolean }) {
  const { filters, focus, isPicking, isTall, look, toggleTall } = usePick(
    'filters',
    'focus',
    'isPicking',
    'isTall',
    'look',
    'toggleTall',
  )
  const counts = countRows(rows, focus)
  const pick = (filter: Filter, isAdding = false) =>
    look({ filters: toggleFilter(filters, filter, isAdding) })
  const inspect = () => look({ isPicking: !isPicking })
  useKeys([
    ...TRACKS.map(({ key, value }) => ({ hotkey: key, callback: () => pick(value) })),
    { hotkey: 'I', callback: inspect, isOff: isDisabled },
    { hotkey: 'E', callback: toggleTall, isOff: isDisabled },
  ])
  const Icon = isTall ? ChevronsDown : ChevronsUp
  return (
    <div className="flex min-w-0 items-center gap-1 max-lg:order-last max-lg:w-full lg:ml-3">
      <div role="group" aria-label="Show" className="flex shrink-0 rounded-full bg-ink/7 p-1">
        <button
          type="button"
          aria-pressed={!filters.length}
          className={pill}
          {...tip('Everything, in the order it happened')}
          onClick={() => look({ filters: [] })}
        >
          All
        </button>
        {TRACKS.map(({ value, name, text, key, mark }) => (
          <button
            key={value}
            type="button"
            aria-label={`${name}, ${counts[value]}`}
            aria-pressed={filters.includes(value)}
            className={pill}
            {...tip(`${text} Shift-click adds it to the others.`, key)}
            onClick={({ shiftKey, metaKey, ctrlKey }) =>
              pick(value, shiftKey || metaKey || ctrlKey)
            }
          >
            <span aria-hidden className={`forced-color-adjust-none ${mark}`} />
            <span className="max-xl:hidden">{name}</span>
            <span className="text-xs text-quiet tabular-nums">{counts[value]}</span>
          </button>
        ))}
      </div>
      <button
        type="button"
        aria-label="Large timeline"
        aria-pressed={isTall}
        disabled={isDisabled}
        className={`${iconButton} ml-1`}
        {...tip(isTall ? 'Smaller timeline' : 'A line for everything', 'E')}
        onClick={toggleTall}
      >
        <Icon aria-hidden className="size-4" />
      </button>
      {focus ? (
        <button
          type="button"
          className={`${quietButton} min-w-0`}
          {...tip('Show the rest again', 'Escape')}
          onClick={() => look({ focus: null })}
        >
          <span className="max-w-40 truncate">{focus.name}</span>
          <X aria-hidden className="size-3.5 shrink-0" />
        </button>
      ) : (
        <button
          type="button"
          aria-label="Inspect an element"
          aria-pressed={isPicking}
          disabled={isDisabled}
          className={`${iconButton} aria-pressed:bg-ink aria-pressed:text-sheet`}
          {...tip('Pick an element to see only what happened to it', 'I')}
          onClick={inspect}
        >
          <SquareMousePointer aria-hidden className="size-4" />
        </button>
      )}
    </div>
  )
}
