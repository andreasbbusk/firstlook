# firstlook

See what your page shows while it loads, in which order, and why.

firstlook runs next to your dev server. It opens your page and draws every request, everything that appears and every layout shift on one timeline. It works with any framework, because it only looks at the page itself.

> Early days: it records one page. Delaying requests, comparing copies side by side and explaining what caused what come next.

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
- Layout shifts are only reported in Chromium browsers.
- Everything stays on your machine.

## License

MIT
