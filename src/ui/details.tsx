import { memo, useRef } from 'react'
import { Answer } from './answer.tsx'
import { isWanted } from './filter.ts'
import { Moment } from './moment.tsx'
import type { Recording } from './recording.ts'
import { toMoment } from './rows.ts'
import { useFirstlook, usePick } from './store.ts'
import { Tracks } from './track-list.tsx'

/** A pointer passing over rows on its way does not ask for them. In milliseconds. */
const REST = 60

type DetailsProps = {
  recording: Recording
  /** The row that happened last at the moment on screen, or -1. */
  current: number
  onPeek: (index: number | null) => void
}

/** One level at a time: the answer and four tracks, then the rows of one, then the details of a row. */
export const Details = memo(function Details({ recording, current, onPeek }: DetailsProps) {
  const { rows, firstAt, finished, heldBack } = recording
  const { selected, goTo, filters, focus, isTall } = usePick(
    'selected',
    'goTo',
    'filters',
    'focus',
    'isTall',
  )
  const hasRows = rows.some((row) => isWanted(row, filters, focus))
  const isMoment = useFirstlook(({ time }) => time !== null)
  const resting = useRef<ReturnType<typeof setTimeout>>(undefined)
  const pointer = useRef('')
  const peek = (index: number | null, wait = 0) => {
    clearTimeout(resting.current)
    if (wait) resting.current = setTimeout(onPeek, wait, index)
    else onPeek(index)
  }
  const isRoot = !filters.length && !focus && !heldBack && !(isTall && selected !== null)
  return (
    <aside
      aria-label="Explanation"
      onClickCapture={({ screenX, screenY }) => (pointer.current = `${screenX} ${screenY}`)}
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-6 pt-1 leading-normal text-pretty"
    >
      <Answer recording={recording} />
      {isRoot && !recording.isEmpty && <Tracks rows={rows} isDisabled={!finished} />}
      <section
        aria-label="What happened"
        aria-busy={!finished}
        hidden={isRoot}
        className="-mx-2 min-h-0 flex-1 overflow-y-auto overscroll-contain pb-2 [scrollbar-gutter:stable]"
      >
        {finished && !hasRows && focus && (
          <p className="px-2 text-quiet">Nothing recorded for this element.</p>
        )}
        {isTall && finished && hasRows && selected === null && (
          <p className="px-2 text-quiet">Pick a line below for its details.</p>
        )}
        <ol
          className={`transition-opacity duration-200 ${finished ? '' : 'opacity-45'}`}
          onMouseLeave={() => peek(null)}
        >
          {rows.map(
            (row, index) =>
              (isTall ? index === selected : isWanted(row, filters, focus)) && (
                <Moment
                  key={index}
                  recording={recording}
                  row={row}
                  isHeld={row.url !== undefined && row.url === heldBack}
                  isSelected={index === selected}
                  isCurrent={isMoment && selected === null && index === current}
                  isAhead={isMoment && selected === null && index > current}
                  isDisabled={!finished}
                  onPeek={(isOver) => peek(isOver ? index : null)}
                  onHover={({ screenX, screenY }) => {
                    // Rows also appear under a pointer that stands still, when something else was clicked.
                    const place = `${screenX} ${screenY}`
                    if (place !== pointer.current) peek(index, REST)
                    pointer.current = place
                  }}
                  onSelect={() => {
                    peek(null)
                    if (index === selected) goTo(null)
                    else goTo(toMoment(row, firstAt), index)
                  }}
                />
              ),
          )}
        </ol>
      </section>
    </aside>
  )
})
