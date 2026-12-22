import { type Row, toLabelSide, toRows, toScale } from './cascade-rows.ts'
import { useRecording } from './store.ts'
import { formatTime } from './words.ts'

const KINDS = {
  request: { name: 'Request', text: 'text-request', mark: 'h-2 min-w-1 rounded-xs bg-request' },
  shown: { name: 'Appeared', text: 'text-shown', mark: 'size-2 rounded-full bg-shown' },
  shift: { name: 'Moved', text: 'text-shift', mark: 'size-2 rotate-45 bg-shift' },
} satisfies Record<Row['kind'], { name: string; text: string; mark: string }>

/** Every row sits at its moment, so order reads downwards and time reads across. */
export function Cascade() {
  const rows = toRows(useRecording((state) => state.events))
  const { span, step } = toScale(rows)
  const percent = (time: number) => `${(time / span) * 100}%`
  const lines = Array.from({ length: span / step }, (_, index) => index * step)

  return (
    <section aria-label="What happened" className="flex min-h-0 flex-col bg-panel">
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1 px-5 pt-3 pb-2">
        <h2 className="font-semibold">What happened</h2>
        <ul className="flex gap-4 text-quiet">
          {Object.values(KINDS).map(({ name, mark }) => (
            <li key={name} className="flex items-center gap-2">
              <span aria-hidden className={`${mark} ${name === 'Request' ? 'w-4' : ''}`} />
              {name}
            </li>
          ))}
        </ul>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">
        {rows.length === 0 ? (
          <p className="text-quiet">
            Waiting for your page. If nothing appears, check that your app is running.
          </p>
        ) : (
          <div className="relative">
            <div aria-hidden className="absolute inset-0">
              {lines.map((time) => (
                <div
                  key={time}
                  className="absolute inset-y-0 border-l border-line pl-1.5 text-xs text-quiet tabular-nums"
                  style={{ left: percent(time) }}
                >
                  {formatTime(time)}
                </div>
              ))}
            </div>
            <ol className="relative pt-6">
              {rows.map((row, index) => (
                <CascadeRow key={index} row={row} percent={percent} side={toLabelSide(row, span)} />
              ))}
            </ol>
          </div>
        )}
      </div>
    </section>
  )
}

type CascadeRowProps = {
  row: Row
  percent: (time: number) => string
  side: ReturnType<typeof toLabelSide>
}

function CascadeRow({ row, percent, side }: CascadeRowProps) {
  const { name, text, mark } = KINDS[row.kind]
  const label = (
    <span className={`max-w-[48vw] truncate bg-panel px-1.5 ${text}`} title={row.detail}>
      <span className="sr-only">
        {formatTime(row.start)}, {name}:{' '}
      </span>
      {row.label}
    </span>
  )
  return (
    <li className="flex h-7 items-center">
      <span className="flex shrink-0 justify-end" style={{ width: percent(row.start) }}>
        {side === 'before' && label}
      </span>
      <span
        aria-hidden
        className={`shrink-0 ${mark}`}
        style={row.kind === 'request' ? { width: percent(row.end - row.start) } : undefined}
      />
      {side === 'after' && label}
      {side === 'over' && (
        <span className="absolute flex" style={{ left: `calc(${percent(row.start)} + 1rem)` }}>
          {label}
        </span>
      )}
    </li>
  )
}
