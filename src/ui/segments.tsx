import { type ReactNode, useId, useState } from 'react'
import type { tip } from './tooltip.tsx'

type SegmentsProps<Value> = {
  label: string
  value: Value
  options: { value: Value; label: ReactNode; name: string; hint?: ReturnType<typeof tip> }[]
  onChange: (value: Value) => void
}

/** A few choices next to each other, for when a menu would only hide them. */
export function Segments<Value extends string | number>({
  label,
  value,
  options,
  onChange,
}: SegmentsProps<Value>) {
  const name = useId()
  /** The thumb only slides for a pointer. With a key it would lag behind. */
  const [isPointed, setIsPointed] = useState(false)
  const index = options.findIndex((option) => option.value === value)
  return (
    <fieldset
      onPointerDown={() => setIsPointed(true)}
      onKeyDown={() => setIsPointed(false)}
      className="relative grid shrink-0 auto-cols-fr grid-flow-col rounded-full bg-ink/7 p-0.5"
    >
      <legend className="sr-only">{label}</legend>
      <span
        aria-hidden
        className={`absolute inset-y-0.5 left-0.5 rounded-full bg-sheet forced-colors:border-2 forced-colors:border-[Highlight] shadow-[0_1px_2px_rgb(23_21_15/0.16)] ease-out motion-reduce:transition-none ${isPointed ? 'transition-transform duration-200' : ''}`}
        onTransitionEnd={() => setIsPointed(false)}
        style={{
          width: `calc((100% - 0.25rem) / ${options.length})`,
          transform: `translateX(${index * 100}%)`,
        }}
      />
      {options.map((option) => (
        <label
          key={option.value}
          {...option.hint}
          className={`relative flex h-7 cursor-pointer select-none isolate after:absolute after:-z-1 after:inset-x-0 after:-inset-y-1.5 items-center justify-center gap-1.5 rounded-full px-2.5 font-medium whitespace-nowrap max-sm:px-2 transition-colors duration-150 has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-ink ${option.value === value ? '' : 'text-ink/65 hover:text-ink active:text-ink'}`}
        >
          <input
            type="radio"
            name={name}
            aria-label={option.name}
            aria-description={option.hint?.['data-tip']}
            checked={option.value === value}
            className="sr-only"
            onChange={() => onChange(option.value)}
          />
          {option.label}
        </label>
      ))}
    </fieldset>
  )
}
