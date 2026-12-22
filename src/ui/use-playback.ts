import { useEffect, useState } from 'react'
import { useFirstlook } from './store.ts'

/** Moves through the load at a fraction of its real speed and ends on the live page. */
export function usePlayback(end: number) {
  const [isPlaying, setIsPlaying] = useState(false)
  const [speed, setSpeed] = useState(0.25)
  const canPlay = useFirstlook((state) => state.finished)

  useEffect(() => {
    if (!isPlaying) return
    let last: number | undefined
    let frame = requestAnimationFrame(function advance(now) {
      const { finished, time, goTo } = useFirstlook.getState()
      const next = (time ?? 0) + (now - (last ?? now)) * speed
      last = now
      if (!finished || time === null || next >= end) {
        goTo(null)
        return setIsPlaying(false)
      }
      goTo(next)
      frame = requestAnimationFrame(advance)
    })
    return () => cancelAnimationFrame(frame)
  }, [isPlaying, speed, end])

  const toggle = () => {
    if (!isPlaying) useFirstlook.getState().goTo(useFirstlook.getState().time ?? 0)
    setIsPlaying(!isPlaying)
  }

  useEffect(() => {
    if (!canPlay) return
    const listen = (event: KeyboardEvent) => {
      const { target } = event
      const isTyping =
        target instanceof HTMLElement &&
        target.matches('button, a, select, summary, textarea, pre, input:not([type="range"])')
      if (event.key === 'Escape' && !document.querySelector(':popover-open')) {
        setIsPlaying(false)
        useFirstlook.getState().goTo(null)
      } else if (event.key === ' ' && !isTyping) {
        event.preventDefault()
        toggle()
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
  }
}
