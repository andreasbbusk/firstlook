# firstlook

See what your page shows while it loads, in which order, and why.

firstlook runs next to your dev server and opens your page. It works with any framework, because it only looks at the page itself.

- **Read the answer.** "Your page looked half finished for 784 ms", followed by what the main content waited for: a request, your JavaScript, browser storage or an animation.
- **Move through the load.** Drag over the filmstrip or press Play to see the page as it was at any moment, in slow motion if you like.
- **Point at anything.** Each line explains what it means, what may have caused it and where it is on the page.
- **Check a cause.** Hold a request back for a second. The held load appears under the normal one, and everything that waited for it is late too.
- **Choose who visits.** Use your own login, or see what a stranger sees.
- **Take it with you.** Copy the findings as text, download them as JSON, or let a script or coding agent read `http://localhost:4400/report.md`.

## Pages behind a login

Log in to your app in the same browser, on `localhost`, as you normally do. Browsers share cookies between ports, so firstlook gets the same login and passes it on to its copy of your page.

If your app keeps the login in browser storage instead, "Visit as you" shows how to bring it along. The same way lets you start halfway through a flow.

What keeps this safe:

- firstlook only answers on your own machine, and keeps cookies and storage in memory only.
- Only firstlook's own page can use your login. Requests from other websites go through without it, and they can't show the copy in a frame.
- The copy can only read. Requests that change data are blocked, as long as they go to your app's own address.
- Reports name storage keys, never their values. They do contain text from your page.

## Try it

It is not on npm yet. You need [Bun](https://bun.sh) and Node 22 or newer.

```sh
bun install
bun run build
node dist/cli.js 3000 # the port your app runs on
```

No app at hand? Run `bun run demo` in another terminal and use port 4500. Its `/onboarding` page shows a shell first and the real content almost a second later.

## Good to know

- An app that replaces your login token on every visit may log you out of its own tab, because the copy gets the new one.
- Logins kept in IndexedDB, as Firebase does, don't come along yet.
- A backend on another port sees the copy as a different website and may refuse it. Its requests aren't blocked or held back either.
- "Main content" is the largest text or image, as browsers measure it. A form made of many small fields may not count.
- Moments are redrawn from the page's HTML. Canvas, video and CSS animations halfway through look different.
- Layout shifts are only reported in Chromium browsers.
- Everything stays on your machine.

## License

MIT
