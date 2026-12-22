import { type ReactNode, useId } from 'react'

export const quietButton =
  'rounded-md px-3 py-1.5 font-medium ring-1 ring-ink/40 ring-inset hover:bg-ink hover:text-panel focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-request disabled:pointer-events-none disabled:opacity-40'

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
        className="fixed inset-auto top-14 right-5 m-0 max-h-[calc(100dvh-5rem)] w-[min(28rem,calc(100vw-2.5rem))] overflow-y-auto rounded-lg bg-panel p-5 leading-relaxed text-ink shadow-xl ring-1 ring-ink/15"
      >
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        {children}
      </div>
    </>
  )
}
