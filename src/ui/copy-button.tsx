import { Check, Copy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { quietButton } from './buttons.ts'

type CopyButtonProps = {
  text: string
  label: string
  className?: string
  disabled?: boolean
  isIcon?: boolean
}

export function CopyButton({
  text,
  label,
  className = quietButton,
  disabled,
  isIcon,
}: CopyButtonProps) {
  /** When it was copied last, so copying again starts the wait over. */
  const [copiedAt, setCopiedAt] = useState(0)
  const isCopied = copiedAt > 0
  useEffect(() => {
    if (!isCopied) return
    const timer = setTimeout(() => setCopiedAt(0), 2000)
    return () => clearTimeout(timer)
  }, [isCopied, copiedAt])

  const swap = 'size-4 transition-[scale,opacity,filter] duration-200 ease-out'
  const away = 'scale-75 opacity-0 blur-[2px] motion-reduce:scale-100'
  return (
    <button
      type="button"
      disabled={disabled}
      className={className}
      onClick={() => navigator.clipboard.writeText(text).then(() => setCopiedAt(Date.now()))}
    >
      <span aria-hidden className="grid *:[grid-area:1/1]">
        <Copy className={`${swap} ${isCopied ? away : ''}`} />
        <Check className={`${swap} ${isCopied ? '' : away}`} />
      </span>
      {/* Both labels keep their place, so the button next to this one does not move. */}
      <span aria-live="polite" className={isIcon ? 'sr-only' : 'grid *:[grid-area:1/1]'}>
        <span className={isCopied ? 'invisible' : ''}>{label}</span>
        <span className={isCopied ? '' : 'invisible'}>Copied</span>
      </span>
    </button>
  )
}
