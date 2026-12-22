import { type ReactNode, useId } from 'react'

type PopoverProps = {
  label: ReactNode
  title: string
  className: string
  disabled?: boolean
  children: ReactNode
}

/** A panel under its button. The browser closes it on Escape and on a click outside. */
export function Popover({ label, title, className, disabled, children }: PopoverProps) {
  const id = useId()
  return (
    <>
      <button type="button" popoverTarget={id} disabled={disabled} className={className}>
        {label}
      </button>
      <div
        id={id}
        popover="auto"
        role="dialog"
        aria-label={title}
        className="popover fixed m-0 mt-2 max-h-[calc(100dvh-6rem)] w-[min(25rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl bg-sheet p-5 leading-relaxed text-ink shadow-[0_24px_60px_-12px_rgb(23_21_15/0.4)]"
      >
        <h2 className="text-lg font-bold tracking-tight">{title}</h2>
        {children}
      </div>
    </>
  )
}
