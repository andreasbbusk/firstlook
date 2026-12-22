import type { CSSProperties } from 'react'
import { type Row, toLabelSide, toRows, toScale } from './cascade-rows.ts'
import { compare, toTimeline } from './compare.ts'
import { CopyReport } from './copy-report.tsx'
import { pointAt } from './recorder-link.ts'
import { DELAY, useFirstlook } from './store.ts'
import { toReport } from './report.ts'
import { describeDelay, describeNormal } from './verdict.ts'
import { formatTime } from './words.ts'

const KINDS = {
  request: {
    name: 'Request',
    text: 'text-request',
    mark: 'h-2 min-w-1 rounded-xs bg-request',
  },
  shown: { name: 'Appeared', text: 'text-shown', mark: 'size-2 rounded-full bg-shown' },
  visible: { name: 'Visible', text: 'text-visible', mark: 'size-2 bg-visible' },
  shift: { name: 'Moved', text: 'text-shift', mark: 'size-2 rotate-45 bg-shift' },
} satisfies Record<Row['kind'], { name: string; text: string; mark: string }>

/** Every row sits at its moment, so order reads downwards and time reads across. */
export function Cascade() {
  const { asked, path, normal, delayed, finished, isWarmUp, delay } = useFirstlook()
  const comparison = delayed && compare(normal, delayed.events, delayed.url, DELAY)
  const rows = toRows(comparison?.events ?? toTimeline(normal).map((event) => ({ event })))
  const events = delayed?.events ?? normal
  const { span, step } = toScale(rows)
  const lines = Array.from({ length: span / step }, (_, index) => index * step)

  let verdict = [isWarmUp ? 'Loading once so your dev server is ready…' : 'Recording your page…']
  if (delayed) verdict = [`Loading again with ${delayed.url} held back…`]
  if (finished) {
    verdict =
      delayed && comparison
        ? describeDelay(delayed.url, DELAY, comparison)
        : [...describeRedirect(asked, path), ...describeNormal(normal)]
  }
  const [headline, ...explanation] = verdict

  return (
    <section aria-label="What happened" className="flex min-h-0 flex-col bg-panel">
      <div className="px-5 pt-4 pb-3">
        <div className="flex items-start justify-between gap-6">
          <div aria-live="polite" className="max-w-[80ch]">
            <p className="text-lg leading-snug font-medium">{headline}</p>
            {explanation.length > 0 && <p className="mt-1">{explanation.join(' ')}</p>}
          </div>
          {finished && <CopyReport report={toReport({ path, verdict, rows, events })} />}
        </div>
        <ul className="mt-2 flex flex-wrap gap-x-4 text-quiet">
          {Object.values(KINDS).map(({ name, mark }) => (
            <li key={name} className="flex items-center gap-2">
              <span aria-hidden className={`${mark} ${name === 'Request' ? 'w-4' : ''}`} />
              {name}
            </li>
          ))}
          {delayed && (
            <li className="flex items-center gap-2">
              <span aria-hidden className="size-2 rounded-full border border-ink" />
              When it normally happens
            </li>
          )}
        </ul>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">
        <div className="relative">
          <div aria-hidden className="absolute inset-0">
            {lines.map((time) => (
              <div
                key={time}
                className="absolute inset-y-0 border-l border-line pl-1.5 text-xs text-quiet tabular-nums"
                style={{ left: `${(time / span) * 100}%` }}
              >
                {formatTime(time)}
              </div>
            ))}
          </div>
          <ol className="relative pt-6">
            {rows.map((row, index) => (
              <CascadeRow
                key={index}
                row={row}
                span={span}
                isHeld={row.url !== undefined && row.url === delayed?.url}
                onDelay={finished ? delay : undefined}
              />
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}

function describeRedirect(asked: string, path: string) {
  const withoutQuery = (address: string) => address.split('?')[0]
  if (withoutQuery(asked) === withoutQuery(path)) return []
  return [
    `Your app opened ${path} instead of ${asked}.`,
    'If you need to be logged in, log in on your app’s own tab, then reload here.',
  ]
}

type CascadeRowProps = {
  row: Row
  span: number
  isHeld: boolean
  /** Missing while the page loads: there is nothing complete to compare with yet. */
  onDelay?: (url: string) => void
}

function CascadeRow({ row, span, isHeld, onDelay }: CascadeRowProps) {
  const { name, text, mark } = KINDS[row.kind]
  const percent = (time: number) => (time / span) * 100
  const side = toLabelSide(row, span)
  const start = percent(row.start)
  const end = percent(row.end)
  const ghost = row.effect === 'late' ? percent(row.normalStart ?? row.start) : undefined
  const labelStart = Math.min(start, ghost ?? start)
  const position: CSSProperties = {
    after: { left: `calc(${end}% + 0.75rem)`, maxWidth: `calc(${100 - end}% - 0.75rem)` },
    before: {
      right: `calc(${100 - labelStart}% + 0.5rem)`,
      maxWidth: `calc(${labelStart}% - 0.5rem)`,
    },
    over: { left: `calc(${labelStart}% + 1rem)`, maxWidth: `calc(${100 - labelStart}% - 1rem)` },
  }[side]
  const isQuiet = row.effect === 'same' && !isHeld
  // Another server never passes through firstlook, so its answers cannot be held back.
  const url = row.url?.startsWith('/') ? row.url : undefined

  const canPoint = onDelay !== undefined && row.ids.length > 0

  const label = (
    <>
      <span className="sr-only">
        {formatTime(row.start)}, {name}:{' '}
      </span>
      {row.label}
      {row.effect === 'late' && `, ${formatTime(row.start - (row.normalStart ?? 0))} later`}
      {row.effect === 'new' && ', only this time'}
      {isHeld && ', held back'}
    </>
  )
  const labelClass = `absolute truncate bg-panel px-1.5 ${isQuiet ? 'text-quiet' : text}`

  return (
    <li className="relative flex h-8 items-center">
      {ghost !== undefined && (
        <>
          <span
            aria-hidden
            className={`absolute border-t border-dashed border-current ${text}`}
            style={{ left: `${ghost}%`, width: `${start - ghost}%` }}
          />
          <span
            aria-hidden
            className={`absolute size-2 rounded-full border border-current bg-panel ${text}`}
            style={{ left: `${ghost}%` }}
          />
        </>
      )}
      <span
        aria-hidden
        className={`absolute ${mark}`}
        style={{ left: `${start}%`, width: row.kind === 'request' ? `${end - start}%` : undefined }}
      />
      {url ? (
        <button
          type="button"
          disabled={!onDelay}
          title={`Load again with this request ${formatTime(DELAY)} late`}
          className={`${labelClass} rounded-sm py-0.5 text-left ring-1 ring-request/40 ring-inset enabled:cursor-pointer enabled:hover:bg-request enabled:hover:text-white focus-visible:outline-2 focus-visible:outline-request`}
          style={position}
          onClick={() => onDelay?.(url)}
        >
          {label}
        </button>
      ) : (
        <span
          className={`${labelClass} rounded-sm py-0.5 ${canPoint ? 'hover:bg-visible hover:text-white focus-visible:outline-2 focus-visible:outline-visible' : ''}`}
          title={row.url ? `${row.url} is on another server and can't be delayed` : row.detail}
          style={position}
          {...(canPoint && {
            tabIndex: 0,
            onMouseEnter: () => pointAt(row.ids),
            onMouseLeave: () => pointAt([]),
            onFocus: () => pointAt(row.ids),
            onBlur: () => pointAt([]),
          })}
        >
          {label}
        </span>
      )}
    </li>
  )
}
