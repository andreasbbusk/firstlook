import { inkButton, quietButton, requestButton } from './buttons.ts'
import { explain } from './explain.ts'
import { KINDS } from './kinds.ts'
import type { Recording } from './recording.ts'
import type { Row } from './rows.ts'
import { DELAY, useFirstlook } from './store.ts'
import { findSuspect, isHalfFinished } from './verdict.ts'
import { formatTime, nameUrl } from './words.ts'

/** The answer for the whole page, or what one moment means while the user looks at it. */
export function Details({ recording, row }: { recording: Recording; row?: Row }) {
  return (
    <aside
      aria-label="Explanation"
      className="min-h-0 min-w-0 flex-1 overflow-y-auto pb-2 text-[0.9375rem] leading-relaxed text-pretty *:max-w-[34rem]"
    >
      {row ? <Moment recording={recording} row={row} /> : <Answer recording={recording} />}
    </aside>
  )
}

function Answer({ recording: { answer, events, finished, heldBack } }: { recording: Recording }) {
  const [headline, ...explanation] = answer
  const reload = useFirstlook((state) => state.reload)
  const suspect = finished && !heldBack && isHalfFinished(events) ? findSuspect(events) : undefined
  return (
    <>
      <div aria-live="polite">
        <p className="mb-3 text-2xl leading-[1.1] font-bold tracking-[-0.025em] text-balance lg:text-3xl lg:leading-[1.1]">
          {headline}
        </p>
        {explanation.map((sentence) => (
          <p key={sentence} className="mt-3">
            {sentence}
          </p>
        ))}
      </div>
      {suspect && <HoldBack url={suspect} />}
      {heldBack && (
        <button type="button" className={`${inkButton} mt-5`} onClick={reload}>
          Load normally
        </button>
      )}
    </>
  )
}

function Moment({ recording, row }: { recording: Recording; row: Row }) {
  const { meaning, clues, check, term } = explain(row, recording)
  const { name, mark } = KINDS[row.kind]
  return (
    <>
      <p className="flex w-fit items-center gap-2 rounded-full bg-sheet px-3 py-1 text-sm font-medium">
        <span aria-hidden className={`${mark} ${row.kind === 'request' ? 'w-4' : ''}`} />
        {name} after {formatTime(row.start)}
      </p>
      <p className="mt-3 text-xl leading-tight font-bold tracking-tight text-balance wrap-anywhere">
        {row.label}
      </p>
      <p className="mt-3">{meaning}</p>
      {clues.map((clue) => (
        <p key={clue} className="mt-3 wrap-anywhere">
          {clue}
        </p>
      ))}
      {check && check !== recording.heldBack && <HoldBack url={check} />}
      {row.url && <LetThrough url={row.url} isBlocked={row.blocked !== undefined} />}
      {(term ?? row.detail) && (
        <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm *:[dt]:text-ink/65">
          {term && (
            <>
              <dt>Also called</dt>
              <dd>{term}</dd>
            </>
          )}
          {row.detail && (
            <>
              <dt>{row.url ? 'Full address' : 'In your code'}</dt>
              <dd className="wrap-anywhere select-all">{row.detail}</dd>
            </>
          )}
        </dl>
      )}
    </>
  )
}

function HoldBack({ url }: { url: string }) {
  const delay = useFirstlook((state) => state.delay)
  return (
    <button type="button" className={`${requestButton} mt-5`} onClick={() => delay(url)}>
      Hold {nameUrl(url)} back for {formatTime(DELAY)}
    </button>
  )
}

/** Only the user knows whether a request that could change data does. */
function LetThrough({ url, isBlocked }: { url: string; isBlocked: boolean }) {
  const { allowed, toggleAllowed } = useFirstlook()
  const address = url.split('?')[0]!
  if (!isBlocked && !allowed.includes(address)) return null
  return (
    <button
      type="button"
      className={`${isBlocked ? requestButton : quietButton} mt-5 text-left wrap-anywhere`}
      onClick={() => toggleAllowed(address)}
    >
      {isBlocked ? `Let ${nameUrl(address)} through` : `Block ${nameUrl(address)} again`}
    </button>
  )
}
