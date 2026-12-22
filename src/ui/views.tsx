import { Images, Maximize, PanelsTopLeft } from 'lucide-react'
import { memo } from 'react'
import { Segments } from './segments.tsx'
import { usePick } from './store.ts'
import { tip, useKeys } from './hotkeys.ts'

const VIEWS = [
  {
    value: 'overview',
    name: 'Overview',
    text: 'The page, and what happened',
    key: '1',
    Icon: PanelsTopLeft,
  },
  { value: 'page', name: 'Full page', text: 'Use the page at full size', key: '2', Icon: Maximize },
  {
    value: 'pictures',
    name: 'Pictures',
    text: 'Every moment side by side',
    key: '3',
    Icon: Images,
  },
] as const

export const Views = memo(function Views() {
  const { view, show } = usePick('view', 'show')

  useKeys(VIEWS.map(({ key, value }) => ({ hotkey: key, callback: () => show(value) })))

  return (
    <Segments
      label="View"
      value={view}
      onChange={show}
      options={VIEWS.map(({ value, name, text, key, Icon }) => ({
        value,
        name,
        hint: tip(`${name}: ${text.charAt(0).toLowerCase()}${text.slice(1)}`, key),
        label: (
          <>
            <Icon aria-hidden className="size-3.5" />
            <span className="sr-only">{name}</span>
          </>
        ),
      }))}
    />
  )
})
