import { type ReactNode, useEffect, useId, useRef } from 'react'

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
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)

  // A click in the user's page never reaches this document. All it notices is that focus went there.
  useEffect(() => {
    const listen = () => {
      if (document.activeElement instanceof HTMLIFrameElement) panel.current?.hidePopover()
    }
    window.addEventListener('blur', listen)
    return () => window.removeEventListener('blur', listen)
  }, [])

  return (
    <>
      <button
        ref={button}
        type="button"
        popoverTarget={id}
        disabled={disabled}
        className={`${className} [&:has(+:popover-open)]:bg-ink/14`}
      >
        {label}
      </button>
      <div
        ref={panel}
        id={id}
        popover="auto"
        role="dialog"
        aria-label={title}
        className="popover fixed m-0 mt-2 max-h-[calc(100dvh-6rem)] w-[min(25rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl bg-sheet p-5 leading-relaxed text-ink shadow-[0_24px_60px_-12px_rgb(23_21_15/0.4)]"
        onBeforeToggle={() => {
          // Their right edges line up, so this is the middle of the button.
          panel.current!.style.transformOrigin = `calc(100% - ${button.current!.offsetWidth / 2}px) 0`
        }}
      >
        <h2 className="text-lg font-bold tracking-tight">{title}</h2>
        {children}
      </div>
    </>
  )
}
