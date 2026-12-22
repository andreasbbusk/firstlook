<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.svg">
    <img src="docs/logo.svg" alt="firstlook" height="48">
  </picture>
</h1>

See what your page shows while it loads, in which order, and why.

firstlook runs next to your dev server and opens your page. It works with any framework, because it only looks at the page itself.

Your page is at the top, with what held it back next to it. Below is one timeline: names on the left, bars on the right, and a rule between the tracks. Pick a row to see that moment and its details.

It answers five questions, one for all tracks together and one for each:

| Track        | Question                                                                     |
| ------------ | ---------------------------------------------------------------------------- |
| All          | What held LCP back: a request, JavaScript, the server or an animation?       |
| Network      | When did scripts load, and which fetch waited for which?                     |
| Paint        | What came in the HTML, what did JavaScript add, and in how many steps?       |
| Animation    | Do all transitions, keyframes, WAAPI and rAF animations use the same timing? |
| Layout shift | What moved, how far, and what pushed it?                                     |

- **Pinpoint one thing.** Pick a row for its spec sheet: duration, easing, delay, stagger, the values it animates, what it costs per frame and its selector. Loop it in slow motion, or copy it.
- **Take LCP apart.** Its bar shows what it waited for, one after the other: server, JavaScript, fetches, image, animation, render. Together they are all of LCP.
- **Filter for real.** A track hides the rest. Shift-click combines them, such as Network with Animation. Or inspect an element to see only what happened to it.
- **Fix and look again.** Change your code and press `R`. The same row opens again with its new numbers.
- **See what the server renders.** Paint colours what JavaScript added. A client-rendered page is all coloured, an app shell has a coloured hole, and a server-rendered page has none.
- **Zoom in.** Pinch, or press `Z` on a row, to spread out what happens in a few milliseconds.
- **Move through the load.** Drag along the time axis or press Play to see the page as it was at any moment, in slow motion if you like.
- **Use the page at full size.** Full page gives your page the whole window, live or at any moment, with the player below it.
- **Check a cause.** Delay a request by a second. Everything that waited for it says how much later it came.
- **Switch app.** Click `localhost:3000` in the address bar for the apps that run now, or type a port. Pasting `localhost:5173/about` works too.
- **Choose who visits.** Use your own login, or see what a stranger sees.
- **Work with an agent.** Copy the findings, starting with the row you have open. Or let the agent do the loop itself, as below.

### Keyboard

| Key             | What it does                                        |
| --------------- | --------------------------------------------------- |
| `N` `P` `A` `L` | Only network, paint, animation or layout shift      |
| `↑` `↓`         | The row before or after this one                    |
| `Space`         | Loop the open animation, or play and pause the page |
| `←` `→`         | The change before or after this one                 |
| `Z`             | Zoom in on the open row, and out again              |
| `R`             | Record again, with the same row open                |
| `I`             | Inspect an element                                  |
| `Esc`           | One step back, until everything is shown again      |
| `F`             | Full page, and back                                 |

Reloading the browser records the same page again.

The first time you open a page, firstlook loads it once behind a cover. That gives your dev server time to build it, so building does not count.

## With a coding agent

Keep firstlook visible next to your agent, open the row you want to change, and tell the agent to read the report. It then changes the code, records again and reads the new numbers, while you watch.

| Address                                    | What it does                                  |
| ------------------------------------------ | --------------------------------------------- |
| `http://localhost:4400/report.md`          | What you see now, with the open row first     |
| `http://localhost:4400/report.json`        | The same, with every event                    |
| `http://localhost:4400/record`             | Records again and answers with the new report |
| `http://localhost:4400/record?path=/about` | The same for another page                     |

A browser draws nothing in a hidden tab, so firstlook says so instead of giving wrong numbers.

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

The port is only where it starts: you can switch app in the address bar.

The order doesn't matter: if your app isn't running yet, firstlook waits for it.

No app at hand? Run `bun run demo` in another terminal and use port 4500. Its `/onboarding` page shows a shell first and the real content almost a second later.

## Good to know

- The list of apps comes from `lsof`, which macOS and most Linux systems have. It leaves out databases and other programs that weren't started from a project folder. An app in a container isn't in it either, so type its port.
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
