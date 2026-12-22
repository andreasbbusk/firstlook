import { useEffect, useRef, useState } from 'react'
import type { DrawMessage } from '../events.ts'
import { stillUrl } from './recorder-link.ts'

const NONE: number[] = []

type StillFrameProps = {
  /** Empty while the screen was still blank. */
  html?: string
  /** What to outline. Pass the same array while nothing changes. */
  ids?: number[]
  /** Waits until it is almost in view. For long lists of moments. */
  isLazy?: boolean
}

/** A moment of the page, drawn by the browser from its own HTML. It fills its parent. */
export function StillFrame({ html = '', ids = NONE, isLazy }: StillFrameProps) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [isReady, setIsReady] = useState(false)

  useEffect(() => {
    const listen = ({ source }: MessageEvent) => {
      if (source === frame.current?.contentWindow) setIsReady(true)
    }
    window.addEventListener('message', listen)
    return () => window.removeEventListener('message', listen)
  }, [])

  useEffect(() => {
    if (!isReady) return
    const message: DrawMessage = { source: 'firstlook', type: 'draw', html, ids }
    frame.current?.contentWindow?.postMessage(message, new URL(stillUrl).origin)
  }, [isReady, html, ids])

  return (
    <iframe
      ref={frame}
      title="A moment of your page"
      src={stillUrl}
      tabIndex={-1}
      loading={isLazy ? 'lazy' : undefined}
      className={`pointer-events-none size-full bg-white transition-opacity duration-300 ease-out ${isReady ? '' : 'opacity-0'}`}
    />
  )
}
