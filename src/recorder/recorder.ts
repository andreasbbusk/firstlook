import type { PageEvent, RecorderMessage, Thing } from '../events.ts'

type LayoutShift = PerformanceEntry & {
  sources: { node: Node | null; previousRect: DOMRectReadOnly; currentRect: DOMRectReadOnly }[]
}

const uiOrigin = document.currentScript?.dataset.ui
const IGNORED = 'script,style,template,link,meta,noscript,title'
const TEXT_LIMIT = 80

if (uiOrigin && window.parent !== window) {
  const send = (message: RecorderMessage) => window.parent.postMessage(message, uiOrigin)
  const sendEvents = (events: PageEvent[]) => {
    if (events.length) send({ source: 'firstlook', type: 'events', events })
  }

  send({ source: 'firstlook', type: 'start', path: location.pathname + location.search })

  const mutations = new MutationObserver((records) => {
    const at = performance.now()
    const added = new Set<Node>()
    for (const { type, target, addedNodes } of records) {
      if (type === 'characterData') added.add(target)
      else for (const node of addedNodes) added.add(node)
    }
    sendEvents(
      [...added].flatMap((node): PageEvent[] => {
        const element = node instanceof Element ? node : node.parentElement
        if (!element || !document.body?.contains(element) || element.closest(IGNORED)) return []
        if (!(node instanceof Element) && (node.nodeType !== Node.TEXT_NODE || !readText(node)))
          return []
        if (hasAddedAncestor(node, added)) return []
        return [{ kind: 'shown', at, thing: describe(element, node) }]
      }),
    )
  })
  mutations.observe(document, { subtree: true, childList: true, characterData: true })

  const requests = new PerformanceObserver((list) => {
    sendEvents(
      (list.getEntries() as PerformanceResourceTiming[])
        .filter(({ initiatorType }) => /^(fetch|xmlhttprequest)$/.test(initiatorType))
        .map((entry) => ({
          kind: 'request',
          at: entry.startTime,
          url: entry.name.replace(location.origin, ''),
          duration: entry.duration,
          status: entry.responseStatus,
        })),
    )
  })
  requests.observe({ type: 'resource', buffered: true })

  // Only Chromium reports layout shifts; other browsers ignore the unknown type.
  const shifts = new PerformanceObserver((list) => {
    sendEvents(
      (list.getEntries() as LayoutShift[]).map((entry) => ({
        kind: 'shift',
        at: entry.startTime,
        moved: entry.sources.flatMap(({ node, previousRect, currentRect }) => {
          const element = node instanceof Element ? node : node?.parentElement
          if (!element) return []
          // Only the visible part is measured, so entering or leaving the view has no distance.
          const isMeasured = previousRect.width && currentRect.width
          const x = isMeasured ? Math.round(currentRect.x - previousRect.x) : 0
          const y = isMeasured ? Math.round(currentRect.y - previousRect.y) : 0
          return [{ ...describe(element), x, y }]
        }),
      })),
    )
  })
  shifts.observe({ type: 'layout-shift', buffered: true })

  // A recording is about loading. What happens after the first click or scroll is the user's doing.
  const stop = new AbortController()
  const stopRecording = () => {
    for (const observer of [mutations, requests, shifts]) observer.disconnect()
    stop.abort()
  }
  for (const type of ['pointerdown', 'keydown', 'wheel']) {
    window.addEventListener(type, stopRecording, {
      capture: true,
      passive: true,
      signal: stop.signal,
    })
  }
}

function hasAddedAncestor(node: Node, added: Set<Node>) {
  for (let parent = node.parentNode; parent; parent = parent.parentNode) {
    if (added.has(parent)) return true
  }
  return false
}

/** The first words of a node, without the code inside its scripts and styles. */
function readText(node: Node) {
  const texts = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, (text) =>
    text.parentElement?.closest(IGNORED) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  )
  let result = ''
  let current = node.nodeType === Node.TEXT_NODE ? node : texts.nextNode()
  while (current && result.length < TEXT_LIMIT) {
    result = `${result} ${current.nodeValue}`.replace(/\s+/g, ' ').trimStart()
    current = texts.nextNode()
  }
  return result.trim().slice(0, TEXT_LIMIT)
}

function describe(element: Element, node: Node = element): Thing {
  const [firstClass] = element.classList
  const label = ['aria-label', 'alt', 'placeholder', 'title']
    .map((name) => element.getAttribute(name))
    .find(Boolean)
  return {
    tag: element.localName,
    selector: element.id
      ? `#${element.id}`
      : element.localName + (firstClass ? `.${firstClass}` : ''),
    text: readText(node) || (label ?? ''),
  }
}
