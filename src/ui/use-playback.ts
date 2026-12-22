import { useEffect, useState } from 'react'
import { useKeys } from './keyboard.ts'
import type { Picture } from './stills.ts'
import { useFirstlook } from './store.ts'

/** How long the end of a part stays before it starts over, in milliseconds. */
const REST = 500

/** Moves through the load at a fraction of its real speed and ends on the live page. */
export function usePlayback(canPlay: boolean, end: number, pictures: Picture[]) {
  const isPlaying = useFirstlook((state) => state.playing)
  const [speed, setSpeed] = useState(0.25)

  useEffect(() => {
    if (!isPlaying) return
    let last: number | undefined
    let clock = useFirstlook.getState().time ?? 0
    let frame = requestAnimationFrame(function advance(now) {
      const { finished, time, part, goTo } = useFirstlook.getState()
      if (!finished || time === null) return goTo(null)
      clock += (now - (last ?? now)) * speed
      last = now
      if (!part && clock >= end) return goTo(null)
      if (part && clock >= part.to + REST * speed) clock = part.from
      useFirstlook.setState({ time: part ? Math.min(clock, part.to) : clock })
      frame = requestAnimationFrame(advance)
    })
    useFirstlook.setState({ rate: speed })
    return () => {
      cancelAnimationFrame(frame)
      useFirstlook.setState({ rate: 0 })
    }
  }, [isPlaying, speed, end])

  const pause = () => useFirstlook.setState({ playing: false })
  const toggle = () => {
    const { playing, time, part, selected } = useFirstlook.getState()
    useFirstlook.setState({
      playing: !playing,
      time: time ?? 0,
      // A picked row stays open while its own part plays.
      selected: part ? selected : null,
    })
  }

  /** To the picture before or after this one. After the last one comes the live page. */
  const step = (direction: -1 | 1) => {
    const { time, goTo } = useFirstlook.getState()
    const now = time ?? Infinity
    const next =
      direction === 1
        ? pictures.find(({ at }) => at > now)
        : (pictures.findLast(({ at }) => at < now) ?? pictures[0])
    goTo(next?.at ?? null)
  }

  useKeys((event) => {
    const { target, key } = event
    const { view, time, goTo, show, isPicking, focus, look, toggleTall } = useFirstlook.getState()
    const isControl = target instanceof HTMLElement && target.matches('button, a, summary')
    const hasArrows = target instanceof HTMLInputElement
    if (key === 'Escape') {
      if (isPicking || (focus && time === null)) look({ isPicking: false, focus: null })
      else if (time === null) show('overview')
      else goTo(null)
    } else if (!canPlay || view === 'pictures') {
      return
    } else if (key === 'e') {
      toggleTall()
    } else if (key === 'p') {
      look({ isPicking: !isPicking })
    } else if (key === ' ' && !isControl) {
      event.preventDefault()
      toggle()
    } else if ((key === 'ArrowLeft' || key === 'ArrowRight') && !hasArrows) {
      step(key === 'ArrowLeft' ? -1 : 1)
    }
  })

  return {
    isPlaying,
    speed,
    setSpeed,
    canPlay,
    pause,
    toggle,
    step,
  }
}
