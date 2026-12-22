import type { Row } from './rows.ts'

const VISIBLE = { text: 'text-shown', mark: 'size-2 bg-shown' }

/** Each kind has its own shape as well as its own colour. */
export const KINDS: Record<Row['kind'], { text: string; mark: string }> = {
  request: { text: 'text-request', mark: 'h-2 min-w-1 rounded-xs bg-request' },
  script: { text: 'text-request', mark: 'h-2 min-w-1 rounded-xs bg-request/40' },
  shown: { text: 'text-shown', mark: 'size-2 rounded-full bg-shown' },
  first: VISIBLE,
  main: VISIBLE,
  motion: { text: 'text-motion', mark: 'h-1.5 min-w-1 rounded-full bg-motion' },
  shift: { text: 'text-shift', mark: 'size-2 rotate-45 bg-shift' },
}
