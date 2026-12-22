import { Images, Maximize, PanelsTopLeft } from 'lucide-react'
import { memo } from 'react'
import { useKeys } from './keyboard.ts'
import { Segments } from './segments.tsx'
import { usePick } from './store.ts'
import { tip } from './tooltip.tsx'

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

  useKeys(({ key }) => {
    const next = VIEWS.find((one) => one.key === key)
    if (next) show(next.value)
  })

  return (
    <Segments
      label="View"
      value={view}
      onChange={show}
      options={VIEWS.map(({ value, name, text, key, Icon }) => ({
        value,
        name,
        hint: tip(text, { label: key, shortcut: key }),
        label: (
          <>
            <Icon aria-hidden className="size-3.5" />
            <span className="max-lg:sr-only">{name}</span>
          </>
        ),
      }))}
    />
  )
})
