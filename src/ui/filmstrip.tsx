import type { Still } from '../events.ts'
import { StillFrame } from './still-frame.tsx'
import { findStill, SCREEN } from './stills.ts'

const FRAMES = 10

type FilmstripProps = { label?: string; stills: Still[]; firstAt: number; span: number }

/** The page itself as a time axis: each frame shows the moment at its left edge. */
export function Filmstrip({ label, stills, firstAt, span }: FilmstripProps) {
  return (
    <div className="@container relative">
      <div className="grid grid-cols-10 gap-px">
        {Array.from({ length: FRAMES }, (_, index) => (
          <div key={index} className="h-[6.2cqw] min-h-12 overflow-hidden bg-white/40">
            {stills.length > 0 && (
              <div
                className="origin-top-left"
                style={{ ...SCREEN, transform: `scale(calc(10cqw / ${SCREEN.width}px))` }}
              >
                <StillFrame html={findStill({ stills, firstAt }, (index / FRAMES) * span)?.html} />
              </div>
            )}
          </div>
        ))}
      </div>
      {label && (
        <p className="absolute bottom-0 left-0 bg-ink px-1.5 py-0.5 text-xs font-medium text-panel">
          {label}
        </p>
      )}
    </div>
  )
}
