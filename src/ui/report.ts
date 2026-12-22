import type { PageEvent } from '../events.ts'
import type { Recording } from './recording.ts'
import { formatTime } from './words.ts'

/** The recording as Markdown, to paste into an issue or hand to a coding agent. */
export function toMarkdown({ path, answer, rows, events }: Recording) {
  const timeline = rows.map(({ kind, start, label, detail, url, effect, normalStart }) => {
    const where = detail && !url ? ` (\`${detail}\`)` : ''
    const change = effect === 'late' ? `, normally at ${formatTime(normalStart ?? 0)}` : ''
    const verb = kind === 'shown' ? 'Appeared: ' : ''
    return `- ${formatTime(start)}: ${verb}${label}${where}${change}`
  })
  const reads = events
    .filter((event) => event.kind === 'read')
    .map(({ at, storage, key }) => `- ${formatTime(at)}: \`${key}\` from ${storage}Storage`)

  return [
    `# How ${path} loads`,
    answer.join(' '),
    'Recorded by firstlook on a dev server. Times count from when the page started loading.',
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
