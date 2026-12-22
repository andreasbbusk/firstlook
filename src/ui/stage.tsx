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
  const isFull = useFirstlook((state) => state.view === 'page')
  const area = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState({ width: 0, height: 0 })

  // Also right after the view changes, so the page never shows at its old size first.
  useLayoutEffect(() => {
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = area.current!
      setRoom({ width, height })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(area.current!)
    return () => observer.disconnect()
  }, [isFull])

  const screen = isFull ? room : SCREEN
  const scale = Math.min(room.width / screen.width, room.height / screen.height) || 0

  return (
    <div
      ref={area}
      className={`relative min-h-0 overflow-hidden ${isFull ? 'flex-1' : 'aspect-8/5 md:h-full md:max-w-3/5'}`}
    >
      <div
        className={`overflow-hidden bg-white ${isFull ? '' : 'rounded-lg'}`}
        style={{ width: screen.width * scale, height: screen.height * scale }}
      >
        <div
          className="relative origin-top-left"
          style={{ ...screen, transform: isFull ? undefined : `scale(${scale})` }}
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
