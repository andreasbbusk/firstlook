import { useState } from 'react'
import { CopyButton } from './copy-button.tsx'
import { Popover } from './popover.tsx'
import { parseStorage, READ_STORAGE } from './storage.ts'
import { useFirstlook } from './store.ts'

/** Chooses who visits the page, because a logged-in user and a stranger see different loads. */
export function Visitor() {
  const { visitor, storage, cookies, visitAs } = useFirstlook()
  const [pasted, setPasted] = useState('')
  const parsed = parseStorage(pasted)
  const count = storage
    ? Object.keys(storage.local).length + Object.keys(storage.session).length
    : 0

  return (
    <Popover label={visitor === 'me' ? 'Visit as you' : 'Visit as a stranger'} title="Who visits?">
      <fieldset className="mt-3 grid gap-3">
        <legend className="sr-only">Who visits the page</legend>
        <Choice name="You" isChecked={visitor === 'me'} onChoose={() => visitAs('me', storage)}>
          Uses the login from this browser. Log in on your app’s own tab first, then reload here.
          {visitor === 'me' && ` ${plural(cookies, 'cookie')} found for localhost.`}
          {visitor === 'me' && count > 0 && ` ${plural(count, 'stored value')} added.`}
        </Choice>
        <Choice
          name="A stranger"
          isChecked={visitor === 'new'}
          onChoose={() => visitAs('new', storage)}
        >
          Someone who was never here before: no cookies and empty storage.
        </Choice>
      </fieldset>

      <details className="mt-4 border-t border-line pt-3">
        <summary className="cursor-pointer font-medium focus-visible:outline-2 focus-visible:outline-request">
          Still logged out, or want to start halfway through?
        </summary>
        <p className="mt-2">
          Some apps keep the login or the current step in browser storage, which firstlook can’t
          see. Bring it along:
        </p>
        <ol className="mt-2 list-decimal space-y-2 pl-5">
          <li>
            Copy this line, then run it in the console on your app’s own tab.
            <code className="my-1.5 block rounded-md bg-white/60 p-2 text-xs wrap-anywhere select-all">
              {READ_STORAGE}
            </code>
            <CopyButton text={READ_STORAGE} label="Copy line" />
          </li>
          <li>
            <label htmlFor="storage">It copies your storage. Paste it here.</label>
            <textarea
              id="storage"
              rows={3}
              value={pasted}
              spellCheck={false}
              aria-describedby="storage-note"
              className="mt-1.5 block w-full rounded-md bg-white/60 p-2 text-xs focus-visible:outline-2 focus-visible:outline-request"
              onChange={(event) => setPasted(event.target.value)}
            />
          </li>
        </ol>
        <p id="storage-note" className="mt-2 text-quiet">
          {pasted && !parsed
            ? 'This is not what the line copies. Run it again and paste the whole result.'
            : 'It stays in this tab until you close it, and is never part of a report.'}
        </p>
        <button
          type="button"
          disabled={!parsed}
          className="mt-3 rounded-md bg-ink px-3.5 py-1.5 font-medium text-panel hover:bg-ink/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-request disabled:opacity-40"
          onClick={() => {
            visitAs('me', parsed)
            setPasted('')
          }}
        >
          Load with this storage
        </button>
      </details>
    </Popover>
  )
}

type ChoiceProps = {
  name: string
  isChecked: boolean
  onChoose: () => void
  children: React.ReactNode
}

function Choice({ name, isChecked, onChoose, children }: ChoiceProps) {
  return (
    <label className="flex gap-3">
      <input
        type="radio"
        name="visitor"
        checked={isChecked}
        className="mt-1.5 self-start accent-request"
        onChange={onChoose}
      />
      <span>
        <span className="block font-medium">{name}</span>
        {children}
      </span>
    </label>
  )
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`
