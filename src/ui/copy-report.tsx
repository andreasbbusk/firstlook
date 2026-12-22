import { useState } from 'react'

export function CopyReport({ report }: { report: string }) {
  const [copied, setCopied] = useState('')

  return (
    <button
      type="button"
      title="Copy what happened as text, for an issue or a coding agent"
      className="shrink-0 rounded-md px-3 py-1.5 font-medium ring-1 ring-ink/40 ring-inset hover:bg-ink hover:text-panel focus-visible:outline-2 focus-visible:outline-request"
      onClick={() => navigator.clipboard.writeText(report).then(() => setCopied(report))}
    >
      {copied === report ? 'Copied' : 'Copy report'}
    </button>
  )
}
