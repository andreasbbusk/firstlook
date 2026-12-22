import {
  type DrawMessage,
  type Motion,
  type Still,
  type StillMessage,
  THING_ATTRIBUTE,
} from '../events.ts'

const uiOrigin = document.currentScript?.dataset.ui

/** Every value one attribute had, in order, or every text if it has no name. The first is from before anything changed. */
type Track = { element: Element; name: string; values: { at: number; value: string | null }[] }

if (uiOrigin && window.parent !== window) {
  // Time only passes here when the interface says so.
  const frozen = new CSSStyleSheet()
  frozen.replaceSync(`
    *, ::before, ::after { animation-play-state: paused !important; transition: none !important; }
    .firstlook-picking * { cursor: crosshair !important; }
    .firstlook-pointed { outline: 2px dashed #e0218a !important; outline-offset: -2px !important; }
    .firstlook-tint { position: fixed; z-index: 2147483647; pointer-events: none; background: rgb(224 33 138 / 0.16); box-shadow: inset 0 0 0 2px rgb(224 33 138 / 0.6); }
    .firstlook-outline { outline: 4px solid #e0218a !important; outline-offset: -4px !important; }
  `)
  document.adoptedStyleSheets = [frozen]

  let show: ReturnType<typeof draw> | undefined
  window.addEventListener('message', ({ origin, data }: MessageEvent<DrawMessage>) => {
    if (origin !== uiOrigin || data?.source !== 'firstlook') return
    if (data.type === 'pick') pick(data.isPicking)
    else if (data.type === 'draw') show = draw(data.still, data.motions)
    else show?.(data)
  })

  const send = (message: StillMessage) => window.parent.postMessage(message, uiOrigin)

  let isPicking = false
  let pointed: Element | null = null
  const point = (element: Element | null) => {
    if (element === pointed) return
    pointed?.classList.remove('firstlook-pointed')
    pointed = element
    pointed?.classList.add('firstlook-pointed')
  }
  function pick(isOn: boolean) {
    isPicking = isOn
    document.documentElement.classList.toggle('firstlook-picking', isOn)
    if (!isOn) point(null)
  }
  /** The closest element that something happened to. */
  const find = ({ target }: Event) =>
    target instanceof Element ? target.closest(`body [${THING_ATTRIBUTE}]`) : null
  document.addEventListener('pointerover', (event) => isPicking && point(find(event)))
  document.addEventListener('pointerleave', () => point(null))
  document.addEventListener(
    'click',
    (event) => {
      // Nothing in a still may lead anywhere.
      event.preventDefault()
      event.stopPropagation()
      const element = find(event)
      if (!isPicking || !element) return
      const ids: number[] = []
      for (let one: Element | null = element; one; one = one.parentElement) {
        if (one.hasAttribute(THING_ATTRIBUTE)) ids.push(Number(one.getAttribute(THING_ATTRIBUTE)))
      }
      const text = (element.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 80)
      send({ source: 'firstlook', type: 'picked', ids, tag: element.localName, text })
    },
    true,
  )

  send({ source: 'firstlook', type: 'ready' })
}

/** Puts a still on the page. Returns how to go to a moment in it. */
function draw(still: Still | undefined, motions: Motion[]) {
  for (const animation of document.getAnimations()) {
    if (!(animation instanceof CSSAnimation)) animation.cancel()
  }
  const next = new DOMParser().parseFromString(still?.html ?? '', 'text/html')
  copyAttributes(next.documentElement, document.documentElement)
  updateHead(document.head, [...next.head.children])
  morph(document.body, next.body)

  const elements = new Map<number, Element>()
  for (const element of document.querySelectorAll(`[${THING_ATTRIBUTE}]`)) {
    elements.set(Number(element.getAttribute(THING_ATTRIBUTE)), element)
  }

  const tracks = new Map<string, Track>()
  for (const { at, id, name, value } of still?.changes ?? []) {
    const element = elements.get(id)
    if (!element) continue
    const track = tracks.get(`${id} ${name}`) ?? {
      element,
      name,
      values: [{ at: -Infinity, value: name ? element.getAttribute(name) : element.textContent }],
    }
    tracks.set(`${id} ${name}`, track)
    track.values.push({ at, value })
  }

  const startedAt = new Map<string, number>()
  const scripted: { motion: Motion; animation: Animation }[] = []
  for (const motion of motions) {
    if (motion.name) startedAt.set(`${motion.id} ${motion.name}`, motion.at)
    const element = elements.get(motion.id)
    if (!element || !motion.keyframes) continue
    const animation = element.animate(motion.keyframes, motion.timing)
    animation.pause()
    scripted.push({ motion, animation })
  }

  let outlined: Element[] = []
  return ({ time, rate, ids, tinted }: Extract<DrawMessage, { type: 'seek' }>) => {
    for (const { element, name, values } of tracks.values()) {
      setAttribute(element, name, values.findLast(({ at }) => at <= time)!.value)
    }
    for (const { motion, animation } of scripted) {
      const isRunning = time >= motion.at && time < (motion.until ?? Infinity)
      if (!isRunning) {
        animation.cancel()
        continue
      }
      move(animation, time - motion.at, rate)
    }
    for (const animation of document.getAnimations()) {
      if (!(animation instanceof CSSAnimation)) continue
      const { target } = animation.effect as KeyframeEffect
      const start = startedAt.get(
        `${target?.getAttribute(THING_ATTRIBUTE)} ${animation.animationName}`,
      )
      // Without a start it was already over, or it has nothing to do with the load.
      if (start === undefined) move(animation, Infinity, 0)
      else move(animation, time - start + (animation.effect!.getTiming().delay ?? 0), rate)
    }

    for (const element of outlined) element.classList.remove('firstlook-outline')
    outlined = ids.flatMap((id) => elements.get(id) ?? [])
    for (const element of outlined) element.classList.add('firstlook-outline')
    window.scrollTo(0, 0)
    outlined[0]?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    tint(tinted.flatMap((id) => elements.get(id) ?? []))
  }
}

