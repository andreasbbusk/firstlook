#!/usr/bin/env node
import open from 'open'
import { PORT } from '../config.ts'
import { createServer } from './server.ts'

// People also type or paste the address of their app.
const targetPort = Number(process.argv[2]?.replace(/^(http:\/\/)?localhost:(\d+)\/?$/, '$2'))

if (!Number.isInteger(targetPort) || targetPort < 1 || targetPort > 65535) {
  console.error('Usage: firstlook <port your app runs on>\nExample: firstlook 3000')
  process.exit(1)
}

const devUi = process.env.FIRSTLOOK_UI
const uiOrigin = devUi ?? `http://localhost:${PORT}`
const server = createServer({ targetPort, assets: new URL('./', import.meta.url), uiOrigin })

server.on('error', (error: NodeJS.ErrnoException) => {
  console.error(
    error.code === 'EADDRINUSE'
      ? `Port ${PORT} is in use. Is firstlook already running?`
      : error.message,
  )
  process.exit(1)
})

// Loopback only: the proxy must not be reachable from the network.
server.listen(PORT, '127.0.0.1', () => {
  console.log(`firstlook is watching http://localhost:${targetPort}\nOpen ${uiOrigin}`)
  if (!devUi) void open(uiOrigin)
})
