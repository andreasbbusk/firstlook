import { useState } from 'react'
import { CopyButton } from './copy-button.tsx'
import { Details } from './details.tsx'
import { useRecording } from './recording.ts'
import { toMarkdown } from './report.ts'
import { Stage } from './stage.tsx'
import { useFirstlook } from './store.ts'
import { Timeline, toMoment } from './timeline.tsx'
import { Visitor } from './visitor.tsx'

export function App() {
  const recording = useRecording()
  const { asked, delayed, finished, time, selected, reload } = useFirstlook()
  /** The row under the pointer or keyboard focus. It wins until the user moves on. */
  const [peeked, setPeeked] = useState<number | null>(null)

  const row = finished ? recording.rows[peeked ?? selected ?? -1] : undefined
  const moment = row ? toMoment(row, recording.firstAt) : time

  return (
    <div className="grid h-dvh grid-rows-[auto_minmax(0,1fr)_minmax(0,46dvh)] bg-surround text-sm text-ink">
      <header className="flex flex-wrap items-center gap-3 px-5 py-3">
        <h1 className="mr-2 text-lg font-bold tracking-tight">firstlook</h1>
        <AddressField key={asked} path={asked} />
        <Visitor />
        {finished && <CopyButton text={toMarkdown(recording)} label="Copy report" />}
        <button
          type="button"
          className="rounded-md bg-ink px-3.5 py-1.5 font-medium text-panel hover:bg-ink/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-request"
          onClick={reload}
        >
          {delayed ? 'Load normally' : 'Reload page'}
        </button>
      </header>
      <main className="grid min-h-0 grid-cols-[minmax(0,1fr)_minmax(17rem,24rem)] gap-5 px-5 pb-4">
        <Stage recording={recording} time={moment} ids={row?.ids} />
        <Details recording={recording} row={row} />
      </main>
      <Timeline recording={recording} time={moment} onPeek={setPeeked} />
    </div>
  )
}

function AddressField({ path }: { path: string }) {
  return (
    <form
      className="mr-auto min-w-32 flex-1"
      onSubmit={(event) => {
        event.preventDefault()
        const input = (new FormData(event.currentTarget).get('path') as string).trim()
        useFirstlook.getState().open(`/${input.replace(/^\/+/, '')}`)
      }}
    >
      <input
        name="path"
        aria-label="Page to look at"
        title="Type a page in your app and press Enter"
        defaultValue={path}
        spellCheck={false}
        autoComplete="off"
        className="w-full max-w-md rounded-md bg-panel px-3 py-1.5 focus-visible:outline-2 focus-visible:outline-request"
      />
    </form>
  )
}
