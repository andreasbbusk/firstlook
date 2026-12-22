import { useEffect } from 'react'
import { CopyButton } from './copy-button.tsx'
import { quietButton } from './buttons.ts'
import { Popover } from './popover.tsx'
import { publishReport, serverOrigin } from './recorder-link.ts'
import type { Recording } from './recording.ts'
import { useFirstlook } from './store.ts'
import { toJson, toMarkdown } from './report.ts'

/** The same findings for a person, a program or an agent. None of them needs firstlook itself. */
export function Share({ recording }: { recording: Recording }) {
  const { finished } = recording
  const load = useFirstlook((state) => state.load)
  const markdown = finished ? toMarkdown(recording) : ''
  const json = finished ? toJson(recording) : ''
  const address = `${serverOrigin}/report.md`

  useEffect(() => {
    if (markdown) publishReport({ markdown, json })
  }, [markdown, json, load])

  return (
    <Popover label="Share" title="Take the findings with you" disabled={!finished}>
      <pre
        tabIndex={0}
        aria-label="The findings as text"
        className="mt-3 max-h-64 overflow-auto rounded-md bg-white/60 p-3 font-sans text-xs whitespace-pre-wrap focus-visible:outline-2 focus-visible:outline-request"
      >
        {markdown}
      </pre>
      <div className="mt-3 flex gap-2">
        <CopyButton text={markdown} label="Copy text" />
        <a href={`${serverOrigin}/report.json`} download="firstlook.json" className={quietButton}>
          Download JSON
        </a>
      </div>
      <p className="mt-4 border-t border-line pt-3">
        While firstlook runs, scripts and coding agents on this computer can read the latest
        findings at{' '}
        <a
          href={address}
          target="_blank"
          className="font-medium underline underline-offset-4 wrap-anywhere"
        >
          {address}
        </a>
      </p>
    </Popover>
  )
}
