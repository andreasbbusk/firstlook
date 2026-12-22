import type { PageEvent, PointMessage, RecorderMessage, Thing, VisitorState } from '../events.ts'

type LayoutShift = PerformanceEntry & {
  sources: { node: Node | null; previousRect: DOMRectReadOnly; currentRect: DOMRectReadOnly }[]
}

type LargestPaint = PerformanceEntry & { element: Element | null }

const { ui: uiOrigin, cookies } = document.currentScript?.dataset ?? {}
const IGNORED = 'script,style,template,link,meta,noscript,title'
const TEXT_LIMIT = 80

const things: WeakRef<Element>[] = []
const ids = new WeakMap<Element, number>()
/** When JavaScript added an element. Elements from the HTML are not in here. */
const addedAt = new WeakMap<Element, number>()

if (uiOrigin && window.parent !== window) {
  const send = (message: RecorderMessage) => window.parent.postMessage(message, uiOrigin)
  const sendEvents = (events: PageEvent[]) => {
    if (events.length) send({ source: 'firstlook', type: 'events', events })
  }

  becomeVisitor()
  send({
    source: 'firstlook',
    type: 'start',
    path: location.pathname + location.search,
    cookies: Number(cookies),
  })

  const recordAdded = (records: MutationRecord[], isFromHtml: boolean) => {
    const at = performance.now()
    const added = new Set<Node>()
    for (const { type, target, addedNodes } of records) {
      if (type === 'characterData') added.add(target)
      else for (const node of addedNodes) added.add(node)
    }
    sendEvents(
      [...added].flatMap((node): PageEvent[] => {
        const element = node instanceof Element ? node : node.parentElement
        if (element && !isFromHtml) addedAt.set(element, at)
        if (!element || !document.body?.contains(element) || element.closest(IGNORED)) return []
        if (!(node instanceof Element) && (node.nodeType !== Node.TEXT_NODE || !readText(node)))
          return []
        if (hasAddedAncestor(node, added)) return []
        return [{ kind: 'shown', at, thing: describe(element, node) }]
      }),
    )
  }
  const mutations = new MutationObserver((records) =>
    recordAdded(records, document.readyState === 'loading'),
  )
  // The last of the HTML would otherwise be delivered when the page no longer counts as loading.
  document.addEventListener('readystatechange', () => recordAdded(mutations.takeRecords(), true), {
    once: true,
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

  const paints = new PerformanceObserver((list) => {
    sendEvents(
      list
        .getEntriesByName('first-contentful-paint')
        .map(({ startTime }) => ({ kind: 'first', at: startTime })),
    )
  })
  paints.observe({ type: 'paint', buffered: true })

  const largest = new PerformanceObserver((list) => {
    sendEvents(
      (list.getEntries() as LargestPaint[]).flatMap(({ element, startTime }): PageEvent[] =>
        element
          ? [{ kind: 'main', at: startTime, thing: describe(element), addedAt: findAdded(element) }]
          : [],
      ),
    )
  })
  largest.observe({ type: 'largest-contentful-paint', buffered: true })

  // Content that depends on the browser's storage cannot come from a server, so reads are a clue.
  const keysRead = new Set<string>()
  // oxlint-disable-next-line typescript/unbound-method -- it is called on the right storage below
  const getItem = Storage.prototype.getItem
  Storage.prototype.getItem = function (key) {
    const storage = this === window.sessionStorage ? 'session' : 'local'
    if (!stop.signal.aborted && !keysRead.has(`${storage} ${key}`)) {
      keysRead.add(`${storage} ${key}`)
      sendEvents([{ kind: 'read', at: performance.now(), storage, key: String(key) }])
    }
    return getItem.call(this, key)
  }

  // A recording is about loading. What happens after the first click or scroll is the user's doing.
  const stop = new AbortController()
  const stopRecording = () => {
    for (const observer of [mutations, requests, shifts, paints, largest]) observer.disconnect()
    stop.abort()
  }
  for (const type of ['pointerdown', 'keydown', 'wheel']) {
    window.addEventListener(type, stopRecording, {
      capture: true,
      passive: true,
      signal: stop.signal,
    })
  }

  let outlines: Animation[] = []
  window.addEventListener('message', ({ origin, data }: MessageEvent<PointMessage>) => {
    if (origin !== uiOrigin || data?.source !== 'firstlook' || data.type !== 'point') return
    // Scrolling to something can make the page load more, which is no longer part of loading.
    if (data.ids.length) stopRecording()
    for (const outline of outlines) outline.cancel()
    const elements = data.ids.flatMap((id) => things[id]?.deref() ?? [])
    elements[0]?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    // An animation draws the outline without touching the page's own attributes or elements.
    outlines = elements.map((element) =>
      element.animate(
        { outline: ['3px solid #e0218a', '3px solid #e0218a'], outlineOffset: ['-3px', '-3px'] },
        { duration: 1, fill: 'forwards' },
      ),
    )
  })
}

function findAdded(element: Element) {
  for (let current: Element | null = element; current; current = current.parentElement) {
    const at = addedAt.get(current)
    if (at !== undefined) return at
  }
  return undefined
}

function toId(element: Element) {
  let id = ids.get(element)
  if (id === undefined) {
    id = things.push(new WeakRef(element)) - 1
    ids.set(element, id)
  }
  return id
}

/** Every load starts from the same storage and cookies, or two loads could not be compared. */
function becomeVisitor() {
  if (!window.name.startsWith('{"source":"firstlook"')) return
  const { local, session, cookies } = JSON.parse(window.name) as VisitorState
  window.name = ''
  localStorage.clear()
  sessionStorage.clear()
  for (const [key, value] of Object.entries(local)) localStorage.setItem(key, value)
  for (const [key, value] of Object.entries(session)) sessionStorage.setItem(key, value)
  const attributes = 'path=/; SameSite=None; Secure; Partitioned'
  for (const pair of document.cookie.split('; ')) {
    document.cookie = `${pair.split('=')[0]}=; ${attributes}; Max-Age=0`
  }
  for (const pair of cookies.split('; ')) if (pair) document.cookie = `${pair}; ${attributes}`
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
    id: toId(element),
    tag: element.localName,
    selector: element.id
      ? `#${element.id}`
      : element.localName + (firstClass ? `.${firstClass}` : ''),
    text: readText(node) || (label ?? ''),
  }
}
