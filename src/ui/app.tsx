import { AddressBar } from './address-bar.tsx'
import { Details } from './details.tsx'
import { Logo } from './logo.tsx'
import { Pictures } from './pictures.tsx'
import { Player } from './player.tsx'
import { useRecording } from './recording.ts'
import { Share } from './share.tsx'
import { Stage } from './stage.tsx'
import { usePick } from './store.ts'
import { Tooltip } from './tooltip.tsx'
import { Views } from './views.tsx'

export function App() {
  const recording = useRecording()
  const { view, finished, time, selected, playing } = usePick(
    'view',
    'finished',
    'time',
    'selected',
    'playing',
  )
  // Nothing is outlined while it plays, because the outline would cover what moves.
  const ids = finished && !playing ? recording.rows[selected ?? -1]?.ids : undefined

  return (
    <div className="flex h-dvh flex-col bg-field text-sm text-ink">
      <header className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 px-4 py-2 max-md:grid-cols-[1fr_auto]">
        <h1 className="flex items-center gap-2 text-lg font-bold tracking-tight">
          <Logo progress={time === null ? undefined : time / recording.span} />
          <span className="max-xl:sr-only">firstlook</span>
        </h1>
        <div className="mx-auto w-full max-w-lg max-md:order-last max-md:col-span-2">
          <AddressBar />
        </div>
        <div className="flex items-center justify-end gap-2">
          <Views />
          <Share recording={recording} />
        </div>
      </header>
      <main
        className={`relative flex min-h-0 flex-1 ${view === 'page' ? '' : 'gap-8 px-4 pt-1 pb-3 max-md:flex-col max-md:gap-4'}`}
      >
        <Stage recording={recording} time={time} ids={ids} />
        {view === 'overview' && <Details recording={recording} />}
        {view === 'pictures' && <Pictures recording={recording} />}
      </main>
      <Player recording={recording} time={time} />
      <Tooltip />
    </div>
  )
}
