import { useEffect, useRef } from 'react'

/** Long enough to pass over a button without waking its tip, in milliseconds. */
const DELAY = 350
/** After one tip was open, the next one comes at once for this long. */
const GRACE = 300
/** Between the tip and its control, and between the tip and the edge of the window. */
const GAP = 8

/** What a control does, for anyone who points at it, with the key that does the same. */
export const tip = (text: string, key?: { label: string; shortcut: string }) => ({
  'data-tip': text,
  'aria-description': text,
  'data-key': key?.label,
  'aria-keyshortcuts': key?.shortcut,
})

/** The one tip on screen. It lies above everything, so the page and rounded bars can't cut it off. */
export function Tooltip() {
  const panel = useRef<HTMLDivElement>(null)

  // It writes to the page itself, because pointing at something must not render the whole interface.
  useEffect(() => {
    const element = panel.current!
    const [text, key] = element.children as unknown as [HTMLElement, HTMLElement]
    const stop = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    let owner: HTMLElement | null = null
    let closedAt = -Infinity

    const open = (control: HTMLElement, isInstant: boolean) => {
      if (!control.isConnected) return
      text.textContent = control.dataset.tip!
      key.textContent = control.dataset.key ?? ''
      key.hidden = !control.dataset.key
      element.toggleAttribute('data-instant', isInstant)
      element.showPopover()
      const box = control.getBoundingClientRect()
      const { offsetWidth: width, offsetHeight: height } = element
      const middle = box.x + box.width / 2
      const isBelow = box.bottom + GAP + height < innerHeight
      const left = Math.max(GAP, Math.min(innerWidth - width - GAP, middle - width / 2))
      element.style.left = `${left}px`
      element.style.top = `${isBelow ? box.bottom + GAP : box.y - GAP - height}px`
      element.style.transformOrigin = `${middle - left}px ${isBelow ? '0' : '100%'}`
    }
    const close = () => {
      clearTimeout(timer)
      owner = null
      if (!element.matches(':popover-open')) return
      closedAt = performance.now()
      element.hidePopover()
    }
    const find = (target: EventTarget | null) =>
      target instanceof Element ? target.closest<HTMLElement>('[data-tip]') : null
    const listen = <Name extends keyof DocumentEventMap>(
      name: Name,
      react: (event: DocumentEventMap[Name]) => void,
    ) => document.addEventListener(name, react, { capture: true, signal: stop.signal })

    listen('pointerover', ({ target, pointerType }) => {
      const control = find(target)
      if (control === owner || pointerType === 'touch') return
      close()
      owner = control
      if (!control) return
      const isInstant = performance.now() - closedAt < GRACE
      if (isInstant) open(control, true)
      else timer = setTimeout(open, DELAY, control, false)
    })
    listen('focusin', ({ target }) => {
      if (!(target instanceof Element) || !target.matches(':focus-visible')) return
      close()
      owner = find(target)
      if (owner && !target.matches('input:not([type="radio"])')) open(owner, true)
    })
    listen('focusout', close)
    // Whoever presses it knows what it does, and it may do something else afterwards.
    listen('pointerdown', () => {
      const pressed = owner
      close()
      closedAt = -Infinity
      owner = pressed
    })
    listen('keydown', close)
    listen('wheel', close)
    // The pointer went into the user's page, or out of the window.
    listen('pointerout', ({ relatedTarget }) => {
      if (!relatedTarget || relatedTarget instanceof HTMLIFrameElement) close()
    })
    return () => {
      close()
      stop.abort()
    }
  }, [])

  return (
    <div
      ref={panel}
      popover="manual"
      role="tooltip"
      className="tooltip pointer-events-none fixed inset-auto m-0 max-w-64 items-center gap-2 overflow-visible rounded-[10px] bg-ink px-2.5 py-1.5 text-xs font-medium text-sheet"
    >
      <span />
      <kbd className="-mr-1 rounded-[4px] bg-sheet/18 px-1.5 font-sans" />
    </div>
  )
}
