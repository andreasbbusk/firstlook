import { memo } from 'react'
import { barButton } from './buttons.ts'
import { isWanted } from './filter.ts'
import { KINDS } from './kinds.ts'
import type { Recording } from './recording.ts'
import { RepeatButton } from './repeat-button.tsx'
import { toMoment } from './rows.ts'
import { usePick } from './store.ts'
import { formatTime } from './words.ts'

/** Past this, a label would run out of the window, so it ends where its bar ends. In percent. */
const LATE = 60

/** The same time axis with a line for everything, so nothing overlaps and all of it has a name. */
export const Lanes = memo(function Lanes({ recording }: { recording: Recording }) {
  const { rows, span, firstAt, finished } = recording
  const { filters, focus, selected, goTo, view } = usePick(
    'filters',
    'focus',
    'selected',
    'goTo',
    'view',
  )
  const toPlace = (time: number) => (time / span) * 100
  return (
    <ol
      aria-label="Timeline"
      className="h-[36dvh] overflow-y-auto overscroll-contain bg-sheet py-1 [scrollbar-width:none]"
    >
      {rows.map((row, index) => {
        if (!isWanted(row, filters, focus)) return null
        const { kind, term, label, outcome, start, end, moves } = row
        const isBar = end > start
        const isLate = toPlace(start) > LATE
        const timing = moves &&
          isBar &&
          moves.source !== 'frames' && [
            `${formatTime(moves.duration)} ${moves.easing}`,
            moves.delay > 0 && `${formatTime(moves.delay)} delay`,
            moves.stagger > 0 && `${formatTime(moves.stagger)} apart`,
          ]
        return (
          <li key={index} className="relative">
            <button
              type="button"
              disabled={!finished}
              aria-pressed={index === selected}
              className={`relative block h-8 w-full text-left text-xs enabled:cursor-pointer focus-visible:-outline-offset-2 ${index === selected ? 'bg-ink/8' : 'enabled:hover:bg-ink/4'}`}
              onClick={() => {
                if (index === selected) goTo(null)
                else goTo(toMoment(row, firstAt), index)
              }}
            >
              <span
                className="absolute top-1 flex max-w-[60%] gap-2 whitespace-nowrap"
                style={
                  isLate
                    ? { right: `${Math.max(0.5, 100 - toPlace(end))}%` }
                    : { left: `max(0.5rem, ${toPlace(start)}%)` }
                }
              >
                <span className={`shrink-0 font-medium ${KINDS[kind].text}`}>{term}</span>{' '}
                <span className="truncate font-medium">{label}</span>{' '}
                <span className="shrink-0 text-quiet">
                  {timing ? timing.filter(Boolean).join(', ') : outcome}
                </span>
              </span>
              {moves && moves.delay > 0 && (
                <span
                  className="absolute bottom-[7px] h-px bg-motion"
                  style={{
                    left: `${toPlace(Math.max(0, start - moves.delay))}%`,
                    width: `${toPlace(Math.min(start, moves.delay))}%`,
                  }}
                />
              )}
              <span
                className={`absolute bottom-[5px] h-[5px]! forced-color-adjust-none ${KINDS[kind].mark} ${isBar ? '' : 'w-[5px]! min-w-0!'}`}
                style={{
                  left: `${toPlace(start)}%`,
                  width: isBar ? `${toPlace(end - start)}%` : undefined,
                }}
              />
            </button>
            {/* Next to the page, the list has this button. */}
            {view === 'page' && moves && isBar && index === selected && (
              <RepeatButton
                row={row}
                firstAt={firstAt}
                className={`${barButton} absolute! top-0.5 right-1 w-38 justify-center bg-signal hover:bg-signal/80`}
              />
            )}
          </li>
        )
      })}
    </ol>
  )
})
