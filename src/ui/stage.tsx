import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Logo } from './logo.tsx'
import { isWanted } from './filter.ts'
import { settle, toOpenUrl, toVisitorState } from './recorder-link.ts'
import type { Recording } from './recording.ts'
import { toMoment } from './rows.ts'
import { StillFrame } from './still-frame.tsx'
import { SCREEN } from './stills.ts'
import { DELAY, useFirstlook } from './store.ts'

type StageProps = { recording: Recording; time: number | null; ids?: number[] }

/** The page at the chosen moment. The live page stays underneath, so it can still be used. */
export function Stage({ recording, time, ids }: StageProps) {
  const load = useFirstlook((state) => state.load)
  const rate = useFirstlook((state) => state.rate)
  const isFull = useFirstlook((state) => state.view === 'page')
  const isWarmUp = useFirstlook((state) => state.isWarmUp && !state.finished)
  const isPicking = useFirstlook((state) => state.isPicking)
  const look = useFirstlook((state) => state.look)
  const goTo = useFirstlook((state) => state.goTo)
  // Paint asks what came in the HTML and what JavaScript added, and the page itself shows that best.
  const isTinting = useFirstlook(
    ({ filters, selected, finished }) =>
      finished && selected === null && filters.length === 1 && filters[0] === 'paint',
  )
  const { events } = recording
  const added = useMemo(
    () =>
      events.flatMap((event) =>
        event.kind === 'shown' && !event.isFromHtml ? [event.thing.id] : [],
      ),
    [events],
  )
  const tinted = isTinting && added.length ? added : undefined
  const isLive = time === null && !isPicking && !tinted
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
      className={`relative z-10 min-h-0 ${isFull ? 'flex-1' : `aspect-8/5 md:h-full md:shrink-0 md:max-w-[calc(100%-24rem)]`}`}
    >
      <div
        className={`overflow-hidden bg-white ${isFull ? '' : 'rounded-lg'}`}
        style={{ width: screen.width * scale, height: screen.height * scale }}
      >
        <div
          className="relative origin-top-left"
          style={{ ...screen, transform: isFull ? undefined : `scale(${scale})` }}
        >
          {/* It rests while a moment covers it. Only then, or it would stop drawing what we record. */}
          <div className={`size-full ${isLive ? '' : 'invisible'}`}>
            <LivePage key={load} load={load} />
          </div>
          {recording.stills.length > 0 && (
            <div className={`absolute inset-0 ${isLive ? 'invisible' : ''}`}>
              <StillFrame
                moments={recording}
                time={time ?? recording.span}
                rate={rate}
                ids={ids}
                tinted={tinted}
                onPick={
                  isPicking
                    ? (focus) => {
                        // A filter could hide the very thing someone points at.
                        look({ focus, filters: [], isPicking: false })
                        const all = recording.rows.filter((row) => isWanted(row, [], focus))
                        const own = all.filter(({ ids: some }) => some.includes(focus.ids[0]!))
                        // What happened to the element itself comes before what it lies in.
                        const [row, ...others] = own.length ? own : all
                        if (row && !others.length) {
                          goTo(toMoment(row, recording.firstAt), recording.rows.indexOf(row))
                        }
                      }
                    : undefined
                }
              />
            </div>
          )}
        </div>
      </div>
      {/* Nobody should watch a page load twice. It stays on screen below, or it would not draw. */}
      <div
        aria-hidden={!isWarmUp}
        className={`absolute inset-0 grid place-items-center bg-sheet ${isFull ? '' : 'rounded-lg'} ${isWarmUp ? '' : 'invisible opacity-0 transition-[opacity,visibility] duration-200 ease-out'}`}
      >
        <div className="scale-200 opacity-15">
          <div className={isWarmUp ? 'recording' : ''}>
            <Logo progress={undefined} />
          </div>
        </div>
      </div>
    </div>
  )
}

/** Keeps the address it was created with: the page itself decides where it goes from there. */
function LivePage({ load }: { load: number }) {
  const [{ src, name }] = useState(() => {
    const { asked, port, visitor, holding, allowed } = useFirstlook.getState()
    const delay = holding ? { url: holding, ms: DELAY } : undefined
    return {
      src: toOpenUrl({ path: asked, port, visitor, delay, allowed }),
      name: toVisitorState(),
    }
  })
  const finished = useFirstlook((state) => state.finished)
  useEffect(() => {
    if (finished) return
    const timer = setInterval(() => void settle(load, true), 1000)
    return () => clearInterval(timer)
  }, [load, finished])
  return (
    <iframe
      title="Your page"
      src={src}
      name={name}
      className="size-full bg-white"
      onLoad={() => void settle(load)}
    />
  )
}
