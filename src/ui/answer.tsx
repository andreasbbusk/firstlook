import { focusAnswer } from './answer-focus.ts'
import { inkButton, quietButton } from './buttons.ts'
import { DelayButton } from './delay-button.tsx'
import { tip } from './hotkeys.ts'
import { type Metric, toMetrics } from './metrics.ts'
import type { Recording } from './recording.ts'
import { toMoment } from './rows.ts'
import { usePick } from './store.ts'
import { summarize } from './summary.ts'
import { findEntrance, findSuspect, isHalfFinished } from './verdict.ts'

/** The numbers, then the answer to what someone looks at now. */
export function Answer({ recording }: { recording: Recording }) {
  const { events, rows, firstAt, finished, heldBack, isEmpty } = recording
  const { reload, goTo, filters, focus } = usePick('reload', 'goTo', 'filters', 'focus')
  const [headline, ...explanation] = summarize(recording, filters, focus)
  const isWhole = !filters.length && !focus && !heldBack
  // Also while the page loads again, or the list below would jump up and back.
  const suspect = isWhole && isHalfFinished(events) ? findSuspect(events) : undefined
  const entrance = isWhole ? findEntrance(events, rows) : undefined
  return (
    <div>
      <Metrics recording={recording} />
      <div
        aria-live="polite"
        className={`mt-5 transition-opacity duration-200 ${finished || isEmpty ? '' : 'opacity-45'}`}
      >
        {headline && (
          <p className="text-lg leading-tight font-bold tracking-[-0.015em] text-balance">
            {headline}
          </p>
        )}
        {explanation.length > 0 && (
          <p className="mt-2 leading-relaxed text-ink/75">{explanation.join(' ')}</p>
        )}
      </div>
      {(suspect || entrance || heldBack) && (
        <div className="mt-4">
          {suspect && <DelayButton url={suspect} isDisabled={!finished} />}
          {entrance && (
            <button
              type="button"
              disabled={!finished}
              className={quietButton}
              onClick={() => {
                goTo(toMoment(entrance, firstAt), rows.indexOf(entrance))
              }}
            >
              Show the animation
            </button>
          )}
          {heldBack && (
            <button
              type="button"
              className={inkButton}
              onClick={() => {
                focusAnswer()
                reload()
              }}
            >
              Load normally
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function Metrics({ recording }: { recording: Recording }) {
  const { rows, firstAt, finished, isEmpty } = recording
  const { goTo, look } = usePick('goTo', 'look')
  const open = ({ row, filter }: Metric) => {
    if (row !== undefined) goTo(toMoment(rows[row]!, firstAt), row)
    else look({ filters: [filter], focus: null })
  }
  return (
    <div
      role="group"
      aria-label="Metrics"
      className={`-mx-2 flex gap-3 transition-opacity duration-200 ${finished || isEmpty ? '' : 'opacity-45'}`}
    >
      {toMetrics(recording).map((metric) => (
        <button
          key={metric.name}
          type="button"
          disabled={!finished || isEmpty || (metric.row === undefined && metric.filter === 'paint')}
          className="flex items-baseline gap-1.5 rounded-lg px-2 py-1 transition-colors duration-150 enabled:cursor-pointer enabled:hover:bg-ink/5"
          {...tip(metric.meaning)}
          onClick={() => open(metric)}
        >
          <span className="text-xs font-medium text-quiet">{metric.name}</span>{' '}
          <span className="font-bold">{metric.value}</span>
        </button>
      ))}
    </div>
  )
}