/** Colours what these take up, on top of the page, because their own background may be covered. */
function tint(all: Element[]) {
  const tints = [...document.querySelectorAll<HTMLElement>('.firstlook-tint')]
  const outer = new Set(all)
  const boxes = all
    .filter((element) => {
      // Two layers on the same spot would look like a third kind.
      for (let one = element.parentElement; one; one = one.parentElement) {
        if (outer.has(one)) return false
      }
      return true
    })
    .map((element) => element.getBoundingClientRect())
    .filter(({ width, height }) => width && height)
  for (const [index, { x, y, width, height }] of boxes.entries()) {
    const box = tints[index] ?? document.createElement('div')
    box.className = 'firstlook-tint'
    Object.assign(box.style, {
      left: `${x}px`,
      top: `${y}px`,
      width: `${width}px`,
      height: `${height}px`,
    })
    // Next to the body, where a new still changes nothing.
    if (!box.isConnected) document.documentElement.append(box)
  }
  for (const box of tints.slice(boxes.length)) box.remove()
}

/** How far the clock of a running animation may be off before it is set again, in milliseconds. */
const DRIFT = 50

/** During playback the browser runs the animation itself, which is much smoother than setting it. */
function move(animation: Animation, to: number, rate: number) {
  const { endTime } = animation.effect!.getComputedTiming()
  const end = Number(endTime)
  const time = Math.max(0, to >= end ? (Number.isFinite(end) ? end : 0) : to)
  const now = animation.currentTime === null ? undefined : Number(animation.currentTime)
  if (rate && time < end) {
    const isRunning = animation.playState === 'running' && animation.playbackRate === rate
    if (isRunning && now !== undefined && Math.abs(now - time) < DRIFT) return
    animation.playbackRate = rate
    animation.currentTime = time
    animation.play()
  } else if (animation.playState !== 'paused' || now !== time) {
    animation.pause()
    animation.currentTime = time
  }
}

/** Changes only what differs, so images and fonts that stay do not load and flash again. */
function morph(from: Element, to: Element) {
  copyAttributes(to, from)
  const old = [...from.childNodes]
  const next = [...to.childNodes]
  next.forEach((node, index) => {
    const before = old[index]
    if (!before) from.append(node)
    else if (before.nodeName !== node.nodeName) before.replaceWith(node)
    else if (before instanceof Element) morph(before, node as Element)
    else if (before.nodeValue !== node.nodeValue) before.nodeValue = node.nodeValue
  })
  for (const node of old.slice(next.length)) node.remove()
}

function copyAttributes(from: Element, to: Element) {
  for (const name of to.getAttributeNames()) if (!from.hasAttribute(name)) to.removeAttribute(name)
  for (const { name, value } of from.attributes) setAttribute(to, name, value)
}

function setAttribute(element: Element, name: string, value: string | null) {
  if (!name) {
    if (element.textContent !== value) element.textContent = value
    return
  }
  if (element.getAttribute(name) === value) return
  if (value === null) element.removeAttribute(name)
  else element.setAttribute(name, value)
}

/** Leaves stylesheets that stay in place, because loading them again would flash. */
function updateHead(head: HTMLHeadElement, wanted: Element[]) {
  let current = head.firstElementChild
  for (const element of wanted) {
    let match = current
    while (match && !match.isEqualNode(element)) match = match.nextElementSibling
    if (!match) {
      head.insertBefore(document.adoptNode(element), current)
      continue
    }
    while (current && current !== match) {
      const next: Element | null = current.nextElementSibling
      current.remove()
      current = next
    }
    current = match.nextElementSibling
  }
  while (current) {
    const next: Element | null = current.nextElementSibling
    current.remove()
    current = next
  }
}
