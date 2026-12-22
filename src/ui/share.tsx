import { Download, Share as ShareIcon } from 'lucide-react'
import { memo, useEffect } from 'react'
import { CopyButton } from './copy-button.tsx'
import { inkButton, quietButton, roundButton } from './buttons.ts'
import { Popover } from './popover.tsx'
import { publishReport, serverOrigin } from './recorder-link.ts'
import type { Recording } from './recording.ts'
import { useFirstlook } from './store.ts'
import { toJson, toMarkdown } from './report.ts'

/** The same findings for a person, a program or an agent. None of them needs firstlook itself. */
export const Share = memo(function Share({ recording }: { recording: Recording }) {
  const { finished, status } = recording
  const load = useFirstlook((state) => state.load)
  const markdown = finished ? toMarkdown(recording) : ''
  const json = finished ? toJson(recording) : ''
  const address = `${serverOrigin}/report.md`

  useEffect(() => {
    if (markdown) publishReport({ markdown, json })
  }, [markdown, json, load])

  return (
    <Popover
      label={
        <>
          <ShareIcon aria-hidden className="size-3.5" />
          <span className="sr-only">Share</span>
        </>
      }
      title="Take the findings with you"
      className={roundButton}
      disabled={recording.isEmpty}
    >
      <pre
        tabIndex={0}
        aria-label="The findings as text"
        className="mt-4 max-h-64 overflow-auto overscroll-contain rounded-xl bg-ink/5 p-4 font-sans text-xs whitespace-pre-wrap"
      >
        {markdown || status}
      </pre>
      <div className="mt-4 flex flex-wrap gap-2">
        <CopyButton text={markdown} label="Copy text" className={inkButton} disabled={!markdown} />
        <a href={`${serverOrigin}/report.json`} download="firstlook.json" className={quietButton}>
          <Download aria-hidden className="size-4" />
          Download JSON
        </a>
      </div>
      <p className="mt-5 text-quiet">
        While firstlook runs, scripts and coding agents on this computer can read the latest
        findings at{' '}
        <a
          href={address}
          target="_blank"
          className="font-medium text-ink underline underline-offset-4 wrap-anywhere"
        >
          {address}
        </a>
      </p>
    </Popover>
  )
})
