import { ChevronsDown, ChevronsUp, Crosshair, X } from 'lucide-react'
import { iconButton, quietButton } from './buttons.ts'
import { countRows, type Filter } from './filter.ts'
import { KINDS } from './kinds.ts'
import type { Row } from './rows.ts'
import { Segments } from './segments.tsx'
import { usePick } from './store.ts'
import { tip } from './tooltip.tsx'

const FILTERS: { value: Filter; name: string; text: string; mark?: string }[] = [
  { value: 'all', name: 'All', text: 'Everything that happened' },
  {
    value: 'requests',
    name: 'Requests',
    text: 'What the page asked for',
    mark: `${KINDS.request.mark} w-3`,
  },
  { value: 'enters', name: 'Enters', text: 'When things came in', mark: KINDS.shown.mark },
  {
    value: 'motion',
    name: 'Motion',
    text: 'Transitions and animations',
    mark: `${KINDS.motion.mark} w-3`,
  },
  { value: 'jumps', name: 'Jumps', text: 'What got pushed away', mark: KINDS.shift.mark },
]

function TallButton({ isDisabled }: { isDisabled: boolean }) {
  const { isTall, toggleTall } = usePick('isTall', 'toggleTall')
  const Icon = isTall ? ChevronsDown : ChevronsUp
  return (
    <button
      type="button"
      aria-label="Large timeline"
      aria-pressed={isTall}
      disabled={isDisabled}
      className={`${iconButton} ml-1`}
      {...tip(isTall ? 'Smaller timeline' : 'A line for everything', { label: 'E', shortcut: 'e' })}
      onClick={toggleTall}
    >
      <Icon aria-hidden className="size-4" />
    </button>
  )
}

/** The key to the colours, and the way to look at one of them at a time. */
export function Filters({ rows, isDisabled }: { rows: Row[]; isDisabled: boolean }) {
  const { filter, focus, isPicking, look } = usePick('filter', 'focus', 'isPicking', 'look')
  const counts = countRows(rows, focus)
  return (
    <div className="flex min-w-0 items-center gap-1 max-lg:order-last max-lg:w-full lg:ml-3">
      <Segments
        label="Show"
        value={filter}
        onChange={(next) => look({ filter: next })}
        options={FILTERS.map(({ value, name, text, mark }) => ({
          value,
          name,
          hint: tip(text),
          label: (
            <>
              {mark && <span aria-hidden className={`forced-color-adjust-none ${mark}`} />}
              <span className={mark ? 'max-[88rem]:sr-only' : ''}>{name}</span>
              <span className="text-xs text-quiet tabular-nums">{counts[value]}</span>
            </>
          ),
        }))}
      />
      <TallButton isDisabled={isDisabled} />
      {focus ? (
        <button
          type="button"
          className={`${quietButton} min-w-0`}
          {...tip('Show the rest again', { label: 'Esc', shortcut: 'Escape' })}
          onClick={() => look({ focus: null })}
        >
          <span className="max-w-40 truncate">{focus.name}</span>
          <X aria-hidden className="size-3.5 shrink-0" />
        </button>
      ) : (
        <button
          type="button"
          aria-label="Pick an element"
          aria-pressed={isPicking}
          disabled={isDisabled}
          className={`${iconButton} aria-pressed:bg-ink aria-pressed:text-sheet`}
          {...tip('Pick something on the page to see only that', { label: 'P', shortcut: 'p' })}
          onClick={() => look({ isPicking: !isPicking })}
        >
          <Crosshair aria-hidden className="size-4" />
        </button>
      )}
    </div>
  )
}
