import { Check, Copy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { quietButton } from './buttons.ts'

type CopyButtonProps = { text: string; label: string; className?: string }

export function CopyButton({ text, label, className = quietButton }: CopyButtonProps) {
  const [isCopied, setIsCopied] = useState(false)
  useEffect(() => {
    if (!isCopied) return
    const timer = setTimeout(() => setIsCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [isCopied])

  const swap = 'size-4 transition-[transform,opacity,filter] duration-200 ease-out'
  const away = 'scale-75 opacity-0 blur-[2px]'
  return (
    <button
      type="button"
      className={className}
      onClick={() => navigator.clipboard.writeText(text).then(() => setIsCopied(true))}
    >
      <span aria-hidden className="grid *:[grid-area:1/1]">
        <Copy className={`${swap} ${isCopied ? away : ''}`} />
        <Check className={`${swap} ${isCopied ? '' : away}`} />
      </span>
      <span aria-live="polite">{isCopied ? 'Copied' : label}</span>
    </button>
  )
}
