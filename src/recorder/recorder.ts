import {
  BACKEND_PATH,
  LOGIN_HEADER,
  type PageEvent,
  type RecorderMessage,
  type StillsRequest,
  TIMING,
  type Thing,
  type VisitorState,
} from '../events.ts'
import { createFilm } from './film.ts'

type LayoutShift = PerformanceEntry & {
  value: number
  sources: { node: Node | null; previousRect: DOMRectReadOnly; currentRect: DOMRectReadOnly }[]
}

type LargestPaint = PerformanceEntry & { element: Element | null }

const ownScript = (document.currentScript as HTMLScriptElement | null)?.src
const { ui: uiOrigin, app: appOrigin, cookies } = document.currentScript?.dataset ?? {}
const IGNORED = 'script,style,template,link,meta,noscript,title,[hidden]'
const TEXT_LIMIT = 80
/** How long nothing may happen before a page counts as quiet, in milliseconds. */
const QUIET = 600
/** Some pages never rest. After this long, what still happens is no longer the page loading. */
const LIMIT = 15_000
/** A clock or a request that repeats is a habit of the page. This many times still belong to the load. */
const HABIT = 3

/** What nobody can see on the page, so the film does not need a still of it. */
const UNSEEN = ['request', 'script', 'read']

let thingCount = 0
const ids = new WeakMap<Element, number>()
/** When something came into the page, and whether the server sent it. */
type Origin = { at: number; isFromHtml: boolean }
const origins = new WeakMap<Element, Origin>()
/** How often each text changed. */
const rewrites = new WeakMap<Element, number>()
/** How often each address was asked. */
const asks = new Map<string, number>()
/** Requests from the page's code that have no answer yet. */
let waiting = 0

