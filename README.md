<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.svg">
    <img src="docs/logo.svg" alt="firstlook" height="48">
  </picture>
</h1>

See what your page shows while it loads, in which order, and why.

firstlook runs next to your dev server and opens your page. It works with any framework, because it only looks at the page itself.

Your page has the room. Under it is one line with the finding and one strip with everything that happened. The rest is a click away: open the findings, then a track, then a row.

It answers five questions, one for the finding and one for each track:

| Track        | Question                                                                     |
| ------------ | ---------------------------------------------------------------------------- |
| The finding  | What held LCP back: a request, JavaScript, the server or an animation?       |
| Network      | Which fetch waited for which, and what did that cost?                        |
| Paint        | What entered in how many steps, and did it come from HTML or JavaScript?     |
| Animation    | Do all transitions, keyframes, WAAPI and rAF animations use the same timing? |
| Layout shift | What moved, how far, and what pushed it?                                     |

- **Pinpoint one thing.** Open a row for its spec sheet: duration, easing, delay, stagger, the values it animates, what it costs per frame and its selector. Loop it in slow motion, or copy it.
- **Filter for real.** An open track hides the rest, also in the timeline. The large timeline has all tracks as filters; shift-click combines them, such as Network with Animation. Or inspect an element to see only what happened to it.
- **Move through the load.** Drag over the strip or press Play to see the page as it was at any moment, in slow motion if you like.
- **Use the page at full size.** Full page gives your page the whole window, live or at any moment, with the player below it.
- **Look at the pictures.** Pictures shows every moment the page looked different, and how long it stayed that way. Pick one to open it at full size.
- **Check a cause.** Delay a request by a second. The delayed load appears under the normal one, and everything that waited for it is late too.
- **Choose who visits.** Use your own login, or see what a stranger sees.
- **Take it with you.** Copy the findings as text, download them as JSON, or let a script or coding agent read `http://localhost:4400/report.md`.

### Keyboard

| Key             | What it does                                        |
| --------------- | --------------------------------------------------- |
| `F`             | Open or close the findings                          |
| `N` `P` `A` `L` | Only network, paint, animation or layout shift      |
| `↑` `↓`         | The row before or after this one                    |
| `Space`         | Loop the open animation, or play and pause the page |
| `←` `→`         | The picture before or after this one                |
| `I`             | Inspect an element                                  |
| `E`             | A larger timeline with a line for everything        |
| `Esc`           | One step back, until only your page is left         |
| `1` `2` `3`     | Overview, full page, pictures                       |

Reloading the browser records the same page again.

The first time you open a page, firstlook loads it once behind a cover. That gives your dev server time to build it, so building does not count.

## Pages behind a login

Log in to your app in the same browser, on `localhost`, as you normally do. Browsers share cookies between ports, so firstlook gets the same login and passes it on to its copy of your page.

If your app keeps the login in browser storage instead, "Visit as you" shows how to bring it along. The same way lets you start halfway through a flow.

What keeps this safe:

- firstlook only answers on your own machine, and keeps cookies and storage in memory only.
- Only firstlook's own page can use your login. Requests from other websites go through without it, and they can't show the copy in a frame.
- The copy can only read. Requests that change data are blocked, both to your app and to a backend on your machine. GraphQL queries go through, because they say themselves that they only read.
- A blocked request is shown in the timeline. If you know it only reads, you can let that one address through.
- Reports name storage keys, never their values. They do contain text from your page.

## Try it

It is not on npm yet. You need [Bun](https://bun.sh) and Node 22 or newer.

```sh
bun install
bun run build
node dist/cli.js 3000 # the port your app runs on
```

The order doesn't matter: if your app isn't running yet, firstlook waits for it.

No app at hand? Run `bun run demo` in another terminal and use port 4500. Its `/onboarding` page shows a shell first and the real content almost a second later.

## Good to know

- A backend on another port of `localhost` works like in your own tab: same login, same rules about who may ask. Its requests can be delayed too.
- A backend on another server does not pass through firstlook. It can't be delayed, its writes aren't blocked, and it may refuse the copy.
- WebSockets, server-sent events and images from a backend are left alone, so they go without your login.
- If your app replaces the login token while a page loads, your own tab gets the new one too, so you stay logged in.
- Logins kept in IndexedDB, as Firebase does, don't come along yet.
- LCP is the largest text or image, as browsers measure it. A form made of many small fields may not count.
- Moments are redrawn from the page's HTML, with its animations at the right point. Canvas and video look different.
- Use Chrome or another Chromium browser for full answers. Safari's engine records pages too, but there firstlook may not know the LCP or the layout shifts.
- Recording ends 15 seconds after the page started. A text or request that keeps repeating counts three times, so a clock or polling doesn't fill the list.
- Everything stays on your machine.

## License

MIT
