import { RotateCw } from 'lucide-react'
import { memo, useState } from 'react'
import { iconButton } from './buttons.ts'
import { toPath } from './paths.ts'
import { usePick } from './store.ts'
import { tip, useKeys } from './hotkeys.ts'
import { Visitor } from './visitor.tsx'

/** Works like the bar in a browser: reload, the address, and who the page thinks you are. */
export const AddressBar = memo(function AddressBar() {
  const { app, asked, visit, finished, reload, open } = usePick(
    'app',
    'asked',
    'visit',
    'finished',
    'reload',
    'open',
  )
  const [turns, setTurns] = useState(0)
  const again = () => {
    setTurns(turns + 1)
    reload()
  }
  useKeys([{ hotkey: 'R', callback: again }])
  return (
    <div className="relative flex h-9 w-full items-center gap-1 rounded-full bg-sheet px-1 has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-request">
      <button
        type="button"
        aria-label="Reload page"
        {...tip('Record it again', 'R')}
        className={iconButton}
        onClick={again}
      >
        <RotateCw
          aria-hidden
          className="size-3.5 transition-transform duration-500 ease-out motion-reduce:transition-none"
          style={{ transform: `rotate(${turns * 360}deg)` }}
        />
      </button>
      <form
        key={asked}
        className={`flex min-w-0 flex-1 items-center transition-opacity duration-150 ${app ? '' : 'opacity-0'}`}
        onSubmit={(event) => {
          event.preventDefault()
          const input = event.currentTarget.elements.namedItem('path') as HTMLInputElement
          const path = toPath(input.value, app)
          if (path) return open(path)
          input.setCustomValidity(`firstlook looks at ${app.replace('http://', '')}.`)
          input.reportValidity()
        }}
      >
        <label htmlFor="path" className="shrink-0 cursor-text pl-1 text-quiet max-sm:sr-only">
          <span className="sr-only">Page to look at on </span>
          {app.replace('http://', '')}
        </label>
        <input
          id="path"
          name="path"
          {...tip('Open another page of your app', 'Enter')}
          defaultValue={asked}
          spellCheck={false}
          autoComplete="off"
          enterKeyHint="go"
          onInput={(event) => event.currentTarget.setCustomValidity('')}
          className="h-8 min-w-0 flex-1 outline-none max-sm:pl-1"
        />
      </form>
      <Visitor />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 overflow-hidden rounded-full"
      >
        <div
          key={visit}
          data-done={finished || undefined}
          className="progress absolute inset-x-0 bottom-0 h-0.5 bg-request"
        />
      </div>
    </div>
  )
})