if (uiOrigin && window.parent !== window) {
  const send = (message: RecorderMessage) => window.parent.postMessage(message, uiOrigin)
  const sendEvents = (events: PageEvent[]) => {
    if (!events.length) return
    send({ source: 'firstlook', type: 'events', events })
    waitUntilQuiet()
    const seen = events.find(({ kind }) => !UNSEEN.includes(kind))
    if (seen) film.schedule(seen.at)
  }

  becomeVisitor()
  redirectBackendRequests()
  const [navigation] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
  send({
    source: 'firstlook',
    type: 'start',
    app: appOrigin ?? '',
    path: location.pathname + location.search,
    status: navigation?.responseStatus ?? 0,
    cookies: Number(cookies),
  })
  const stop = new AbortController()

  let quietTimer = 0
  function waitUntilQuiet(wait = QUIET) {
    clearTimeout(quietTimer)
    quietTimer = window.setTimeout(() => {
      if (stop.signal.aborted) return
      const isBusy =
        waiting > 0 ||
        document.readyState !== 'complete' ||
        performance.now() - film.changedAt() < QUIET ||
        document.getAnimations().some(isEnding)
      if (isBusy) waitUntilQuiet(100)
      else send({ source: 'firstlook', type: 'quiet' })
    }, wait)
  }

  const film = createFilm({
    getId: (element) => ids.get(element),
    toId,
    describe,
    signal: stop.signal,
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
        // Streamed HTML arrives out of sight, and a script moves it to where it belongs.
        const isMoved = element === node && origins.get(element)?.isFromHtml === true
        const origin = { at, isFromHtml: isFromHtml || isMoved }
        if (element) origins.set(element, origin)
        if (!element || !document.body?.contains(element) || element.closest(IGNORED)) return []
        if (!(node instanceof Element) && (node.nodeType !== Node.TEXT_NODE || !readText(node)))
          return []
        if (hasAddedAncestor(node, added)) return []
        // The film still follows these, so a counter counts during playback.
        if (!(node instanceof Element) && isHabit(rewrites, element)) return []
        return [{ kind: 'shown', thing: describe(element, node), ...origin }]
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
      (list.getEntries() as PerformanceResourceTiming[]).flatMap((entry): PageEvent[] => {
        const { startTime: at, duration, encodedBodySize: size, contentType } = entry
        if (!/^(fetch|xmlhttprequest)$/.test(entry.initiatorType)) {
          const isScript = entry.initiatorType === 'script' || /javascript/.test(contentType)
          if (!isScript || entry.name === ownScript) return []
          const url = entry.name.replace(location.origin, '')
          return [{ kind: 'script', at, url, duration, size }]
        }
        const read = (name: string) =>
          entry.serverTiming.find((timing) => timing.name === name)?.description
        const name = read(TIMING.name)
        const address = entry.name.replace(location.origin, '').replace(BACKEND_PATH, '')
        const url = name ? `${address} (${name})` : address
        if (isHabit(asks, url)) return []
        const status = entry.responseStatus
        return [{ kind: 'request', at, url, duration, status, blocked: read(TIMING.blocked) }]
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
        score: entry.value,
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
        element ? [toMain(element, startTime)] : [],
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
  const stopRecording = () => {
    for (const observer of [mutations, requests, shifts, paints, largest]) observer.disconnect()
    stop.abort()
  }
  setTimeout(() => {
    if (stop.signal.aborted) return
    stopRecording()
    send({ source: 'firstlook', type: 'quiet' })
  }, LIMIT)
  for (const type of ['pointerdown', 'keydown', 'wheel']) {
    window.addEventListener(type, stopRecording, {
      capture: true,
      passive: true,
      signal: stop.signal,
    })
  }

  window.addEventListener('message', ({ origin, data }: MessageEvent<StillsRequest>) => {
    if (origin === uiOrigin && data?.source === 'firstlook' && data.type === 'send-stills') {
      send({ source: 'firstlook', type: 'stills', film: film.read() })
      // Another size is also the user's doing, but Chrome reports one of its own at the start.
      window.addEventListener('resize', stopRecording, { signal: stop.signal })
    }
  })
}

/** Whether it moves now and will stop by itself. A spinner would keep a page busy forever. */
const isEnding = ({ playState, effect }: Animation) =>
  playState === 'running' && Number.isFinite(effect?.getComputedTiming().endTime)

function isHabit<Key>(
  counts: { get(key: Key): number | undefined; set(key: Key, count: number): unknown },
  key: Key,
) {
  const count = (counts.get(key) ?? 0) + 1
  counts.set(key, count)
  return count > HABIT
}

function toMain(element: Element, at: number): PageEvent {
  let current: Element | null = element
  while (current && !origins.has(current)) current = current.parentElement
  const origin = current && origins.get(current)
  const within: number[] = []
  for (let one: Element | null = element; one; one = one.parentElement) {
    const id = ids.get(one)
    if (id !== undefined) within.push(id)
  }
  const { at: addedAt, isFromHtml } = origin ?? { at: 0, isFromHtml: true }
  const [navigation] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
  const respondedAt = navigation?.responseStart ?? 0
  return { kind: 'main', at, thing: describe(element), addedAt, isFromHtml, respondedAt, within }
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

  const original = window.fetch.bind(window)
  const fetch: typeof window.fetch = async (input, init) => {
    waiting++
    try {
      return await original(input, init)
    } finally {
      waiting--
    }
  }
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
    waiting++
    this.addEventListener('loadend', () => waiting--, { once: true })
    return send.call(this, body)
  }

  // It only ever writes, so this makes sure it is blocked.
  const sendBeacon = navigator.sendBeacon.bind(navigator)
  navigator.sendBeacon = (address, data) => sendBeacon(redirect(address)?.path ?? address, data)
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

/** A card is easier to recognise by its title than by the badge that comes before it. */
function readHeading(element: Element, node: Node) {
  const heading = node === element && element.querySelector('h1, h2, h3, h4')
  return heading ? readText(heading) : ''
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
    text: readHeading(element, node) || readText(node) || (label ?? ''),
  }
}
