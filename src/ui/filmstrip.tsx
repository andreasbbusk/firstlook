import { memo } from 'react'
import { StillFrame } from './still-frame.tsx'
import { type Moments, SCREEN } from './stills.ts'

const FRAMES = 10

type FilmstripProps = {
  /** Only when there are two, which are then lower to leave room for the page. */
  label?: string
  moments: Moments
  span: number
}

/** The page itself as a time axis: each frame shows the moment at its left edge. */
export const Filmstrip = memo(function Filmstrip({ label, moments, span }: FilmstripProps) {
  return (
    <div className="relative">
      <div className="grid grid-cols-10 gap-px bg-line max-sm:grid-cols-5">
        {Array.from({ length: FRAMES }, (_, index) => (
          <div
            key={index}
            className={`@container overflow-hidden bg-sheet max-sm:even:hidden ${label ? 'aspect-5/2' : 'aspect-2/1'}`}
          >
            {moments.stills.length > 0 && (
              <div
                className="origin-top-left"
                style={{ ...SCREEN, transform: `scale(calc(100cqw / ${SCREEN.width}px))` }}
              >
                <StillFrame moments={moments} time={(index / FRAMES) * span} />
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
})
