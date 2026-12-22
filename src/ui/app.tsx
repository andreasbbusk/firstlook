import { useState } from 'react'
import { Cascade } from './cascade.tsx'
import { toOpenUrl, toVisitorState } from './recorder-link.ts'
import { DELAY, useFirstlook } from './store.ts'
import { Visitor } from './visitor.tsx'

export function App() {
  const { asked, load, delayed, reload } = useFirstlook()

  return (
    <div className="grid h-dvh grid-rows-[auto_minmax(0,1fr)_minmax(0,26rem)] bg-surround text-sm text-ink">
      <header className="flex items-center gap-3 px-5 py-3">
        <h1 className="mr-2 text-lg font-bold tracking-tight">firstlook</h1>
        <AddressField key={asked} path={asked} />
        <Visitor />
        <button
          type="button"
          className="rounded-md bg-ink px-3.5 py-1.5 font-medium text-panel hover:bg-ink/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-request"
          onClick={reload}
        >
          {delayed ? 'Load normally' : 'Reload page'}
        </button>
      </header>
      <main className="px-5 pb-5">
        <PageCopy key={load} />
      </main>
      <Cascade />
    </div>
  )
}

function AddressField({ path }: { path: string }) {
  return (
    <form
      className="flex-1"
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

/** Keeps the address it was created with: the page itself decides where it goes from there. */
function PageCopy() {
  const [{ src, name }] = useState(() => {
    const { asked, visitor, delayed } = useFirstlook.getState()
    const delay = delayed ? { url: delayed.url, ms: DELAY } : undefined
    return { src: toOpenUrl({ path: asked, visitor, delay }), name: toVisitorState() }
  })
  return <iframe title="Your page" src={src} name={name} className="size-full bg-white" />
}
