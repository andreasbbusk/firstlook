import type { Compared, Effect } from './compare.ts'
import { describeMove, formatTime, list, nameThing, nameUrl, NOTHING_YET } from './words.ts'

export type Row = {
  kind: 'request' | 'shown' | 'shift' | 'first' | 'main'
  start: number
  end: number
  /** What it is about. */
  label: string
  /** What happened to it. */
  outcome?: string
  /** Where a developer finds it in the page. */
  detail: string
  /** What to point out on the page. */
  ids: number[]
  /** Only for requests: the address to delay. */
  url?: string
  /** Only for requests: the method, if firstlook stopped it. */
  blocked?: string
  /** Only for what appeared: it was in the page while the screen was still blank. */
  isUnseen?: boolean
  /** Only for what appeared: whether the server sent it. */
  isFromHtml?: boolean
  effect?: Effect
  normalStart?: number
}

/** One row per thing that happened. Elements that appeared in the same instant share a row. */
export function toRows(events: (Omit<Compared, 'effect'> & { effect?: Effect })[]): Row[] {
  const rows: Row[] = []
  const firstAt = events.find(({ event }) => event.kind === 'first')?.event.at ?? 0
  const groups = new Map<string, { row: Row; names: string[]; selectors: string[] }>()

  for (const { event, effect, normalAt } of events) {
    const base = { start: event.at, end: event.at, effect, normalStart: normalAt, ids: [] }
    if (event.kind === 'first') {
      rows.push({ ...base, kind: 'first', label: 'First thing on screen', detail: '' })
    } else if (event.kind === 'main') {
      const { id, selector } = event.thing
      const label = `Main content: ${nameThing(event.thing)}`
      rows.push({ ...base, kind: 'main', label, detail: selector, ids: [id] })
    } else if (event.kind === 'request') {
      const outcome = event.status >= 400 ? `failed with ${event.status} after` : 'took'
      rows.push({
        ...base,
        kind: 'request',
        end: event.at + event.duration,
        label: nameUrl(event.url),
        outcome: event.blocked ? 'was blocked' : `${outcome} ${formatTime(event.duration)}`,
        detail: event.url,
        url: event.url,
        blocked: event.blocked,
      })
    } else if (event.kind === 'shift') {
      const detail = event.moved.map(({ selector }) => selector).join(', ')
      const ids = event.moved.map(({ id }) => id)
      const [label, outcome] = describeMove(event)
      rows.push({ ...base, kind: 'shift', label, outcome, detail, ids })
    } else if (event.kind === 'shown' && nameThing(event.thing) !== NOTHING_YET) {
      const { isFromHtml } = event
      const key = `${event.at} ${effect} ${isFromHtml}`
      let group = groups.get(key)
      if (!group) {
        group = {
          row: {
            ...base,
            kind: 'shown',
            label: '',
            detail: '',
            ids: [],
            isUnseen: event.at < firstAt,
            isFromHtml,
          },
          names: [],
          selectors: [],
        }
        groups.set(key, group)
        rows.push(group.row)
      }
      group.row.ids.push(event.thing.id)
      group.names.push(nameThing(event.thing))
      group.selectors.push(event.thing.selector)
      group.row.label = list(group.names)
      group.row.outcome = 'appeared'
      if (group.row.isUnseen) {
        const were = new Set(group.names).size > 1 ? 'were' : 'was'
        group.row.outcome = isFromHtml ? 'arrived' : `${were} added`
      }
      group.row.detail = group.selectors.join(', ')
    }
  }
  return rows
}

/** What happened, as a sentence that needs no legend. */
export const describeRow = ({ label, outcome }: Row) => (outcome ? `${label} ${outcome}` : label)

/** When to look at a row: something can be in the page before the browser draws it. */
export const toMoment = ({ start }: Row, firstAt: number) => Math.max(start, firstAt)

/** A round time span that fits every row, with the gap between its gridlines. */
export function toScale(rows: Row[]) {
  const last = Math.max(100, ...rows.map(({ end }) => end))
  const step = [20, 50, 100, 200, 500, 1000, 2000, 5000].find((size) => last / size <= 8) ?? 10_000
  return { step, span: Math.ceil(last / step) * step }
}

/** Which of three lines a request goes on, so requests at the same time stay apart. */
export function toLines(rows: Row[]) {
  const ends = [0, 0, 0]
  return rows.map(({ kind, start, end }) => {
    if (kind !== 'request') return 0
    const free = ends.findIndex((busyUntil) => busyUntil <= start)
    const line = free < 0 ? ends.indexOf(Math.min(...ends)) : free
    ends[line] = end
    return line
  })
}

/** The last thing people could see happen at this moment, or -1. */
export function findCurrent(rows: Row[], firstAt: number, time: number) {
  let current = -1
  rows.forEach((row, index) => {
    const isBefore = row.kind !== 'request' && toMoment(row, firstAt) <= time
    if (isBefore && row.start >= (rows[current]?.start ?? 0)) current = index
  })
  return current
}
