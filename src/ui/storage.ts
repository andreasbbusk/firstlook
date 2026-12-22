import type { BrowserStorage } from '../events.ts'

/** Runs in the console of the app's own tab, the only place that can read this. */
export const READ_STORAGE = 'copy(JSON.stringify({ local: localStorage, session: sessionStorage }))'

export function parseStorage(text: string): BrowserStorage | null {
  try {
    const { local, session } = JSON.parse(text) as Partial<BrowserStorage>
    return isTexts(local) && isTexts(session) ? { local, session } : null
  } catch {
    return null
  }
}

const isTexts = (value: unknown): value is Record<string, string> =>
  typeof value === 'object' &&
  value !== null &&
  Object.values(value).every((one) => typeof one === 'string')
