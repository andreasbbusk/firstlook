import { useLayoutEffect, useRef, useState } from 'react'
import { toOpenUrl, toVisitorState } from './recorder-link.ts'
import type { Recording } from './recording.ts'
import { StillFrame } from './still-frame.tsx'
import { findStill, SCREEN } from './stills.ts'
import { DELAY, useFirstlook } from './store.ts'

type StageProps = { recording: Recording; time: number | null; ids?: number[] }

/** The page at the chosen moment. The live page stays underneath, so it can still be used. */
export function Stage({ recording, time, ids }: StageProps) {
  const load = useFirstlook((state) => state.load)
  const area = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0)

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect
      setScale(Math.min(width / SCREEN.width, height / SCREEN.height))
    })
    observer.observe(area.current!)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={area} className="relative aspect-8/5 min-h-0 overflow-hidden md:h-full md:max-w-3/5">
      <div
        className="overflow-hidden rounded-lg bg-white"
        style={{ width: SCREEN.width * scale, height: SCREEN.height * scale }}
      >
        <div
          className="relative origin-top-left"
          style={{ ...SCREEN, transform: `scale(${scale})` }}
        >
          <LivePage key={load} />
          {recording.stills.length > 0 && (
            <div className={`absolute inset-0 ${time === null ? 'invisible' : ''}`}>
              <StillFrame html={findStill(recording, time ?? Infinity)?.html} ids={ids} />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/** Keeps the address it was created with: the page itself decides where it goes from there. */
function LivePage() {
  const [{ src, name }] = useState(() => {
    const { asked, visitor, delayed, allowed } = useFirstlook.getState()
    const delay = delayed ? { url: delayed.url, ms: DELAY } : undefined
    return { src: toOpenUrl({ path: asked, visitor, delay, allowed }), name: toVisitorState() }
  })
  return <iframe title="Your page" src={src} name={name} className="size-full bg-white" />
}
