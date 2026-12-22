import { Images, Maximize, PanelsTopLeft } from 'lucide-react'
import { useEffect } from 'react'
import { Segments } from './segments.tsx'
import { useFirstlook } from './store.ts'

const VIEWS = [
  { value: 'overview', name: 'Overview', key: '1', Icon: PanelsTopLeft },
  { value: 'page', name: 'Full page', key: '2', Icon: Maximize },
  { value: 'pictures', name: 'Pictures', key: '3', Icon: Images },
] as const

export function Views() {
  const { view, show } = useFirstlook()

  useEffect(() => {
    const listen = (event: KeyboardEvent) => {
      const { target, key } = event
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(target)) return
      const next = VIEWS.find((one) => one.key === key)
      if (next) show(next.value)
    }
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [show])

  return (
    <Segments
      label="View"
      value={view}
      onChange={show}
      options={VIEWS.map(({ value, name, key, Icon }) => ({
        value,
        name,
        title: `${name} (press ${key})`,
        label: (
          <>
            <Icon aria-hidden className="size-3.5" />
            <span className="max-lg:sr-only">{name}</span>
          </>
        ),
      }))}
    />
  )
}

export const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  target.matches('textarea, input:not([type="range"], [type="radio"])')
