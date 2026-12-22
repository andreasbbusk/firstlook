# firstlook

A local tool that shows what a web page displays while it loads, in which order, and why. Run `firstlook 3000` next to a dev server on port 3000.

## How it fits together

Folders follow where the code runs. They only share `src/events.ts` (what a recording contains) and `src/config.ts`.

- `src/server` runs in Node. `localhost` serves the interface; each `<name>.localhost` proxies its own copy of the app and adds the recorder to its pages.
- `src/recorder` runs inside the user's app, before anything else on the page.
- `src/still` runs in an empty page that draws one moment of the app from its HTML.
- `src/ui` is the React interface. It receives events with `postMessage` and keeps them in one Zustand store. Views derive everything from those events, in small functions with tests:
  - `compare.ts`: which things waited for a held request.
  - `verdict.ts`: the answer in sentences. `words.ts`: names for elements, moves and times.
  - `explain.ts`: the spec sheet of one row, and the request to delay. `summary.ts`: the answer to each filter's question. `metrics.ts`: FCP, LCP and CLS.
  - `lcp.ts`: what LCP waited for, in parts that add up to all of it.
  - `moves.ts`: what people see as one movement, out of dozens of animations.
  - `filter.ts`: which rows someone wants to see. The timeline drops the others. Fading them was tried: people still saw them. Shift-click combines tracks for when one thing is late because of another.
  - `rows.ts`: rows for `lanes.tsx` and `moment.tsx`. `tracks.ts` puts them in groups. `stills.ts`: what was on screen at a moment, and the moments worth stepping to.
  - `recording.ts` puts these together once for all views. `report.ts` turns that into Markdown and JSON.

## The login

`/__firstlook/open` runs on `localhost`, where the browser sends the app's cookies because cookies ignore ports. The server keeps them in a jar per visit and adds them to what the copy asks for. The frame itself is on another site, where browsers drop most cookies.

- Only add the jar to requests that pass `isOwnRequest`. Every website the user visits can send requests to this machine.
- Keep `frame-ancestors` on every page of a copy: the app's own protection is removed.
- When the app renews a cookie the user came with, hand it back to their browser on `localhost` (`renewed` in `server.ts`). Otherwise a one-time token logs them out of their own tab. Never hand back a logout.
- Only the interface may switch to another app (`port` in `/__firstlook/open`): it decides which server gets the login. Storage and what the user let through stay behind with the old app.
- Never put cookies or storage values in an address, a log, a report or `session.ts`. Storage reaches the copy through `window.name`.
- The recorder sends requests for other local servers to `/__firstlook/to/`. The proxy checks the backend's CORS headers itself, because the browser no longer does. Without that check, a page could read any service on this machine.
- `e2e` attacks this from another address. Keep that test when you change the server.

## Agents

`/record` makes the interface record again and answers with the report. The server passes the order on over server-sent events and waits until the report with that order's number stands still for a second. The interface refuses while it is hidden, because the browser then draws nothing. Other websites can't start a recording: it loads the page with the user's login.

## How it finds causes

- **A request:** the server holds it back 1 s and the page loads again. What comes more than half a second later, and not before the answer, waited for it. Timing within one load is only a hint, so the interface tells the user to check.
- **Not a request:** the recorder marks what JavaScript added after the HTML, when it became visible, and what was read from browser storage before that. These are clues, so word them as clues.
- **A queue:** the last request before the main content gets the blame, but it may have waited for another one itself. `explainQueue` names that one too.
- **A jump:** a page that was ready early can still move later. That belongs in the headline, not only in the list.
- **What the server sent late:** streamed HTML arrives out of sight and a script moves it into place. The recorder remembers where each element came from, so this is not blamed on JavaScript.
- **No recorder in the page:** the server knows why (`Missed`): the app is down, sent the visitor elsewhere, or answered with something that isn't a page. Say which, never "nothing was recorded" when we know more.
- **Dev servers build on the first visit.** The first load of each page and visitor is thrown away, once, behind a cover. Comparing with it once hid a real cause. It ends when the proxy has no open requests (`/__firstlook/built`), because a build announces nothing else. Nothing counts down before the page answers: a slow server was asked twice.

## What it is for

Diagnosing everything a page paints: what moves and what enters, set against the requests, slowed down without DevTools. Judge a change by whether that gets easier to see, slow down and fix. It does not compare one load with the one before.

## How it finds motion

- `recorder/look.ts` reads each animation when it starts. A script that writes a new `style` on every frame counts too, because GSAP and parts of Motion work that way.
- `ui/moves.ts` joins the properties of one element, then elements that follow each other within 250 ms with the same settings. Quibble's 24 animations became 6 rows.
- Motion that never stops gets a row but no bar, and does not count as loading.

