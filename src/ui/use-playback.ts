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

  return {
    isPlaying,
    speed,
    setSpeed,
    canPlay,
    pause: () => setIsPlaying(false),
    toggle: () => {
      if (!isPlaying) useFirstlook.getState().goTo(useFirstlook.getState().time ?? 0)
      setIsPlaying(!isPlaying)
    },
  }
}
