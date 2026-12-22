import type { PageEvent, RecorderMessage } from '../events.ts'

type LayoutShift = PerformanceEntry & { value: number; sources: { node: Node | null }[] }

const uiOrigin = document.currentScript?.dataset.ui
const IGNORED = 'script,style,template,link,meta,noscript,title'
const TEXT_LIMIT = 80

if (uiOrigin && window.parent !== window) {
  const send = (message: RecorderMessage) => window.parent.postMessage(message, uiOrigin)
  const sendEvents = (events: PageEvent[]) => {
    if (events.length) send({ source: 'firstlook', type: 'events', events })
  }

  send({ source: 'firstlook', type: 'start' })

  new MutationObserver((mutations) => {
    const at = performance.now()
    const added = new Set<Node>()
    for (const { type, target, addedNodes } of mutations) {
      if (type === 'characterData') added.add(target)
      else for (const node of addedNodes) added.add(node)
    }
    sendEvents(
      [...added].flatMap((node): PageEvent[] => {
        const element = node instanceof Element ? node : node.parentElement
        const text = readText(node)
        if (!element || !document.body?.contains(element) || element.closest(IGNORED)) return []
        if (!(node instanceof Element) && (node.nodeType !== Node.TEXT_NODE || !text)) return []
        if (hasAddedAncestor(node, added)) return []
        return [{ kind: 'shown', at, target: describe(element), text }]
      }),
    )
  }).observe(document, { subtree: true, childList: true, characterData: true })

  new PerformanceObserver((list) => {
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
  }).observe({ type: 'resource', buffered: true })

  // Only Chromium reports layout shifts; other browsers ignore the unknown type.
  new PerformanceObserver((list) => {
    sendEvents(
      (list.getEntries() as LayoutShift[]).map((entry) => ({
        kind: 'shift',
        at: entry.startTime,
        score: entry.value,
        targets: entry.sources.flatMap(({ node }) => {
          const element = node instanceof Element ? node : node?.parentElement
          return element ? [describe(element)] : []
        }),
      })),
    )
  }).observe({ type: 'layout-shift', buffered: true })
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

function describe(element: Element) {
  if (element.id) return `#${element.id}`
  const [firstClass] = element.classList
  return firstClass ? `${element.localName}.${firstClass}` : element.localName
}
