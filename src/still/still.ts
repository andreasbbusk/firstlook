import { type DrawMessage, THING_ATTRIBUTE } from '../events.ts'

const uiOrigin = document.currentScript?.dataset.ui

if (uiOrigin && window.parent !== window) {
  // A still is one moment, so animations show how they end.
  const frozen = new CSSStyleSheet()
  frozen.replaceSync(`
    *, ::before, ::after {
      animation-delay: -1000s !important;
      animation-play-state: paused !important;
      transition: none !important;
    }
    .firstlook-outline { outline: 4px solid #e0218a !important; outline-offset: -4px !important; }
  `)
  document.adoptedStyleSheets = [frozen]

  window.addEventListener('message', ({ origin, data }: MessageEvent<DrawMessage>) => {
    if (origin !== uiOrigin || data?.source !== 'firstlook' || data.type !== 'draw') return
    const next = new DOMParser().parseFromString(data.html, 'text/html')
    copyAttributes(next.documentElement, document.documentElement)
    updateHead(document.head, [...next.head.children])
    document.body.replaceWith(document.adoptNode(next.body))

    window.scrollTo(0, 0)
    const elements = data.ids.flatMap((id) => [
      ...document.querySelectorAll(`[${THING_ATTRIBUTE}="${id}"]`),
    ])
    for (const element of elements) element.classList.add('firstlook-outline')
    elements[0]?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  })

  window.parent.postMessage({ source: 'firstlook', type: 'ready' }, uiOrigin)
}

function copyAttributes(from: Element, to: Element) {
  for (const name of to.getAttributeNames()) to.removeAttribute(name)
  for (const { name, value } of from.attributes) to.setAttribute(name, value)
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
