import type { PageEvent } from '../events.ts'

export type Row = {
  kind: PageEvent['kind']
  start: number
  end: number
  label: string
}

/** One row per thing that happened. Elements that appeared in the same instant share a row. */
export function toRows(events: PageEvent[]): Row[] {
  const rows: Row[] = []
  const shownAt = new Map<number, string[]>()

  for (const event of events) {
    if (event.kind === 'request') {
      const outcome = event.status >= 400 ? `failed with ${event.status} after` : 'took'
      rows.push({
        kind: 'request',
        start: event.at,
        end: event.at + event.duration,
        label: `${event.url} ${outcome} ${Math.round(event.duration)} ms`,
      })
    } else if (event.kind === 'shift') {
      const moved = [...new Set(event.targets)].join(', ')
      rows.push({
        kind: 'shift',
        start: event.at,
        end: event.at,
        label: `${moved || 'Layout'} moved`,
      })
    } else {
      const name = event.text || event.target
      const names = shownAt.get(event.at)
      if (names) names.push(name)
      else {
        const list = [name]
        shownAt.set(event.at, list)
        rows.push({ kind: 'shown', start: event.at, end: event.at, label: '' })
      }
    }
  }

  return rows.map((row) =>
    row.kind === 'shown' ? { ...row, label: summarise(shownAt.get(row.start) ?? []) } : row,
  )
}

function summarise(names: string[]) {
  const rest = names.length - 2
  return names.slice(0, 2).join(', ') + (rest > 0 ? ` and ${rest} more` : '')
}

/** A round time span that fits every row, with the gap between its gridlines. */
export function toScale(rows: Row[]) {
  const last = Math.max(100, ...rows.map(({ end }) => end))
  const step = [20, 50, 100, 200, 500, 1000, 2000, 5000].find((size) => last / size <= 8) ?? 10_000
  return { step, span: Math.ceil(last / step) * step }
}

/** Where a row's label has most room. A bar that fills the width carries its label on top. */
export function toLabelSide({ start, end }: Row, span: number) {
  const before = start
  const after = span - end
  if (Math.max(before, after) < span / 4) return 'over'
  return before > after ? 'before' : 'after'
}
