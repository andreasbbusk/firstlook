import { type RefObject, useEffect, useEffectEvent } from 'react'
import type { Row } from './rows.ts'
import { type Range, useFirstlook } from './store.ts'

/** Closer than this there is nothing more to see, in milliseconds. */
const CLOSEST = 20

/** Keeps the length and moves it inside the load. All of the load is no zoom. */
export function fit(from: number, length: number, span: number): Range | null {
  const size = Math.max(CLOSEST, length)
  if (size >= span) return null
  const start = Math.min(Math.max(0, from), span - size)
  return { from: start, to: start + size }
}

/** The row with some room around it, so what came right before it is there too. */
export function toRowRange({ start, end, moves }: Row, span: number) {
  const from = start - (moves?.delay ?? 0)
  const room = Math.max(40, (end - from) * 0.25)
  return fit(from - room, end - from + 2 * room, span)
}

/** Pinching, or the wheel with Ctrl or Cmd, zooms where the pointer is. Scrolling sideways moves along. */
export function useZoomWheel(
  area: RefObject<HTMLElement | null>,
  axis: RefObject<HTMLElement | null>,
  span: number,
  isOff: boolean,
) {
  const turn = useEffectEvent((event: WheelEvent) => {
    if (isOff) return
    const { zoom, zoomTo } = useFirstlook.getState()
    const { from, to } = zoom ?? { from: 0, to: span }
    const length = to - from
    const { left, width } = axis.current!.getBoundingClientRect()
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault()
      const place = Math.min(1, Math.max(0, (event.clientX - left) / width))
      // A wheel turns in large steps, and a pinch in small ones.
      const next = length * Math.exp(Math.max(-30, Math.min(30, event.deltaY)) * 0.01)
      zoomTo(fit(from + (length - Math.max(CLOSEST, next)) * place, next, span))
    } else if (zoom && Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
      event.preventDefault()
      zoomTo(fit(from + (event.deltaX / width) * length, length, span))
    }
  })
  useEffect(() => {
    const element = area.current!
    const listen = (event: WheelEvent) => turn(event)
    // React listens passively, and then the browser would zoom the whole interface.
    element.addEventListener('wheel', listen, { passive: false })
    return () => element.removeEventListener('wheel', listen)
  }, [area])
}
