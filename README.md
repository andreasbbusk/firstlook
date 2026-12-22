# firstlook

See what your page shows while it loads, in which order, and why.

firstlook runs next to your dev server and opens your page. It works with any framework, because it only looks at the page itself.

- **Read the answer.** "Your page looked half finished for 784 ms", followed by what the main content waited for: a request, your JavaScript, browser storage or an animation.
- **Check a request.** Pick one to load the page again with that request a second late. Everything that waited for it is late too.
- **Point at things.** Hover over a line to outline it on the page.
- **Pass it on.** "Copy report" gives you the same as text, for an issue or a coding agent.

## Try it

It is not on npm yet. You need [Bun](https://bun.sh) and Node 22 or newer.

```sh
bun install
bun run build
node dist/cli.js 3000 # the port your app runs on
```

No app at hand? Run `bun run demo` in another terminal and use port 4500. Its `/onboarding` page shows a shell first and the real content almost a second later.

## Good to know

- Requests that could change data are blocked, so you can't log in inside firstlook yet.
- Each page starts with empty browser storage, not the storage your own tab has.
- Requests to another server or port can't be held back.
- "Main content" is the largest text or image, as browsers measure it. A form made of many small fields may not count.
- Layout shifts are only reported in Chromium browsers.
- Everything stays on your machine.

## License

MIT
