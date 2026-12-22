/** Where the cut sits at rest, on a mark 64 wide. `docs/logo.svg` is the same drawing. */
const REST = 16
const CUT = 8

type LogoProps = {
  /** How far the playback is, from 0 to 1. Undefined when nothing is played back. */
  progress: number | undefined
}

/** A first moment, then the rest. The cut between them is the playhead, so it moves with it. */
export function Logo({ progress }: LogoProps) {
  const cut = progress === undefined ? REST : CUT + progress * (64 - 3 * CUT)
  return (
    <svg viewBox="0 0 64 64" aria-hidden className="size-6 shrink-0">
      <circle cx="32" cy="32" r="32" className="fill-ink" />
      <rect
        width={CUT}
        height="64"
        className="fill-surround"
        style={{ transform: `translateX(${cut.toFixed(2)}px)` }}
      />
    </svg>
  )
}
