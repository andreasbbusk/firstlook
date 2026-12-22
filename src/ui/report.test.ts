import { expect, test } from 'vite-plus/test'
import type { Recording } from './recording.ts'
import { toMarkdown } from './report.ts'

test('never lets a reader take the added second for a slow server', () => {
  const row = { kind: 'request', start: 10, end: 1060, ids: [], detail: '/api', url: '/api' }
  const recording = { path: '/', answer: [], events: [], heldBack: '/api' }
  const rows = [{ ...row, label: '/api took 1.1 s' }]
  const report = toMarkdown({ ...recording, rows } as unknown as Recording)
  expect(report).toContain('firstlook answered `/api` 1.0 s late')
  expect(report).toContain('- 10 ms: /api took 1.1 s, held back on purpose')
})
