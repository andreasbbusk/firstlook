import { ChevronRight } from 'lucide-react'
import { focusAnswer } from './answer-focus.ts'
import { countRows, type Filter } from './filter.ts'
import { tip } from './hotkeys.ts'
import type { Row } from './rows.ts'
import { usePick } from './store.ts'
import { ALL, TRACKS } from './tracks.ts'

/** The contents of the findings. Each track opens in its place. */
export function Tracks({ rows, isDisabled }: { rows: Row[]; isDisabled: boolean }) {
  const { look } = usePick('look')
  const counts = countRows(rows, null)
  const open = (filters: Filter[]) => {
    focusAnswer()
    look({ filters })
  }
  const line =
    'flex h-11 w-full items-center gap-3 rounded-lg px-2 text-left transition-colors duration-150 enabled:cursor-pointer enabled:hover:bg-ink/5 focus-visible:-outline-offset-2'
  return (
    <nav
      aria-label="Tracks"
      className={`-mx-2 transition-opacity duration-200 ${isDisabled ? 'opacity-45' : ''}`}
    >
      {TRACKS.map(({ value, name, text, key, mark }) => (
        <button
          key={value}
          type="button"
          disabled={isDisabled}
          className={line}
          {...tip(text, key)}
          onClick={() => open([value])}
        >
          <span aria-hidden className="grid w-3 place-items-center">
            <span className={`forced-color-adjust-none ${mark}`} />
          </span>
          <span className="flex-1 font-medium">{name}</span>{' '}
          <span className="text-quiet">{counts[value]}</span>
          <ChevronRight aria-hidden className="size-4 text-quiet" />
        </button>
      ))}
      <button
        type="button"
        disabled={isDisabled}
        className={`${line} text-quiet`}
        onClick={() => open(ALL)}
      >
        <span className="flex-1 pl-6">Everything, in order</span> <span>{rows.length}</span>
        <ChevronRight aria-hidden className="size-4" />
      </button>
    </nav>
  )
}
