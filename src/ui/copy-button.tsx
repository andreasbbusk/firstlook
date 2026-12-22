import { useState } from 'react'
import { quietButton } from './buttons.ts'

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState('')
  return (
    <button
      type="button"
      className={quietButton}
      onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(text))}
    >
      {copied === text ? 'Copied' : label}
    </button>
  )
}
