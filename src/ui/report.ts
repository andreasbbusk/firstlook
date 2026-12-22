import type { PageEvent } from '../events.ts'
import type { Row } from './cascade-rows.ts'
import { formatTime } from './words.ts'

type Recording = { path: string; verdict: string[]; rows: Row[]; events: PageEvent[] }

/** The recording as Markdown, to paste into an issue or hand to a coding agent. */
export function toReport({ path, verdict, rows, events }: Recording) {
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
    verdict.join(' '),
    'Recorded by firstlook on a dev server. Times count from when the page started loading.',
    `## What happened\n\n${timeline.join('\n')}`,
    ...(reads.length ? [`## Read from browser storage\n\n${reads.join('\n')}`] : []),
  ].join('\n\n')
}
