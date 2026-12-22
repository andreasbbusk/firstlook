import { X } from 'lucide-react'
import { focusAnswer } from './answer-focus.ts'
import { iconButton, quietButton, requestButton, signalButton } from './buttons.ts'
import { CopyButton } from './copy-button.tsx'
import { DelayButton } from './delay-button.tsx'
import { explain } from './explain.ts'
import { tip } from './hotkeys.ts'
import { KINDS } from './kinds.ts'
import { type Part, PART_MARKS } from './lcp.ts'
import type { Recording } from './recording.ts'
import { RepeatButton } from './repeat-button.tsx'
import { describeRow, type Row } from './rows.ts'
import { usePick } from './store.ts'
import { formatTime, nameUrl } from './words.ts'

/** The spec sheet of one row: what a developer would otherwise look up in DevTools. */
export function Moment({ recording, row }: { recording: Recording; row: Row }) {
  const { goTo } = usePick('goTo')
  const { notes, facts, check } = explain(row, recording)
  const text = [describeRow(row), ...facts.map((fact) => fact.join(': ')), ...notes].join('\n')
  return (
    <div className="pb-3 wrap-anywhere">
      <div className="flex items-start gap-1">
        <h2 className="min-w-0 flex-1 text-lg leading-tight font-bold tracking-[-0.015em] text-balance">
          <span className={`block pb-1 text-xs tracking-normal ${KINDS[row.kind].text}`}>
            {row.term}
          </span>
          {row.label}
        </h2>
        <CopyButton text={text} label="Copy" className={iconButton} isIcon />
        <button
          type="button"
          aria-label="Close"
          className={iconButton}
          {...tip('Back to the answer', 'Escape')}
          onClick={() => {
            focusAnswer()
            goTo(null)
          }}
        >
          <X aria-hidden className="size-4" />
        </button>
      </div>
      {notes.length > 0 && <p className="mt-2 leading-relaxed text-ink/75">{notes.join(' ')}</p>}
      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5">
        <Fact name="Start" value={formatTime(row.start)} />
        {facts.map(([name, value]) => (
          <Fact
            key={name}
            name={name}
            value={value}
            mark={row.parts && PART_MARKS[name as Part['name']]}
          />
        ))}
      </dl>
      <div className="mt-5 flex flex-wrap gap-2 empty:hidden">
        {row.moves && row.end > row.start && (
          <RepeatButton
            row={row}
            firstAt={recording.firstAt}
            className={`${signalButton} w-24 justify-center`}
          />
        )}
        {check && check !== recording.heldBack && <DelayButton url={check} />}
        {row.url && <LetThrough url={row.url} isBlocked={row.blocked !== undefined} />}
      </div>
    </div>
  )
}

const Fact = ({ name, value, mark }: { name: string; value: string; mark?: string }) => (
  <div className="col-span-full grid grid-cols-subgrid">
    <dt className="flex items-baseline gap-2 text-quiet">
      {/* The same colours as in its bar. */}
      {mark && (
        <span aria-hidden className={`size-2 rounded-xs forced-color-adjust-none ${mark}`} />
      )}
      {name}
    </dt>
    <dd className="font-medium select-all">{value}</dd>
  </div>
)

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
