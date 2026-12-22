import { memo, useEffect } from 'react'
import { quietButton } from './buttons.ts'
import { CopyButton } from './copy-button.tsx'
import { publishReport, serverOrigin } from './recorder-link.ts'
import type { Recording } from './recording.ts'
import type { Row } from './rows.ts'
import { toJson, toMarkdown } from './report.ts'
import { useFirstlook } from './store.ts'

/** Gives the findings to a coding agent: copied by hand, or read from `/report.md`. */
export const Handoff = memo(function Handoff({
  recording,
  row,
}: {
  recording: Recording
  row?: Row
}) {
  const { finished } = recording
  const load = useFirstlook((state) => state.load)
  const markdown = finished ? toMarkdown(recording, serverOrigin, row) : ''
  const json = finished ? toJson(recording) : ''

  useEffect(() => {
    if (markdown) publishReport({ markdown, json })
  }, [markdown, json, load])

  return (
    <CopyButton
      text={markdown}
      label="Copy for agent"
      className={quietButton}
      disabled={!markdown}
    />
  )
})
