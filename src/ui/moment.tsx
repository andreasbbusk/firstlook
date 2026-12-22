import { type MouseEvent, useEffect, useRef, useState } from 'react'
import { focusAnswer } from './answer-focus.ts'
import { quietButton, requestButton, signalButton } from './buttons.ts'
import { CopyButton } from './copy-button.tsx'
import { DelayButton } from './delay-button.tsx'
import { explain } from './explain.ts'
import { KINDS } from './kinds.ts'
import type { Recording } from './recording.ts'
import { RepeatButton } from './repeat-button.tsx'
import { describeRow, type Row } from './rows.ts'
import { usePick } from './store.ts'
import { summarize } from './summary.ts'
import { formatTime, nameUrl } from './words.ts'

type MomentProps = {
  recording: Recording
  row: Row
  isHeld: boolean
  isSelected: boolean
  isCurrent: boolean
  /** It has not happened yet at the moment on screen. */
  isAhead: boolean
  isDisabled: boolean
  onPeek: (isOver: boolean) => void
  onHover: (event: MouseEvent) => void
  onSelect: (event: MouseEvent) => void
}

export function Moment({
  recording,
  row,
  isHeld,
  isSelected,
  isCurrent,
  isAhead,
  isDisabled,
  onPeek,
  onHover,
  onSelect,
}: MomentProps) {
  const item = useRef<HTMLLIElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  /** Stays after it was opened once, so it can also close smoothly. */
  const [hasOpened, setHasOpened] = useState(false)
  if (isSelected && !hasOpened) setHasOpened(true)
  useEffect(() => {
    if (isCurrent || isSelected) item.current?.scrollIntoView({ block: 'nearest' })
    // The arrow keys open the next row, so the focus has to come along.
    const list = item.current?.parentElement
    if (isSelected && list?.contains(document.activeElement)) {
      button.current?.focus({ preventScroll: true })
    }
  }, [isCurrent, isSelected])

  return (
    <li
      ref={item}
      className={`rounded-lg transition-[background-color,opacity] duration-150 ${isSelected ? 'bg-sheet' : isCurrent ? 'bg-ink/6' : isDisabled ? '' : 'hover:bg-ink/5'} ${isAhead ? 'opacity-40 hover:opacity-100 focus-within:opacity-100' : ''}`}
    >
      <button
        ref={button}
        type="button"
        disabled={isDisabled}
        aria-expanded={isSelected}
        className="grid w-full grid-cols-[3.25rem_4.25rem_1fr_auto] items-baseline gap-x-2 rounded-lg px-2 py-1.5 text-left enabled:cursor-pointer focus-visible:-outline-offset-2"
        onMouseEnter={onHover}
        onFocus={() => onPeek(true)}
        onBlur={() => onPeek(false)}
        onClick={onSelect}
      >
        <span className="text-right text-quiet">{formatTime(row.start)}</span>{' '}
        <span className={`text-xs font-semibold ${KINDS[row.kind].text}`}>{row.term}</span>{' '}
        <span className={isSelected ? 'wrap-anywhere' : 'truncate'}>{row.label}</span>{' '}
        <span className="flex items-baseline gap-1.5">
          <span className="text-quiet">{row.outcome}</span>
          <Difference row={row} isHeld={isHeld} />
        </span>
      </button>
      <div
        className="unfolding"
        data-open={isSelected || undefined}
        // Only now it has its full height, and what it offers may lie below the edge.
        onTransitionEnd={({ target, currentTarget }) => {
          if (isSelected && target === currentTarget)
            item.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
        }}
      >
        <div>{hasOpened && <Explanation recording={recording} row={row} />}</div>
      </div>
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
      className={`rounded-full px-1.5 text-xs leading-5 font-medium ${row.effect === 'late' && !isHeld ? 'bg-signal' : 'bg-ink/8'}`}
    >
      {text}
    </span>
  )
}

/** The spec sheet of one row: what a developer would otherwise look up in DevTools. */
function Explanation({ recording, row }: { recording: Recording; row: Row }) {
  const { notes, facts, check } = explain(row, recording)
  const { filters, focus } = usePick('filters', 'focus')
  // The answer above may already say it.
  const answer = summarize(recording, filters, focus)
  const news = notes.filter((note) => !answer.includes(note))
  const text = [describeRow(row), ...facts.map((fact) => fact.join(': ')), ...notes].join('\n')
  return (
    <div className="px-2 pt-0.5 pb-2.5 wrap-anywhere">
      {news.length > 0 && <p className="pb-2">{news.join(' ')}</p>}
      <dl className="grid grid-cols-[3.25rem_4.25rem_1fr] gap-x-2 gap-y-0.5 text-xs leading-5">
        {facts.map(([name, value]) => (
          // Under the name of the row, so the eye goes straight down.
          <div key={name} className="col-span-full grid grid-cols-subgrid">
            <dt className="col-span-2 text-quiet">{name}</dt>
            <dd className="font-medium select-all">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {row.moves && row.end > row.start && (
          <RepeatButton
            row={row}
            firstAt={recording.firstAt}
            className={`${signalButton} w-24 justify-center`}
          />
        )}
        {check && check !== recording.heldBack && <DelayButton url={check} />}
        {row.url && <LetThrough url={row.url} isBlocked={row.blocked !== undefined} />}
        <CopyButton text={text} label="Copy" />
      </div>
    </div>
  )
}

/** Only the user knows whether a request that could change data does. */
function LetThrough({ url, isBlocked }: { url: string; isBlocked: boolean }) {
  const { allowed, toggleAllowed } = usePick('allowed', 'toggleAllowed')
  const address = url.split('?')[0]!
  if (!isBlocked && !allowed.includes(address)) return null
  return (
    <button
      type="button"
      className={`${isBlocked ? requestButton : quietButton} text-left wrap-anywhere`}
      onClick={() => {
        focusAnswer()
        toggleAllowed(address)
      }}
    >
      {isBlocked ? `Let ${nameUrl(address)} through` : `Block ${nameUrl(address)} again`}
    </button>
  )
}
