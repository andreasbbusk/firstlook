import { type ReactNode, useId } from 'react'
import { quietButton } from './buttons.ts'

type PopoverProps = { label: ReactNode; title: string; disabled?: boolean; children: ReactNode }

/** A panel under its button. The browser closes it on Escape and on a click outside. */
export function Popover({ label, title, disabled, children }: PopoverProps) {
  const id = useId()
  return (
    <>
      <button type="button" popoverTarget={id} disabled={disabled} className={quietButton}>
        {label}
      </button>
      <div
        id={id}
        popover="auto"
        role="dialog"
        aria-label={title}
        className="popover fixed inset-auto top-14 max-md:top-25 right-5 m-0 max-h-[calc(100dvh-5rem)] w-[min(28rem,calc(100vw-2.5rem))] overflow-y-auto rounded-lg bg-panel p-5 leading-relaxed text-ink shadow-xl ring-1 ring-ink/15"
      >
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        {children}
      </div>
    </>
  )
}
