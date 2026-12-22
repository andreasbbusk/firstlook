import { useEffect, useState } from 'react'
import type { Picture } from './stills.ts'
import { useFirstlook } from './store.ts'
import { isTyping } from './views.tsx'

/** Moves through the load at a fraction of its real speed and ends on the live page. */
export function usePlayback(end: number, pictures: Picture[]) {
  const [isPlaying, setIsPlaying] = useState(false)
  const [speed, setSpeed] = useState(0.25)
  const canPlay = useFirstlook((state) => state.finished)

  useEffect(() => {
    if (!isPlaying) return
    let last: number | undefined
    let frame = requestAnimationFrame(function advance(now) {
      const { finished, time, selected, goTo } = useFirstlook.getState()
      const next = (time ?? 0) + (now - (last ?? now)) * speed
      last = now
      if (selected !== null) return setIsPlaying(false)
      if (!finished || time === null || next >= end) {
        goTo(null)
        return setIsPlaying(false)
      }
      goTo(next)
      frame = requestAnimationFrame(advance)
    })
    useFirstlook.setState({ rate: speed })
    return () => {
      cancelAnimationFrame(frame)
      useFirstlook.setState({ rate: 0 })
    }
  }, [isPlaying, speed, end])

  const toggle = () => {
    if (!isPlaying) useFirstlook.getState().goTo(useFirstlook.getState().time ?? 0)
    setIsPlaying(!isPlaying)
  }

  /** To the picture before or after this one. After the last one comes the live page. */
  const step = (direction: -1 | 1) => {
    const { time, goTo } = useFirstlook.getState()
    const now = time ?? Infinity
    const next =
      direction === 1
        ? pictures.find(({ at }) => at > now)
        : (pictures.findLast(({ at }) => at < now) ?? pictures[0])
    setIsPlaying(false)
    goTo(next?.at ?? null)
  }

  useEffect(() => {
    if (!canPlay) return
    const listen = (event: KeyboardEvent) => {
      const { target, key } = event
      const { view, time, goTo, show } = useFirstlook.getState()
      if (document.querySelector(':popover-open') || isTyping(target)) return
      const isControl = target instanceof HTMLElement && target.matches('button, a, summary')
      const hasArrows = target instanceof HTMLInputElement
      if (key === 'Escape') {
        setIsPlaying(false)
        if (time === null) show('overview')
        else goTo(null)
      } else if (view === 'pictures') {
        return
      } else if (key === ' ' && !isControl) {
        event.preventDefault()
        toggle()
      } else if ((key === 'ArrowLeft' || key === 'ArrowRight') && !hasArrows) {
        step(key === 'ArrowLeft' ? -1 : 1)
      }
    }
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  })

  return {
    isPlaying,
    speed,
    setSpeed,
    canPlay,
    pause: () => setIsPlaying(false),
    toggle,
    step,
  }
}
