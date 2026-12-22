import { useState } from 'react'
import { Cascade } from './cascade.tsx'
import { toCopyUrl } from './recorder-link.ts'
import { DELAY, useFirstlook } from './store.ts'

export function App() {
  const { path, load, delayed, loadNormally } = useFirstlook()

  return (
    <div className="grid h-dvh grid-rows-[auto_minmax(0,1fr)_minmax(0,26rem)] bg-surround text-sm text-ink">
      <header className="flex items-center gap-5 px-5 py-3">
        <h1 className="text-lg font-bold tracking-tight">firstlook</h1>
        <AddressField key={path} path={path} />
        <button
          type="button"
          className="rounded-md bg-ink px-3.5 py-1.5 font-medium text-panel hover:bg-ink/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-request"
          onClick={loadNormally}
        >
          {delayed ? 'Load normally' : 'Reload page'}
        </button>
      </header>
      <main className="px-5 pb-5">
        <PageCopy key={load} delayedUrl={delayed?.url} />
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
function PageCopy({ delayedUrl }: { delayedUrl?: string }) {
  const [src] = useState(() =>
    toCopyUrl({
      path: useFirstlook.getState().path,
      delay: delayedUrl ? { url: delayedUrl, ms: DELAY } : undefined,
    }),
  )
  return <iframe title="Your page" src={src} className="size-full bg-white" />
}
