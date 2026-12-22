import type { PageEvent } from '../events.ts'
import type { Recording } from './recording.ts'
import { describeRow } from './rows.ts'
import { DELAY } from './store.ts'
import { formatTime } from './words.ts'

/** The recording as Markdown, to paste into an issue or hand to a coding agent. */
export function toMarkdown({ path, answer, rows, events, heldBack }: Recording) {
  const timeline = rows.map((row) => {
    const { start, detail, url, effect, normalStart } = row
    const where = detail && !url ? ` (\`${detail}\`)` : ''
    let change = effect === 'late' ? `, normally at ${formatTime(normalStart ?? 0)}` : ''
    if (url && url === heldBack) change = ', held back on purpose'
    return `- ${formatTime(start)}: ${describeRow(row)}${where}${change}`
  })
  const reads = events
    .filter((event) => event.kind === 'read')
    .map(({ at, storage, key }) => `- ${formatTime(at)}: \`${key}\` from ${storage}Storage`)

  return [
    `# How ${path} loads`,
    answer.join(' '),
    'Recorded by firstlook on a dev server. Times count from when the page started loading.',
    // Without this, a reader takes the added second for a slow server.
    ...(heldBack
      ? [
          `To see what waits for it, firstlook answered \`${heldBack}\` ${formatTime(DELAY)} late. It is not that slow by itself.`,
        ]
      : []),
    `## What happened\n\n${timeline.join('\n')}`,
    ...(reads.length ? [`## Read from browser storage\n\n${reads.join('\n')}`] : []),
  ].join('\n\n')
}

/** The same for programs, with every event as it was recorded. */
export function toJson({ path, answer, events, heldBack }: Recording) {
  return JSON.stringify(
    { page: path, answer, heldBack, events: events satisfies PageEvent[] },
    null,
    2,
  )
}
