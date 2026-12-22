import { type Film, type Motion, type Still, type Thing, THING_ATTRIBUTE } from '../events.ts'
import { addStep, type Run, runToLook, toLook } from './look.ts'

const STILL_LIMIT = 60
/** Enough for several seconds of a busy animation. A page that never rests must stop somewhere. */
const CHANGE_LIMIT = 20_000
const MOTION_LIMIT = 500

type Copy = {
  at: number
  root: HTMLElement
  /** Where each element of the page ended up in this copy. */
  elements: WeakMap<Element, Element>
  changes: Still['changes']
  html?: string
}

type FilmOptions = {
  /** The number of an element that already has one. */
  getId: (element: Element) => number | undefined
  toId: (element: Element) => number
  describe: (element: Element) => Thing
  /** Aborted when the recording ends. */
  signal: AbortSignal
}

/**
 * Records what the page looks like: a copy whenever something appears, and in between only what
 * changes. That is cheap enough to follow every frame, so playback is as smooth as the page was.
 */
export function createFilm({ getId, toId, describe, signal }: FilmOptions) {
  // Nothing in a document without a window loads, runs or plays.
  const inert = document.implementation.createHTMLDocument('')
  const copies: Copy[] = []
  const motions: Motion[] = []
  /** What scripts move by hand. */
  const runs = new Map<Element, Run[]>()
  let frame = 0
  let changeCount = 0

  function take(at: number) {
    frame = 0
    const root = inert.importNode(document.documentElement, true)
    const originals = document.documentElement.getElementsByTagName('*')
    const copied = root.getElementsByTagName('*')
    const elements = new WeakMap<Element, Element>([[document.documentElement, root]])
    for (let index = 0; index < originals.length; index++) {
      const original = originals[index]!
      const copy = copied[index]
      if (!copy) break
      elements.set(original, copy)
      const id = getId(original)
      if (id !== undefined) copy.setAttribute(THING_ATTRIBUTE, String(id))
    }
    copies.push({ at, root, elements, changes: [] })
  }

  /** Numbers an element, also in the copy that was made before anything happened to it. */
  function mark(element: Element) {
    const id = toId(element)
    copies.at(-1)?.elements.get(element)?.setAttribute(THING_ATTRIBUTE, String(id))
    return id
  }

  const looks = new MutationObserver((records) => {
    const latest = copies.at(-1)
    if (!latest) return
    const at = performance.now()
    for (const { target, attributeName: attribute } of records) {
      if (changeCount >= CHANGE_LIMIT) return
      const element = target instanceof Element ? target : target.parentElement
      const copy = element && latest.elements.get(element)
      if (!element || !copy) continue
      // Anything else that is added gets a copy of its own.
      if (attribute === null && (element.firstElementChild || copy.firstElementChild)) continue
      const id = mark(element)
      const name = attribute ?? ''
      const value = attribute ? element.getAttribute(attribute) : element.textContent
      if (name === 'style') {
        const own = runs.get(element) ?? []
        if (!own.length) runs.set(element, own)
        addStep(own, at, value ?? '')
      }
      const last = latest.changes.at(-1)
      if (last?.id === id && last.name === name && last.at === at) last.value = value
      else changeCount = latest.changes.push({ at, id, name, value }) && changeCount + 1
    }
  })
  looks.observe(document, {
    subtree: true,
    attributes: true,
    childList: true,
    characterData: true,
  })
  signal.addEventListener('abort', () => looks.disconnect())

  function addMotion(animation: Animation | undefined) {
    if (signal.aborted || motions.length >= MOTION_LIMIT) return
    const { effect } = animation ?? {}
    if (!(effect instanceof KeyframeEffect) || !effect.target) return
    // Tied to scrolling instead of time, so it does not move while the page loads.
    if (animation?.timeline !== document.timeline) return
    const at = performance.now()
    const motion: Motion = {
      at,
      id: mark(effect.target),
      thing: describe(effect.target),
      look: toLook(animation, at),
      keyframes: effect.getKeyframes(),
      timing: { ...effect.getTiming(), pseudoElement: effect.pseudoElement },
    }
    motions.push(motion)
    animation.addEventListener('cancel', () => (motion.until = performance.now()))
  }

  // oxlint-disable-next-line typescript/unbound-method -- it is called on the right element below
  const { animate } = Element.prototype
  Element.prototype.animate = function (...options) {
    const animation = animate.apply(this, options)
    addMotion(animation)
    return animation
  }
  document.addEventListener(
    'transitionrun',
    ({ target, propertyName }) => {
      if (!(target instanceof Element)) return
      addMotion(
        target
          .getAnimations()
          .find((one) => one instanceof CSSTransition && one.transitionProperty === propertyName),
      )
    },
    { capture: true, signal },
  )
  // The page's own styles say how these move. Only when they started is missing.
  document.addEventListener(
    'animationstart',
    ({ target, animationName: name, elapsedTime }) => {
      if (!(target instanceof Element) || motions.length >= MOTION_LIMIT) return
      const at = performance.now() - elapsedTime * 1000
      const animation = target
        .getAnimations()
        .find((one) => one instanceof CSSAnimation && one.animationName === name)
      const look = animation && toLook(animation, at)
      motions.push({ at, id: mark(target), name, thing: describe(target), look })
    },
    { capture: true, signal },
  )

  return {
    /** When an attribute changed last, because some libraries move things by hand. */
    changedAt: () => copies.at(-1)?.changes.at(-1)?.at ?? 0,
    /** Takes a copy just before the browser draws, so all changes in the same frame are in it. */
    schedule(at: number) {
      frame ||= requestAnimationFrame(() => {
        // How the page ended up matters more than one of many steps on the way.
        if (copies.length === STILL_LIMIT) copies.pop()
        take(at)
      })
    },
    /** Copying is quick; turning it into text waits until someone asks. */
    read(): Film {
      const styles = readScriptedStyles()
      const stills = copies.map((copy) => ({
        at: copy.at,
        html: (copy.html ??= toHtml(copy.root, styles)),
        changes: copy.changes,
      }))
      const now = performance.now()
      const byHand = [...runs].flatMap(([element, own]) =>
        own.flatMap((run): Motion[] => {
          const look = runToLook(run, now)
          return look ? [{ at: run.from, id: mark(element), thing: describe(element), look }] : []
        }),
      )
      return { stills, motions: [...motions, ...byHand] }
    },
  }
}

function toHtml(root: HTMLElement, styles: string) {
  const unwanted = 'script,noscript,meta[http-equiv],link:not([rel~="stylesheet"])'
  for (const element of root.querySelectorAll(unwanted)) element.remove()
  for (const element of root.querySelectorAll('[autoplay],[autofocus]')) {
    element.removeAttribute('autoplay')
    element.removeAttribute('autofocus')
  }
  if (styles) {
    const style = root.ownerDocument.createElement('style')
    style.textContent = styles
    root.querySelector('head')?.append(style)
  }
  return root.outerHTML
}

/** Styles that only exist in memory, as many CSS-in-JS libraries make them. */
function readScriptedStyles() {
  const hidden = [...document.styleSheets].filter(
    ({ ownerNode }) => ownerNode instanceof HTMLStyleElement && !ownerNode.textContent,
  )
  return [...hidden, ...document.adoptedStyleSheets]
    .flatMap(({ cssRules }) => [...cssRules].map(({ cssText }) => cssText))
    .join('\n')
}
