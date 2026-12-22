# firstlook

See what your page shows while it loads, in which order, and why.

firstlook runs next to your dev server and opens your page. It works with any framework, because it only looks at the page itself.

- **See it in order.** Every request, everything that appears and every layout shift sits on one timeline.
- **Check a request.** Pick one to load the page again with that request a second late. Everything that waited for it is late too.

## Try it

It is not on npm yet. You need [Bun](https://bun.sh) and Node 22 or newer.

```sh
bun install
bun run build
node dist/cli.js 3000 # the port your app runs on
```

No app at hand? Run `bun run demo` in another terminal and use port 4500.

## Good to know

- Requests that could change data are blocked, so you can't log in inside firstlook yet.
- Each page starts with empty browser storage, not the storage your own tab has.
- Requests to another server or port can't be held back.
- Layout shifts are only reported in Chromium browsers.
- Everything stays on your machine.

## License

MIT
