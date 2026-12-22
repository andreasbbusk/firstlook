import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { DrawMessage, StillMessage } from '../events.ts'
import type { Focus } from './filter.ts'
import { nameThing } from './words.ts'
import { stillUrl } from './recorder-link.ts'
import { findStill, type Moments } from './stills.ts'

const NONE: number[] = []

type StillFrameProps = {
  moments: Moments
  time: number
  /** How fast time passes while it plays. 0 stands still. */
  rate?: number
  /** What to outline. Pass the same array while nothing changes. */
  ids?: number[]
  /** Waits until it is almost in view. For long lists of moments. */
  isLazy?: boolean
  /** Lets someone pick an element in it. */
  onPick?: (focus: Focus) => void
}

/** A moment of the page, drawn by the browser from its own HTML. It fills its parent. */
export function StillFrame({
  moments,
  time,
  rate = 0,
  ids = NONE,
  isLazy,
  onPick,
}: StillFrameProps) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [isReady, setIsReady] = useState(false)
  const still = findStill(moments, time)
  const { motions } = moments

  const pick = useEffectEvent((focus: Focus) => onPick?.(focus))
  useEffect(() => {
    const listen = ({ source, data }: MessageEvent<StillMessage>) => {
      if (source !== frame.current?.contentWindow) return
      if (data.type === 'ready') return setIsReady(true)
      // The click took the keyboard into the page, where our keys don't work.
      frame.current?.blur()
      pick({ ids: data.ids, name: nameThing(data) })
    }
    window.addEventListener('message', listen)
    return () => window.removeEventListener('message', listen)
  }, [])

  useEffect(() => {
    if (isReady) post(frame.current, { source: 'firstlook', type: 'draw', still, motions })
  }, [isReady, still, motions])

  // Runs after the one above, because a new still starts at its beginning.
  useEffect(() => {
    if (isReady) post(frame.current, { source: 'firstlook', type: 'seek', time, rate, ids })
  }, [isReady, still, motions, time, rate, ids])

  const isPicking = onPick !== undefined
  useEffect(() => {
    if (isReady) post(frame.current, { source: 'firstlook', type: 'pick', isPicking })
  }, [isReady, isPicking])

  return (
    <iframe
      ref={frame}
      title="A moment of your page"
      src={stillUrl}
      tabIndex={-1}
      loading={isLazy ? 'lazy' : undefined}
      className={`${isPicking ? '' : 'pointer-events-none'} size-full bg-white transition-opacity duration-200 ease-out ${isReady ? '' : 'opacity-0'}`}
    />
  )
}

function post(frame: HTMLIFrameElement | null, message: DrawMessage) {
  frame?.contentWindow?.postMessage(message, new URL(stillUrl).origin)
}
