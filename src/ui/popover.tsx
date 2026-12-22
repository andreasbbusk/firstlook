import { type ReactNode, useEffect, useId, useRef } from 'react'

type PopoverProps = {
  label: ReactNode
  title: string
  className: string
  disabled?: boolean
  /** Lines up with the left edge of its button instead of the right one. */
  isAtStart?: boolean
  onOpen?: () => void
  children: ReactNode
}

/** A panel under its button. The browser closes it on Escape and on a click outside. */
export function Popover({
  label,
  title,
  className,
  disabled,
  isAtStart = false,
  onOpen,
  children,
}: PopoverProps) {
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
        data-at-start={isAtStart || undefined}
        className="popover fixed m-0 mt-2 max-h-[calc(100dvh-6rem)] w-[min(25rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl bg-sheet p-5 leading-relaxed text-ink shadow-[0_24px_60px_-12px_rgb(23_21_15/0.4)]"
        onBeforeToggle={(event) => {
          if (event.newState === 'open') onOpen?.()
          // One of their edges lines up, so this is the middle of the button.
          const middle = `${button.current!.offsetWidth / 2}px`
          panel.current!.style.transformOrigin = `${isAtStart ? middle : `calc(100% - ${middle})`} 0`
        }}
      >
        <h2 className="text-lg font-bold tracking-tight">{title}</h2>
        {children}
      </div>
    </>
  )
}
