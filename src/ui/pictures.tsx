import type { Recording } from './recording.ts'
import { StillFrame } from './still-frame.tsx'
import { SCREEN, toPictures } from './stills.ts'
import { usePick } from './store.ts'
import { formatTime } from './words.ts'

/** How many changes a caption names. */
const LIMIT = 3

/**
 * Every moment the page looked different, side by side. It lies on top of the live page, because a
 * page that is hidden stops drawing and would record nothing.
 */
export function Pictures({ recording }: { recording: Recording }) {
  const { show, goTo } = usePick('show', 'goTo')
  const pictures = toPictures(recording)
  return (
    <section
      aria-label="Pictures"
      className="absolute inset-0 z-10 overflow-y-auto bg-field px-4 pt-3 pb-6"
    >
      {pictures.length === 0 && (
        <div className="max-w-xl">
          <p className="text-2xl font-bold tracking-tight">{recording.answer[0]}</p>
          <p className="mt-2">{recording.answer.slice(1).join(' ')}</p>
        </div>
      )}
      <ol className="grid min-h-full grid-cols-[repeat(auto-fill,minmax(min(24rem,100%),1fr))] content-center gap-x-5 gap-y-10">
        {pictures.map(({ at, duration, changes }) => (
          <li key={at}>
            <button
              type="button"
              className="group block w-full rounded-xl text-left"
              onClick={() => {
                show('page')
                goTo(at)
              }}
            >
              <span
                aria-hidden
                className="@container block overflow-hidden rounded-lg bg-white transition-transform duration-200 ease-out group-active:scale-[0.985]"
                style={{ aspectRatio: SCREEN.width / SCREEN.height }}
              >
                <span
                  className="block origin-top-left"
                  style={{ ...SCREEN, transform: `scale(calc(100cqw / ${SCREEN.width}px))` }}
                >
                  <StillFrame moments={recording} time={at} isLazy />
                </span>
              </span>
              <span className="mt-3 flex items-baseline justify-between gap-3">
                <span className="text-xl leading-none font-bold tracking-tight">
                  {formatTime(at)}
                </span>
                {duration && <span>Stayed for {formatTime(duration)}</span>}
              </span>
              <span className="mt-1.5 block leading-snug">
                {changes.slice(0, LIMIT).map((change) => (
                  <span key={change} className="block truncate">
                    {change}
                  </span>
                ))}
                {changes.length > LIMIT && `and ${changes.length - LIMIT} more`}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  )
}
