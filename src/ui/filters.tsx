import { type Filter, toggleFilter } from './filter.ts'
import { tip } from './hotkeys.ts'
import { usePick } from './store.ts'
import { TRACKS } from './tracks.ts'

const pill =
  'relative flex h-7 cursor-pointer select-none isolate after:absolute after:-z-1 after:inset-x-0 after:-inset-y-1 items-center gap-1.5 rounded-full px-3 font-medium whitespace-nowrap max-sm:px-2.5 transition-colors duration-150 text-ink/65 hover:text-ink aria-pressed:bg-sheet aria-pressed:text-ink aria-pressed:shadow-[0_1px_2px_rgb(23_21_15/0.08)] forced-colors:aria-pressed:border-2'

/** One track, a few of them, or everything. The colours are those of the timeline below. */
export function Filters() {
  const { filters, look } = usePick('filters', 'look')
  const pick = (filter: Filter, isAdding: boolean) =>
    look({ filters: toggleFilter(filters, filter, isAdding) })
  return (
    <div
      role="group"
      aria-label="Show"
      className="flex shrink-0 rounded-full bg-ink/7 p-1 max-sm:order-last mx-2 max-sm:mx-0"
    >
      <button
        type="button"
        aria-pressed={!filters.length}
        className={pill}
        {...tip('Everything that happened')}
        onClick={() => look({ filters: [] })}
      >
        All
      </button>
      {TRACKS.map(({ value, name, text, key, mark }) => (
        <button
          key={value}
          type="button"
          aria-label={name}
          aria-pressed={filters.includes(value)}
          className={pill}
          {...tip(`${text} Shift-click adds it to the others.`, key)}
          onClick={({ shiftKey, metaKey, ctrlKey }) => pick(value, shiftKey || metaKey || ctrlKey)}
        >
          <span aria-hidden className={`forced-color-adjust-none ${mark}`} />
          <span className="max-lg:hidden">{name}</span>
        </button>
      ))}
    </div>
  )
}
