import { memo } from 'react'
import { ANSWER } from './answer-focus.ts'
import { Answer } from './answer.tsx'
import { Moment } from './moment.tsx'
import type { Recording } from './recording.ts'
import type { Row } from './rows.ts'

type DetailsProps = {
  recording: Recording
  /** The open row. While the page loads again, that of the last load. */
  row?: Row
}

/** Next to the page: the answer, or the row someone picked in the timeline. */
export const Details = memo(function Details({ recording, row }: DetailsProps) {
  return (
    <aside
      id={ANSWER}
      tabIndex={-1}
      aria-label="Explanation"
      className="-mx-2 outline-none min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain px-2 pt-1 leading-normal text-pretty"
    >
      {row ? (
        <div
          inert={!recording.finished}
          className={`transition-opacity duration-200 ${recording.finished ? '' : 'opacity-45'}`}
        >
          <Moment recording={recording} row={row} />
        </div>
      ) : (
        <Answer recording={recording} />
      )}
    </aside>
  )
})
