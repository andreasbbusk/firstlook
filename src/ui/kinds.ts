import type { Row } from './rows.ts'

const VISIBLE = { name: 'Visible', text: 'text-visible', mark: 'size-2 bg-visible' }

/** Each kind has its own shape as well as its own colour. */
export const KINDS: Record<Row['kind'], { name: string; text: string; mark: string }> = {
  request: { name: 'Request', text: 'text-request', mark: 'h-2 min-w-1 rounded-xs bg-request' },
  shown: { name: 'Appeared', text: 'text-shown', mark: 'size-2 rounded-full bg-shown' },
  first: VISIBLE,
  main: VISIBLE,
  motion: { name: 'Motion', text: 'text-motion', mark: 'h-1.5 min-w-1 rounded-full bg-motion' },
  shift: { name: 'Moved', text: 'text-shift', mark: 'size-2 rotate-45 bg-shift' },
}
