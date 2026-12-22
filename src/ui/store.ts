import { create } from 'zustand'
import type { PageEvent, RecorderMessage } from '../events.ts'

type Recording = {
  events: PageEvent[]
  receive: (message: RecorderMessage) => void
}

export const useRecording = create<Recording>((set) => ({
  events: [],
  receive: (message) =>
    set(({ events }) =>
      message.type === 'start'
        ? { events: [] }
        : // The browser reports requests when they finish, so they can arrive out of order.
          { events: [...events, ...message.events].toSorted((a, b) => a.at - b.at) },
    ),
}))
