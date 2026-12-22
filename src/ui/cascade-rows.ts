import type { PageEvent } from '../events.ts'
import { describeMove, formatTime, list, nameThing } from './words.ts'

export type Row = {
  kind: PageEvent['kind']
  start: number
  end: number
  label: string
  /** Where a developer finds it in the page. */
  detail: string
}

/** One row per thing that happened. Elements that appeared in the same instant share a row. */
export function toRows(events: PageEvent[]): Row[] {
  const rows: Row[] = []
  const groups = new Map<number, { row: Row; names: string[]; selectors: string[] }>()

  for (const event of events) {
    const base = { start: event.at, end: event.at }
    if (event.kind === 'request') {
      const outcome = event.status >= 400 ? `failed with ${event.status} after` : 'took'
      rows.push({
        ...base,
        kind: 'request',
        end: event.at + event.duration,
        label: `${event.url} ${outcome} ${formatTime(event.duration)}`,
        detail: event.url,
      })
    } else if (event.kind === 'shift') {
      const detail = event.moved.map(({ selector }) => selector).join(', ')
      rows.push({ ...base, kind: 'shift', label: describeMove(event), detail })
    } else {
      let group = groups.get(event.at)
      if (!group) {
        group = { row: { ...base, kind: 'shown', label: '', detail: '' }, names: [], selectors: [] }
        groups.set(event.at, group)
        rows.push(group.row)
      }
      group.names.push(nameThing(event.thing))
      group.selectors.push(event.thing.selector)
      group.row.label = list(group.names)
      group.row.detail = group.selectors.join(', ')
    }
  }
  return rows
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
