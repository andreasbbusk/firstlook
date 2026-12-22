import type { Compared, Effect } from './compare.ts'
import type { PageEvent } from '../events.ts'
import type { Part } from './lcp.ts'
import type { Moves } from './moves.ts'
import { describeMove, formatTime, list, nameThing, nameUrl, NOTHING_YET } from './words.ts'

type ScriptFile = Extract<PageEvent, { kind: 'script' }>

export type Row = {
  kind: 'request' | 'script' | 'shown' | 'shift' | 'first' | 'main' | 'motion'
  start: number
  end: number
  /** What developers and DevTools call it. */
  term: string
  /** What it is about. */
  label: string
  /** Its size, in the unit that fits: how long, how far or how it failed. */
  outcome?: string
  /** Where a developer finds it in the page. */
  detail: string
  /** What to point out on the page. */
  ids: number[]
  /** Only for requests: the address to delay. */
  url?: string
  /** Only for requests: the method, if firstlook stopped it. */
  blocked?: string
  /** Only for what appeared: whether the server sent it. */
  isFromHtml?: boolean
  /** Only for layout shifts: what it adds to CLS. */
  score?: number
  /** Only for motion: how it moved. */
  moves?: Moves
  /** Only for LCP: what it waited for. */
  parts?: Part[]
  /** Only for scripts. */
  files?: ScriptFile[]
  effect?: Effect
  normalStart?: number
}

/** One row per thing that happened. Elements that appeared in the same instant share a row. */
export function toRows(events: (Omit<Compared, 'effect'> & { effect?: Effect })[]): Row[] {
  const rows: Row[] = []
  const groups = new Map<string, { row: Row; names: string[]; selectors: string[] }>()

  for (const { event, effect, normalAt } of events) {
    const base = { start: event.at, end: event.at, effect, normalStart: normalAt, ids: [] }
    if (event.kind === 'first') {
      rows.push({
        ...base,
        kind: 'first',
        term: 'FCP',
        label: 'First contentful paint',
        detail: '',
      })
    } else if (event.kind === 'main') {
      const { id, selector } = event.thing
      const label = nameThing(event.thing)
      rows.push({ ...base, kind: 'main', term: 'LCP', label, detail: selector, ids: [id] })
    } else if (event.kind === 'request') {
      const outcome = event.status >= 400 ? `${event.status} after ` : ''
      rows.push({
        ...base,
        kind: 'request',
        term: 'Fetch',
        end: event.at + event.duration,
        label: nameUrl(event.url),
        outcome: event.blocked ? 'blocked' : `${outcome}${formatTime(event.duration)}`,
        detail: event.url,
        url: event.url,
        blocked: event.blocked,
      })
    } else if (event.kind === 'shift') {
      const detail = event.moved.map(({ selector }) => selector).join(', ')
      const ids = event.moved.map(({ id }) => id)
      const [label, outcome] = describeMove(event)
      rows.push({
        ...base,
        kind: 'shift',
        term: 'Shift',
        label,
        outcome,
        detail,
        ids,
        score: event.score,
      })
    } else if (event.kind === 'shown' && nameThing(event.thing) !== NOTHING_YET) {
      const { isFromHtml } = event
      const key = `${event.at} ${effect} ${isFromHtml}`
      let group = groups.get(key)
      if (!group) {
        group = {
          row: {
            ...base,
            kind: 'shown',
            term: isFromHtml ? 'HTML' : 'JS',
            label: '',
            detail: '',
            ids: [],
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
      group.row.detail = group.selectors.join(', ')
    }
  }
  return rows
}

/** A page loads one script after another. Files that follow each other this quickly are one load. */
const TOGETHER = 50

/** A dev server sends hundreds of files, which would bury everything else. */
export function toScriptRows(events: PageEvent[]): Row[] {
  const groups: { end: number; files: ScriptFile[] }[] = []
  for (const file of events) {
    if (file.kind !== 'script') continue
    const end = file.at + file.duration
    const last = groups.at(-1)
    if (last && file.at - last.end <= TOGETHER) {
      last.files.push(file)
      last.end = Math.max(last.end, end)
    } else groups.push({ end, files: [file] })
  }
  return groups.map(({ end, files }) => {
    const [{ at: start, url }] = files as [ScriptFile]
    return {
      kind: 'script',
      term: 'Script',
      start,
      end,
      label: files.length > 1 ? `${files.length} files` : toFileName(url),
      outcome: formatTime(end - start),
      detail: '',
      ids: [],
      files,
    }
  })
}

/** Without the folders, and without the version a dev server puts behind it. */
export const toFileName = (url: string) => url.split('?')[0]!.split('/').at(-1) || url

/** One line that needs no legend. */
export const describeRow = ({ term, label, outcome }: Row) =>
  `${term} ${label}${outcome ? `, ${outcome}` : ''}`

/** When people can first see a row: something can be in the page before the browser draws it. */
const toSeen = ({ start }: Row, firstAt: number) => Math.max(start, firstAt)

/** When to look at a row. What moves shows itself halfway: many things start invisible. */
export const toMoment = (row: Row, firstAt: number) =>
  Math.max(toSeen(row, firstAt), row.kind === 'motion' ? (row.start + row.end) / 2 : 0)

/** The gap between gridlines, so that at most eight fit. */
export const toStep = (length: number) =>
  [5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find((size) => length / size <= 8) ?? 10_000

/** A round time span that fits every row, with the gap between its gridlines. */
export function toScale(rows: Row[]) {
  const last = Math.max(100, ...rows.map(({ end }) => end))
  const step = toStep(last)
  return { step, span: Math.ceil(last / step) * step }
}

/**
 * The same row in another recording, or -1. After a change in the code more or fewer elements can
 * share a row, or another API moves them, so then the first thing it is about decides.
 */
export function findSame(rows: Row[], { term, label }: Row) {
  const [first = label] = label.split(/, | and | on \d/)
  const isAlike = (row: Row) => row.label.startsWith(first)
  const tests = [
    (row: Row) => row.term === term && row.label === label,
    (row: Row) => row.term === term && isAlike(row),
    (row: Row) => row.moves !== undefined && isAlike(row),
    // A page has one of these, whatever it is about now.
    (row: Row) => row.term === term && (row.kind === 'main' || row.kind === 'script'),
  ]
  return tests.map((test) => rows.findIndex(test)).find((index) => index >= 0) ?? -1
}