## Rules

- Never depend on the user's framework. Everything must work from HTML, requests and DOM changes.
- Keep the recorder free of dependencies and of layout reads such as `getBoundingClientRect`: it must not change what it measures.
- Write for a front-end developer who knows how browsers work. Use the terms of DevTools and web.dev: fetch, FCP, LCP, layout shift, WAAPI, compositor. Name elements by the words on them, or by their selector. Every filter answers one question; a filter that has none does not belong.
- Each fact has one short name and one value. Sentences are only for what no value says.
- Recording must stay cheap: copying the page took at most 0.4 ms per moment for 260 elements (2026-12-22). Turning copies into text waits until the load is over.
- Between copies, `film.ts` only records changed attributes, changed texts and animations. Stills replay them, and let the browser run the animations during playback: setting them on every frame halved the frame rate.
- Copies must not change data in the user's app. Only GET, HEAD and OPTIONS pass, plus GraphQL documents that hold nothing but queries (`graphql.ts`) and addresses the user let through. When unsure, block and say so in the timeline.
- The logo is one disc with one cut, in one colour. In the app the cut is the playhead. Change `logo.tsx`, `docs/logo*.svg` and `public/favicon.svg` together.
- The live page is one frame that never remounts: changing the view must not load it again. The views only move and cover it. Never hide it with `display: none`, or it stops drawing.
- Marks on the user's page are pink: an outline for what is picked, a tint for what JavaScript added. The tint belongs to Paint and has no button of its own.
- Four colours, one for each filter: network, paint, animation, layout shift. They live in `tracks.ts`. Never add a colour without a filter. The parts of LCP reuse them, with greys for the server and JavaScript.
- Script files that load together are one row. A dev server sends 85 of them for one page (Quibble, 2026-12-22).
- One place for each thing: the page, next to it the answer or the picked row (`details.tsx`), and below it one timeline (`lanes.tsx`). A filmstrip, a view with every moment side by side, a small strip of marks, a second list of rows, counts and an open-and-close panel were all tried and removed: they showed the same facts again and made it hard to read (2026-12-22). Before adding something, find what it replaces.
- Check what a row says against the code that made it. A group with different durations was shown as if they were all as fast as the first, and an animation was linked to whichever request happened to end before it (Quibble, 2026-12-22). When several values differ, say so; when a cause is a guess, leave it out.
- The timeline has columns for names, bars and sizes. Never write text over the bars, and never fade what is in it.
- The interface stays quiet so the page and the rows stand out: one neutral field, one white sheet, `signal` only for Play and what is picked. Colours live in `styles.css`.
- The interface stands still while a page loads. `store.ts` collects a load out of sight and shows it all at once; until then the last results stay, faded. Shown piece by piece, one reload moved the interface 8 times (2026-12-22).
- Give everything around the page a fixed size, also when it is empty. The page takes the space that is left, so anything that grows resizes it.
- A page may never rest. What repeats (`HABIT`) does not count as loading, and `LIMIT` ends every recording.
- Read the store with `usePick` and only what you show: playback changes `time` on every frame.
- Handle keys with `useKeys` from `hotkeys.ts`, a thin layer over TanStack Hotkeys, which knows when a field or button needs a key itself. Set `isOff` when a key does nothing, or it is taken from the browser: an arrow would no longer scroll.
- Any website can send requests to the server. One that can't be read must be refused, never thrown on.
- The recorder says when a page is quiet: no request, finite animation or changing attribute for 600 ms. What comes later is added in one go.
- Tailwind's `scale-*` sets `scale`, not `transform`. Name `scale` in a transition, or it jumps.
- A bar is 36 px high and what lies in it 28 px, so the gap is 4 px on every side and the round ends share one centre. Never override a size in `buttons.ts` with a second class: which one wins depends on the order in the stylesheet, and a 28 px button came out as 32 px that way.
- Explain a control with `tip()` from `hotkeys.ts`, never with `title`. Name the key there too.
- Never animate the page or the views. Scaling a page with heavy effects dropped to 13-80 frames a second, and view transitions froze for half a second (Quibble, 2026-12-22). Small controls may move, with only `transform` and `opacity`.
- Listen on loopback only, and send recordings only to the interface's own origin.
- Only trust a copy that is on screen. In Chromium, an off-screen copy reported no layout shifts and times 34-97 ms late (measured in three runs, 2026-12-22). Measure copies in view, one at a time.

## Commands

- `bun run demo`, then `bun run dev`: work on the interface against the demo page. Set `FIRSTLOOK_TARGET` to use another port. Restart after changing the server or recorder.
- `bun run check`, `bun run test`, `bun run test:e2e`
