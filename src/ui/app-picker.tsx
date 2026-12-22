import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import type { RunningApp } from '../events.ts'
import { barButton, inkButton } from './buttons.ts'
import { toAddress } from './paths.ts'
import { Popover } from './popover.tsx'
import { findApps, ownPort } from './recorder-link.ts'
import { usePick } from './store.ts'

/** Chooses which app on this machine to look at: one that runs now, or any port. */
export function AppPicker() {
  const { app, open } = usePick('app', 'open')
  const [apps, setApps] = useState<RunningApp[]>()
  const host = app.replace('http://', '')
  const current = Number(host.split(':')[1])

  const choose = (port: number, element: Element) => {
    element.closest<HTMLElement>('[popover]')?.hidePopover()
    // Another app has other pages.
    if (port !== current) open('/', port)
  }

  return (
    <Popover
      label={
        <>
          {host}
          <ChevronDown aria-hidden className="size-3.5" />
        </>
      }
      title="Which app?"
      className={barButton}
      isAtStart
      onOpen={() => void findApps().then(setApps)}
    >
      {apps && !apps.length && (
        <p className="mt-2 text-quiet">No running apps found. Type the port instead.</p>
      )}
      <ul className="-mx-2 mt-3">
        {apps?.map(({ port, name, folder }) => (
          <li key={port}>
            <button
              type="button"
              aria-current={port === current || undefined}
              className="grid w-full cursor-pointer grid-cols-[3.5rem_minmax(0,1fr)] rounded-lg px-2 py-1.5 text-left leading-snug hover:bg-ink/4 aria-[current]:bg-signal/25"
              onClick={(event) => choose(port, event.currentTarget)}
            >
              <span className="font-medium tabular-nums">{port}</span>
              <span className="truncate font-medium">{name}</span>
              {/* The end of a path tells two copies of a project apart, so it may wrap. */}
              <span className="col-start-2 text-xs wrap-anywhere text-quiet">{folder}</span>
            </button>
          </li>
        ))}
      </ul>
      <form
        className="mt-3 flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          const input = event.currentTarget.elements.namedItem('port') as HTMLInputElement
          const port = toAddress(`:${input.value.trim()}`, '', ownPort)?.port
          if (port) return choose(port, input)
          input.setCustomValidity(
            Number(input.value) === ownPort
              ? 'That is firstlook itself.'
              : 'Type a port, like 3000.',
          )
          input.reportValidity()
        }}
      >
        <label className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-full bg-ink/5 px-4 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-request">
          <span className="text-quiet">Port</span>
          <input
            key={current}
            name="port"
            defaultValue={current || ''}
            inputMode="numeric"
            autoComplete="off"
            // Opening the panel looks for this attribute, which React's own `autoFocus` leaves out.
            ref={(input) => input?.setAttribute('autofocus', '')}
            className="min-w-0 flex-1 outline-none"
            onFocus={(event) => event.currentTarget.select()}
            onInput={(event) => event.currentTarget.setCustomValidity('')}
          />
        </label>
        <button type="submit" className={inkButton}>
          Open
        </button>
      </form>
    </Popover>
  )
}
