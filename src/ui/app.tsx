import { useLayoutEffect, useState } from 'react'
import { AddressBar } from './address-bar.tsx'
import { Details } from './details.tsx'
import { Logo } from './logo.tsx'
import { Pictures } from './pictures.tsx'
import { Player } from './player.tsx'
import { useRecording } from './recording.ts'
import { findSame, type Row, toMoment } from './rows.ts'
import { Share } from './share.tsx'
import { Stage } from './stage.tsx'
import { usePick } from './store.ts'
import { Tooltip } from './tooltip.tsx'
import { Views } from './views.tsx'

export function App() {
  const recording = useRecording()
  const { view, finished, time, selected, playing, isReturning, goTo } = usePick(
    'view',
    'finished',
    'time',
    'selected',
    'playing',
    'isReturning',
    'goTo',
  )
  // Nothing is outlined while it plays, because the outline would cover what moves.
  const row = recording.rows[selected ?? -1]
  const ids = finished && !playing ? row?.ids : undefined

  // Someone changes the code, records again, and wants to see the same thing.
  const [kept, setKept] = useState<Row>()
  if (row && row !== kept) setKept(row)
  useLayoutEffect(() => {
    if (!finished || !isReturning || !kept) return
    const { rows, firstAt } = recording
    const index = findSame(rows, kept)
    if (index >= 0) goTo(toMoment(rows[index]!, firstAt), index)
  }, [finished, isReturning, kept, recording, goTo])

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
        {view === 'overview' && (
          <Details
            recording={recording}
            row={row ?? (isReturning && !finished ? kept : undefined)}
          />
        )}
        {view === 'pictures' && <Pictures recording={recording} />}
      </main>
      <Player recording={recording} time={time} />
      <Tooltip />
    </div>
  )
}
