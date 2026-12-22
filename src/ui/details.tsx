import { memo } from 'react'
import { ANSWER } from './answer-focus.ts'
import { Answer } from './answer.tsx'
import { Moment } from './moment.tsx'
import type { Recording } from './recording.ts'
import { usePick } from './store.ts'

/** Next to the page: the answer, or the row someone picked in the timeline. */
export const Details = memo(function Details({ recording }: { recording: Recording }) {
  const { selected } = usePick('selected')
  const row = recording.rows[selected ?? -1]
  return (
    <aside
      id={ANSWER}
      tabIndex={-1}
      aria-label="Explanation"
      className="-mx-2 outline-none min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain px-2 pt-1 leading-normal text-pretty"
    >
      {row ? <Moment recording={recording} row={row} /> : <Answer recording={recording} />}
    </aside>
  )
})
