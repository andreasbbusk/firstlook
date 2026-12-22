import { RotateCw } from 'lucide-react'
import { memo, useState } from 'react'
import { AppPicker } from './app-picker.tsx'
import { iconButton } from './buttons.ts'
import { toAddress } from './paths.ts'
import { ownPort } from './recorder-link.ts'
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
    <div className="relative flex h-9 w-full items-center gap-1 rounded-full bg-sheet px-1 has-[#path:focus-visible]:outline-2 has-[#path:focus-visible]:outline-request">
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
      {app && <AppPicker />}
      <form
        key={asked}
        className={`flex min-w-0 flex-1 items-center transition-opacity duration-150 ${app ? '' : 'opacity-0'}`}
        onSubmit={(event) => {
          event.preventDefault()
          const input = event.currentTarget.elements.namedItem('path') as HTMLInputElement
          const address = toAddress(input.value, app, ownPort)
          if (address) {
            input.value = address.path
            return open(address.path, address.port)
          }
          input.setCustomValidity('Only apps on this machine, like localhost:3000/account.')
          input.reportValidity()
        }}
      >
        <label htmlFor="path" className="sr-only">
          Page to look at
        </label>
        <input
          id="path"
          name="path"
          {...tip('Open another page, or paste an address', 'Enter')}
          defaultValue={asked}
          spellCheck={false}
          autoComplete="off"
          enterKeyHint="go"
          onInput={(event) => event.currentTarget.setCustomValidity('')}
          className="h-8 min-w-0 flex-1 pl-1 outline-none"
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
