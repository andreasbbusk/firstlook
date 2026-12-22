import { ChevronRight, HatGlasses, User } from 'lucide-react'
import { useState } from 'react'
import { barButton, inkButton } from './buttons.ts'
import { CopyButton } from './copy-button.tsx'
import { Popover } from './popover.tsx'
import { parseStorage, READ_STORAGE } from './storage.ts'
import { usePick } from './store.ts'

/** Chooses who visits the page, because a logged-in user and a stranger see different loads. */
export function Visitor() {
  const { visitor, storage, cookies, visitAs } = usePick('visitor', 'storage', 'cookies', 'visitAs')
  const [pasted, setPasted] = useState('')
  const Icon = visitor === 'me' ? User : HatGlasses
  const parsed = parseStorage(pasted)
  const count = storage
    ? Object.keys(storage.local).length + Object.keys(storage.session).length
    : 0

  return (
    <Popover
      label={
        <>
          <Icon aria-hidden className="size-3.5" />
          {/* You are who people expect. A stranger is worth a word. */}
          <span className={visitor === 'me' ? 'sr-only' : 'max-sm:sr-only'}>
            {visitor === 'me' ? 'Visit as you' : 'Visit as a stranger'}
          </span>
        </>
      }
      title="Who visits?"
      className={barButton}
    >
      <fieldset className="mt-4 grid gap-2">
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

      <details className="unfold group mt-5">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-md font-medium">
          <ChevronRight
            aria-hidden
            className="size-4 shrink-0 transition-transform duration-200 ease-out group-open:rotate-90"
          />
          Still logged out, or want to start halfway through?
        </summary>
        <p className="mt-2">
          Some apps keep the login or the current step in browser storage, which firstlook can’t
          see. Bring it along:
        </p>
        <ol className="mt-2 list-decimal space-y-2 pl-5">
          <li>
            Copy this line, then run it in the console on your app’s own tab. Chrome may want you to
            type “allow pasting” first.
            <code className="my-2 block rounded-xl bg-ink/5 p-3 text-xs wrap-anywhere select-all">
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
              className="mt-2 block w-full rounded-xl bg-ink/5 p-3 text-xs"
              onChange={(event) => setPasted(event.target.value)}
            />
          </li>
        </ol>
        <p id="storage-note" className="mt-2 text-quiet">
          {pasted && !parsed
            ? 'This is not what the line copies. Run it again and paste the whole result.'
            : 'It stays in this tab until you close or reload it, and is never part of a report.'}
        </p>
        <button
          type="button"
          disabled={!parsed}
          className={`${inkButton} mt-3`}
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
    <label className="flex cursor-pointer gap-3 rounded-xl p-3.5 ring-1 ring-line transition-[box-shadow,background-color] duration-150 ring-inset hover:bg-ink/3 has-checked:bg-signal/20 has-checked:ring-2 has-checked:ring-ink">
      <input
        type="radio"
        name="visitor"
        checked={isChecked}
        className="mt-1 size-4 shrink-0 appearance-none rounded-full border-[1.5px] border-ink/50 transition-[border-width] duration-150 checked:border-5 checked:border-ink"
        onChange={onChoose}
      />
      <span>
        <span className="block font-semibold">{name}</span>
        {children}
      </span>
    </label>
  )
}

const plural = (count: number, word: string) => `${count || 'No'} ${word}${count === 1 ? '' : 's'}`
