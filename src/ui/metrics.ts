import type { Filter } from './filter.ts'
import type { Recording } from './recording.ts'
import { toCls } from './summary.ts'
import { formatScore, formatTime } from './words.ts'

export type Metric = {
  name: string
  meaning: string
  value: string
  /** Where to see it: its row, if it has a single moment, and its track. */
  row?: number
  filter: Filter
}

/** The numbers every other tool shows too, so people know where they are. */
export function toMetrics({ rows, events }: Pick<Recording, 'rows' | 'events'>): Metric[] {
  const find = (kind: 'first' | 'main') => {
    const row = rows.findIndex((one) => one.kind === kind)
    return row < 0 ? { value: '–' } : { value: formatTime(rows[row]!.start), row }
  }
  return [
    { name: 'FCP', meaning: 'First contentful paint', filter: 'paint', ...find('first') },
    { name: 'LCP', meaning: 'Largest contentful paint', filter: 'paint', ...find('main') },
    {
      name: 'CLS',
      meaning: 'Cumulative layout shift',
      value: events.length ? formatScore(toCls(events)) : '–',
      filter: 'shift',
    },
  ]
}
