import {
  BACKEND_PATH,
  LOGIN_HEADER,
  type PageEvent,
  type RecorderMessage,
  type Still,
  type StillsRequest,
  THING_ATTRIBUTE,
  TIMING,
  type Thing,
  type VisitorState,
} from '../events.ts'

type LayoutShift = PerformanceEntry & {
  sources: { node: Node | null; previousRect: DOMRectReadOnly; currentRect: DOMRectReadOnly }[]
}

type LargestPaint = PerformanceEntry & { element: Element | null }

const { ui: uiOrigin, app: appOrigin, cookies } = document.currentScript?.dataset ?? {}
const IGNORED = 'script,style,template,link,meta,noscript,title'
const TEXT_LIMIT = 80
const STILL_LIMIT = 60
/** Changes to attributes alone, such as a running animation, are kept this far apart. */
const STILL_GAP = 100

let thingCount = 0
const ids = new WeakMap<Element, number>()
/** When JavaScript added an element. Elements from the HTML are not in here. */
const addedAt = new WeakMap<Element, number>()

if (uiOrigin && window.parent !== window) {
  const send = (message: RecorderMessage) => window.parent.postMessage(message, uiOrigin)
  const sendEvents = (events: PageEvent[]) => {
    if (!events.length) return
    send({ source: 'firstlook', type: 'events', events })
    const seen = events.find(({ kind }) => kind !== 'request' && kind !== 'read')
    if (seen) stills.schedule(seen.at)
  }

  becomeVisitor()
  redirectBackendRequests()
  send({
    source: 'firstlook',
    type: 'start',
    app: appOrigin ?? '',
    path: location.pathname + location.search,
    cookies: Number(cookies),
  })
  const stills = createStills()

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
        return [{ kind: 'shown', at, thing: describe(element, node), isFromHtml }]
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

  const looks = new MutationObserver(() => stills.scheduleLater(performance.now()))
  looks.observe(document, { subtree: true, attributes: true })

  const requests = new PerformanceObserver((list) => {
    sendEvents(
      (list.getEntries() as PerformanceResourceTiming[])
        .filter(({ initiatorType }) => /^(fetch|xmlhttprequest)$/.test(initiatorType))
        .map((entry) => {
          const read = (name: string) =>
            entry.serverTiming.find((timing) => timing.name === name)?.description
          const name = read(TIMING.name)
          const address = entry.name.replace(location.origin, '').replace(BACKEND_PATH, '')
          return {
            kind: 'request',
            at: entry.startTime,
            url: name ? `${address} (${name})` : address,
            duration: entry.duration,
            status: entry.responseStatus,
            blocked: read(TIMING.blocked),
          }
        }),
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
    for (const observer of [mutations, looks, requests, shifts, paints, largest])
      observer.disconnect()
    stop.abort()
  }
  for (const type of ['pointerdown', 'keydown', 'wheel']) {
    window.addEventListener(type, stopRecording, {
      capture: true,
      passive: true,
      signal: stop.signal,
    })
  }

  window.addEventListener('message', ({ origin, data }: MessageEvent<StillsRequest>) => {
    if (origin === uiOrigin && data?.source === 'firstlook' && data.type === 'send-stills') {
      send({ source: 'firstlook', type: 'stills', stills: stills.read() })
      // Another size is also the user's doing, but Chrome reports one of its own at the start.
      window.addEventListener('resize', stopRecording, { signal: stop.signal })
    }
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
  const id = ids.get(element) ?? thingCount++
  ids.set(element, id)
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

/**
 * Sends what the page asks from other servers on this machine through firstlook. Asked directly,
 * they would see an address they do not know, and nothing could be held back or blocked.
 */
function redirectBackendRequests() {
  function redirect(address: string | URL) {
    const url = URL.parse(address, document.baseURI)
    if (!url || url.protocol !== 'http:' || url.origin === location.origin) return undefined
    const path = url.pathname + url.search
    if (url.origin === appOrigin) return { path, isBackend: false }
    const isLocal = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
    return isLocal ? { path: BACKEND_PATH + url.host + path, isBackend: true } : undefined
  }

  const fetch = window.fetch.bind(window)
  window.fetch = async (input, init) => {
    const target = redirect(input instanceof Request ? input.url : input)
    if (!target) return fetch(input, init)
    const request = new Request(
      input instanceof Request ? new Request(target.path, input) : target.path,
      init,
    )
    const credentials = init?.credentials ?? (input instanceof Request ? input.credentials : '')
    if (target.isBackend && credentials === 'include') request.headers.set(LOGIN_HEADER, '1')
    return fetch(request)
  }

  const backendRequests = new WeakSet<XMLHttpRequest>()
  // oxlint-disable-next-line typescript/unbound-method -- they are called on the request below
  const { open, send } = XMLHttpRequest.prototype
  XMLHttpRequest.prototype.open = function (
    this: XMLHttpRequest,
    method: string,
    address: string | URL,
    ...rest: [boolean?, string?, string?]
  ) {
    const target = redirect(address)
    if (target?.isBackend) backendRequests.add(this)
    else backendRequests.delete(this)
    const [isAsync = true, ...login] = rest
    return open.call(this, method, target?.path ?? address, isAsync, ...login)
  }
  XMLHttpRequest.prototype.send = function (body) {
    if (backendRequests.has(this) && this.withCredentials) this.setRequestHeader(LOGIN_HEADER, '1')
    return send.call(this, body)
  }

  // It only ever writes, so this makes sure it is blocked.
  const sendBeacon = navigator.sendBeacon.bind(navigator)
  navigator.sendBeacon = (address, data) => sendBeacon(redirect(address)?.path ?? address, data)
}

/** Collects what the page looks like. Copying is quick; turning it into text waits until asked. */
function createStills() {
  // Nothing in a document without a window loads, runs or plays.
  const inert = document.implementation.createHTMLDocument('')
  const copies: { at: number; root: HTMLElement; html?: string }[] = []
  let frame = 0
  let lastAt = -Infinity

  function take(at: number) {
    frame = 0
    lastAt = at
    const root = inert.importNode(document.documentElement, true)
    const originals = document.documentElement.getElementsByTagName('*')
    const copied = root.getElementsByTagName('*')
    for (let index = 0; index < originals.length; index++) {
      const id = ids.get(originals[index]!)
      if (id !== undefined) copied[index]?.setAttribute(THING_ATTRIBUTE, String(id))
    }
    copies.push({ at, root })
  }

  return {
    /** Takes one just before the browser draws, so all changes in the same frame are in it. */
    schedule(at: number) {
      if (!frame && copies.length < STILL_LIMIT) frame = requestAnimationFrame(() => take(at))
    },
    scheduleLater(at: number) {
      if (at - lastAt > STILL_GAP) this.schedule(at)
    },
    read(): Still[] {
      const styles = readScriptedStyles()
      return copies.map((copy) => ({
        at: copy.at,
        html: (copy.html ??= toHtml(copy.root, styles)),
      }))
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
