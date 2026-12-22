import { useEffect, useState } from 'react'
import { isWanted } from './filter.ts'
import { useKeys } from './hotkeys.ts'
import type { Recording } from './recording.ts'
import { toMoment } from './rows.ts'
import type { Picture } from './stills.ts'
import { useFirstlook } from './store.ts'

/** How long the end of a part stays before it starts over, in milliseconds. */
const REST = 500

/** Moves through the load at a fraction of its real speed and ends on the live page. */
export function usePlayback(
  { rows, firstAt, heldBack }: Pick<Recording, 'rows' | 'firstAt' | 'heldBack'>,
  canPlay: boolean,
  end: number,
  pictures: Picture[],
) {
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

  /** To the row before or after the open one, out of those someone wants to see. */
  const stepRow = (direction: -1 | 1) => {
    const { selected, filters, focus, goTo } = useFirstlook.getState()
    const wanted = rows.flatMap((row, index) => (isWanted(row, filters, focus) ? [index] : []))
    const next =
      selected === null
        ? wanted.at(direction === 1 ? 0 : -1)
        : direction === 1
          ? wanted.find((index) => index > selected)
          : wanted.findLast((index) => index < selected)
    if (next !== undefined) goTo(toMoment(rows[next]!, firstAt), next)
  }

  /** Space plays what is open, if that moves. The Play button always plays the page. */
  const toggleOpen = () => {
    const { selected, playing, part, playPart } = useFirstlook.getState()
    const row = rows[selected ?? -1]
    if (!playing && !part && row?.moves && row.end > row.start) {
      playPart(Math.max(row.start, firstAt), row.end)
    } else toggle()
  }

  /** One step back each time: from what was opened last to what was there first. */
  const goBack = () => {
    const { time, focus, filters, view, isPicking, isOpen, goTo, look, show } =
      useFirstlook.getState()
    if (isPicking) look({ isPicking: false })
    else if (time !== null) goTo(null)
    else if (view !== 'overview') show('overview')
    else if (focus) look({ focus: null })
    else if (filters.length) look({ filters: [] })
    else if (isOpen) look({ isOpen: false })
  }

  const isOff = useFirstlook((state) => !canPlay || state.view === 'pictures')
  const hasRows = useFirstlook(
    ({ view, isTall, isOpen, filters, focus }) =>
      isTall || (view === 'overview' && isOpen && Boolean(filters.length || focus || heldBack)),
  )
  useKeys([
    { hotkey: 'Escape', callback: goBack },
    { hotkey: 'Space', callback: toggleOpen, isOff },
    { hotkey: 'ArrowLeft', callback: () => step(-1), isOff, isRepeating: true },
    { hotkey: 'ArrowRight', callback: () => step(1), isOff, isRepeating: true },
    { hotkey: 'ArrowUp', callback: () => stepRow(-1), isOff: isOff || !hasRows, isRepeating: true },
    {
      hotkey: 'ArrowDown',
      callback: () => stepRow(1),
      isOff: isOff || !hasRows,
      isRepeating: true,
    },
  ])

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
