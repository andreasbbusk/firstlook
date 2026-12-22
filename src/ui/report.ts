import type { PageEvent } from '../events.ts'
import { describeMoves } from './moves.ts'
import { explain } from './explain.ts'
import { describePart } from './lcp.ts'
import type { Filter } from './filter.ts'
import { toMetrics } from './metrics.ts'
import type { Recording } from './recording.ts'
import { describeRow, type Row } from './rows.ts'
import { DELAY } from './store.ts'
import { summarize } from './summary.ts'
import { formatTime } from './words.ts'

const TRACKS: Filter[] = ['network', 'paint', 'animation', 'shift']

/** The recording as Markdown, to paste into an issue or hand to a coding agent. */
export function toMarkdown(recording: Recording, origin: string, open?: Row) {
  const { path, answer, rows, events, heldBack } = recording
  const parts = rows.find(({ kind }) => kind === 'main')?.parts
  const timeline = rows.map((row) => {
    const { start, detail, url, effect, normalStart } = row
    const where = detail && !url ? ` (\`${detail}\`)` : ''
    const how = row.moves
      ? `. ${describeMoves(row.moves)
          .map((fact) => fact.join(': '))
          .join('; ')}`
      : ''
    let change = effect === 'late' ? `, normally at ${formatTime(normalStart ?? 0)}` : ''
    if (url && url === heldBack) change = ', delayed on purpose'
    return `- ${formatTime(start)}: ${describeRow(row)}${where}${how}${change}`
  })
  const reads = events
    .filter((event) => event.kind === 'read')
    .map(({ at, storage, key }) => `- ${formatTime(at)}: \`${key}\` from ${storage}Storage`)

  return [
    `# How ${path} loads`,
    // Someone who asks for help means what they have in front of them.
    ...(open ? [describeOpen(open, recording)] : []),
    answer.join(' '),
    toMetrics(recording)
      .map(({ name, value }) => `${name}: ${value}`)
      .join(', '),
    ...(parts?.length
      ? [`LCP is ${parts.map((part) => `${part.name} ${describePart(part)}`).join('; ')}.`]
      : []),
    ...(heldBack || recording.isEmpty
      ? []
      : [TRACKS.map((track) => `- ${summarize(recording, [track], null).join(' ')}`).join('\n')]),
    'Recorded by firstlook on a dev server. Times count from when the page started loading.',
    // Without this, a reader takes the added second for a slow server.
    ...(heldBack
      ? [
          `To see what waits for it, firstlook answered \`${heldBack}\` ${formatTime(DELAY)} late. It is not that slow by itself.`,
        ]
      : []),
    `To see what a change does, run \`curl -s ${origin}/record\`. It records again and answers with the new report. The firstlook tab has to be visible.`,
    `## What happened\n\n${timeline.join('\n')}`,
    ...(reads.length ? [`## Read from browser storage\n\n${reads.join('\n')}`] : []),
  ].join('\n\n')
}

function describeOpen(row: Row, recording: Recording) {
  const { notes: all, facts } = explain(row, recording)
  // The answer to the whole load follows, and is often the same.
  const notes = all.filter((note) => !recording.answer.includes(note))
  return [
    `The user has this open: ${describeRow(row)}, at ${formatTime(row.start)}.`,
    ...(notes.length ? [notes.join(' ')] : []),
    facts.map((fact) => `- ${fact.join(': ')}`).join('\n'),
  ].join('\n\n')
}

/** The same for programs, with every event as it was recorded. */
export function toJson({ path, answer, events, motions, heldBack }: Recording) {
  return JSON.stringify(
    {
      page: path,
      answer,
      heldBack,
      events: events satisfies PageEvent[],
      motions: motions.flatMap(({ look, thing, name }) => (look ? [{ name, thing, ...look }] : [])),
    },
    null,
    2,
  )
}
