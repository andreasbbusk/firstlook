import { useState } from 'react'
import { Cascade } from './cascade.tsx'
import { copyOrigin } from './recorder-link.ts'

export function App() {
  const [load, setLoad] = useState(0)

  return (
    <div className="grid h-dvh grid-rows-[auto_minmax(0,1fr)_minmax(0,24rem)] bg-surround text-sm text-ink">
      <header className="flex items-center justify-between px-5 py-3">
        <h1 className="text-lg font-bold tracking-tight">firstlook</h1>
        <button
          type="button"
          className="rounded-md bg-ink px-3.5 py-1.5 font-medium text-panel hover:bg-ink/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-request"
          onClick={() => setLoad(load + 1)}
        >
          Reload page
        </button>
      </header>
      <main className="px-5 pb-5">
        <iframe key={load} title="Your page" src={copyOrigin} className="size-full bg-white" />
      </main>
      <Cascade />
    </div>
  )
}
