import { quietButton, requestButton } from './buttons.ts'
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
      className="min-h-0 overflow-y-auto rounded-lg bg-panel p-5 leading-relaxed text-pretty"
    >
      {row ? <Moment recording={recording} row={row} /> : <Answer recording={recording} />}
    </aside>
  )
}

function Answer({ recording: { answer, events, finished, heldBack } }: { recording: Recording }) {
  const [headline, ...explanation] = answer
  const suspect = finished && !heldBack && isHalfFinished(events) ? findSuspect(events) : undefined
  return (
    <>
      <div aria-live="polite">
        <p className="text-xl leading-snug font-semibold tracking-tight text-balance">{headline}</p>
        {explanation.map((sentence) => (
          <p key={sentence} className="mt-3">
            {sentence}
          </p>
        ))}
      </div>
      {suspect && <HoldBack url={suspect} />}
    </>
  )
}

function Moment({ recording, row }: { recording: Recording; row: Row }) {
  const { meaning, clues, check, term } = explain(row, recording)
  const { name, text, mark } = KINDS[row.kind]
  return (
    <>
      <p className={`flex items-center gap-2 font-medium ${text}`}>
        <span aria-hidden className={`${mark} ${row.kind === 'request' ? 'w-4' : ''}`} />
        {name} after {formatTime(row.start)}
      </p>
      <p className="mt-1 text-xl leading-snug font-semibold tracking-tight text-balance wrap-anywhere">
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
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-t border-line pt-3 text-quiet">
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
    <button type="button" className={`${requestButton} mt-4`} onClick={() => delay(url)}>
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
      className={`${isBlocked ? requestButton : quietButton} mt-4 text-left wrap-anywhere`}
      onClick={() => toggleAllowed(address)}
    >
      {isBlocked ? `Let ${nameUrl(address)} through` : `Block ${nameUrl(address)} again`}
    </button>
  )
}
