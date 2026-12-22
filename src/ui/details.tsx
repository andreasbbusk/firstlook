import { memo, type MouseEvent, useEffect, useRef, useState } from 'react'
import { inkButton, quietButton, requestButton, signalButton } from './buttons.ts'
import { explain } from './explain.ts'
import { describeTimings, isWanted } from './filter.ts'
import { KINDS } from './kinds.ts'
import type { Recording } from './recording.ts'
import { describeRow, type Row, toMoment } from './rows.ts'
import { DELAY, useFirstlook, usePick } from './store.ts'
import { tip } from './tooltip.tsx'
import { RepeatButton } from './repeat-button.tsx'
import { findSuspect, isHalfFinished } from './verdict.ts'
import { formatTime, nameUrl } from './words.ts'

/** A pointer passing over rows on its way does not ask for them. In milliseconds. */
const REST = 60

type DetailsProps = {
  recording: Recording
  /** The row that happened last at the moment on screen, or -1. */
  current: number
  onPeek: (index: number | null) => void
}

/** The answer, then everything that happened, like the transcript next to a video. */
export const Details = memo(function Details({ recording, current, onPeek }: DetailsProps) {
  const { rows, firstAt, finished, heldBack } = recording
  const { selected, goTo, filter, focus, isTall } = usePick(
    'selected',
    'goTo',
    'filter',
    'focus',
    'isTall',
  )
  const wanted = rows.filter((row) => isWanted(row, filter, focus))
  const timings = filter === 'motion' ? describeTimings(wanted) : undefined
  const isMoment = useFirstlook(({ time }) => time !== null)
  const resting = useRef<ReturnType<typeof setTimeout>>(undefined)
  const pointer = useRef('')
  const peek = (index: number | null, wait = 0) => {
    clearTimeout(resting.current)
    if (wait) resting.current = setTimeout(onPeek, wait, index)
    else onPeek(index)
  }
  return (
    <aside
      aria-label="Explanation"
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 leading-normal text-pretty"
    >
      <Answer recording={recording} />
      <section
        aria-label="What happened"
        aria-busy={!finished}
        className="-mx-2 min-h-0 flex-1 overflow-y-auto overscroll-contain pb-2 [scrollbar-gutter:stable]"
      >
        {recording.isEmpty && !finished && <Placeholder />}
        {timings && <p className="px-2 pb-2">{timings}</p>}
        {finished && rows.length > 0 && !wanted.length && (
          <p className="px-2 pt-1.5">
            Nothing like that happened{focus ? ` to ${focus.name}` : ''}.
          </p>
        )}
        {isTall && finished && wanted.length > 0 && selected === null && (
          <p className="px-2 pt-1.5 text-quiet">Pick a line below to see what it is.</p>
        )}
        <ol
          className={`transition-opacity duration-200 ${finished ? '' : 'opacity-45'}`}
          onMouseLeave={() => peek(null)}
        >
          {rows.map(
            (row, index) =>
              (isTall ? index === selected : isWanted(row, filter, focus)) && (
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
                    // Rows also slide under a pointer that stands still, when another one closes.
                    const place = `${screenX} ${screenY}`
                    if (place !== pointer.current) peek(index, REST)
                    pointer.current = place
                  }}
                  onSelect={({ screenX, screenY }) => {
                    pointer.current = `${screenX} ${screenY}`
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

/** Where the rows will be, so the first load has a shape instead of a gap. */
function Placeholder() {
  return (
    <div aria-hidden className="space-y-4 px-2 pt-2">
      {['w-3/4', 'w-3/5', 'w-4/5', 'w-1/2', 'w-2/3'].map((width) => (
        <div key={width} className="flex gap-4">
          <span className="h-3 w-11 rounded-full bg-ink/6" />
          <span className={`h-3 rounded-full bg-ink/6 ${width}`} />
        </div>
      ))}
    </div>
  )
}

const ANSWER = 'answer'

/** For a button that goes away when it is used: the news is in the answer. */
const focusAnswer = () => document.getElementById(ANSWER)?.focus({ preventScroll: true })

function Answer({ recording }: { recording: Recording }) {
  const { answer, events, finished, heldBack, isEmpty } = recording
  const [headline, ...explanation] = answer
  const reload = useFirstlook((state) => state.reload)
  // Also while the page loads again, or the list below would jump up and back.
  const suspect = !heldBack && isHalfFinished(events) ? findSuspect(events) : undefined
  return (
    <div id={ANSWER} tabIndex={-1} className="outline-none">
      <div
        aria-live="polite"
        className={`transition-opacity duration-200 ${finished || isEmpty ? '' : 'opacity-45'}`}
      >
        <p
          className={`text-2xl leading-[1.1] font-bold tracking-[-0.025em] text-balance ${isEmpty && !finished ? 'min-h-[2lh]' : ''}`}
        >
          {headline}
        </p>
        {explanation.map((sentence) => (
          <p key={sentence} className="mt-2">
            {sentence}
          </p>
        ))}
      </div>
      {suspect && <HoldBack url={suspect} isDisabled={!finished} />}
      {heldBack && (
        <button
          type="button"
          className={`${inkButton} mt-3`}
          onClick={() => {
            focusAnswer()
            reload()
          }}
        >
          Load normally
        </button>
      )}
    </div>
  )
}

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

function Moment({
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
  /** Stays after it was opened once, so it can also close smoothly. */
  const [hasOpened, setHasOpened] = useState(false)
  if (isSelected && !hasOpened) setHasOpened(true)
  useEffect(() => {
    if (isCurrent || isSelected) item.current?.scrollIntoView({ block: 'nearest' })
  }, [isCurrent, isSelected])

  return (
    <li
      ref={item}
      className={`rounded-lg transition-[background-color,opacity] duration-150 ${isSelected ? 'bg-sheet' : isCurrent ? 'bg-ink/6' : isDisabled ? '' : 'hover:bg-ink/5'} ${isAhead ? 'opacity-40 hover:opacity-100 focus-within:opacity-100' : ''}`}
    >
      <button
        type="button"
        disabled={isDisabled}
        aria-expanded={isSelected}
        className="grid w-full grid-cols-[3.25rem_0.75rem_1fr_auto] items-baseline gap-x-2 rounded-lg px-2 py-1.5 text-left enabled:cursor-pointer focus-visible:-outline-offset-2"
        onMouseEnter={onHover}
        onFocus={() => onPeek(true)}
        onBlur={() => onPeek(false)}
        onClick={onSelect}
      >
        <span className="text-right text-quiet">{formatTime(row.start)}</span>
        <span aria-hidden className="grid h-2 place-items-center self-center">
          <span
            className={`forced-color-adjust-none ${KINDS[row.kind].mark} ${row.kind === 'request' || row.kind === 'motion' ? 'w-3' : ''}`}
          />
        </span>
        {isSelected ? (
          <span className="wrap-anywhere">{describeRow(row)}</span>
        ) : (
          // A long name gives way first: what happened to it is the news.
          <span className="flex min-w-0 gap-[0.25em]">
            <span className="truncate">{row.label}</span>{' '}
            {row.outcome && <span className="shrink-0">{row.outcome}</span>}
          </span>
        )}
        <Difference row={row} isHeld={isHeld} />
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

/** What holding a request back did to this row. */
function Difference({ row, isHeld }: { row: Row; isHeld: boolean }) {
  const text = isHeld
    ? 'held back'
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

function Explanation({ recording, row }: { recording: Recording; row: Row }) {
  const { meaning, clues, check, facts: terms = [] } = explain(row, recording)
  // The answer above may already say it.
  const news = clues.filter((clue) => !recording.answer.includes(clue))
  const facts = [...terms, ...(row.detail && !row.url ? [row.detail] : [])]
  return (
    <div className="pr-3 pb-3 pl-22 wrap-anywhere">
      <p>{[meaning, ...news].join(' ')}</p>
      {facts.length > 0 && (
        <p className="mt-1.5 text-xs text-quiet">
          {facts.map((fact) => (
            <span key={fact} className="block select-all">
              {fact}
            </span>
          ))}
        </p>
      )}
      {row.moves && row.end > row.start && (
        <RepeatButton
          row={row}
          firstAt={recording.firstAt}
          className={`${signalButton} mt-3 mr-2 w-42 justify-center`}
        />
      )}
      {check && check !== recording.heldBack && <HoldBack url={check} />}
      {row.url && <LetThrough url={row.url} isBlocked={row.blocked !== undefined} />}
    </div>
  )
}

function HoldBack({ url, isDisabled }: { url: string; isDisabled?: boolean }) {
  const delay = useFirstlook((state) => state.delay)
  return (
    <button
      type="button"
      disabled={isDisabled}
      className={`${requestButton} mt-3`}
      {...tip(
        `Loads the page with this answer ${formatTime(DELAY)} late, to see what waits for it`,
      )}
      onClick={() => {
        focusAnswer()
        delay(url)
      }}
    >
      Hold {nameUrl(url)} back
    </button>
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
      className={`${isBlocked ? requestButton : quietButton} mt-3 text-left wrap-anywhere`}
      onClick={() => {
        focusAnswer()
        toggleAllowed(address)
      }}
    >
      {isBlocked ? `Let ${nameUrl(address)} through` : `Block ${nameUrl(address)} again`}
    </button>
  )
}
