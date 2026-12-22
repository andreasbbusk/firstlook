import type { Still } from '../events.ts'
import { StillFrame } from './still-frame.tsx'
import { findStill, SCREEN } from './stills.ts'

const FRAMES = 10

type FilmstripProps = {
  /** Only when there are two, which are then lower to leave room for the rows. */
  label?: string
  stills: Still[]
  firstAt: number
  span: number
}

/** The page itself as a time axis: each frame shows the moment at its left edge. */
export function Filmstrip({ label, stills, firstAt, span }: FilmstripProps) {
  return (
    <div className="relative">
      <div className="grid grid-cols-10 gap-1 max-sm:grid-cols-5">
        {Array.from({ length: FRAMES }, (_, index) => (
          <div
            key={index}
            className={`@container overflow-hidden rounded-md bg-ink/4 ring-1 ring-ink/10 max-sm:even:hidden ${label ? 'aspect-9/4' : 'aspect-8/5'}`}
          >
            {stills.length > 0 && (
              <div
                className="origin-top-left"
                style={{ ...SCREEN, transform: `scale(calc(100cqw / ${SCREEN.width}px))` }}
              >
                <StillFrame html={findStill({ stills, firstAt }, (index / FRAMES) * span)?.html} />
              </div>
            )}
          </div>
        ))}
      </div>
      {label && (
        <p className="absolute bottom-1.5 left-1.5 rounded-full bg-ink px-2 py-0.5 text-xs font-medium text-sheet">
          {label}
        </p>
      )}
    </div>
  )
}
