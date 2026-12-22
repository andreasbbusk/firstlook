import { expect, test } from 'vite-plus/test'
import { parseFolders, parsePorts, toApps } from './apps.ts'

test('lists what runs from a project folder, once per port', () => {
  const ports = parsePorts(
    'p10\nf3\nn127.0.0.1:5199\nf4\nn[::1]:5199\np11\nf3\nn*:3000\np12\nn*:5432\np13\nn*:4400\np14\nn*:9000\np15\nf3\nn*:3773\n',
  )
  const folders = parseFolders(
    'p10\nfcwd\nn/Users/ada/code/shop\np11\nfcwd\nn/tmp/copy\np12\nfcwd\nn/opt/homebrew/var/postgres\np13\nfcwd\nn/Users/ada/code/firstlook\np14\nfcwd\nn/\np15\nfcwd\nn/Users/ada\n',
  )
  expect(toApps(ports, folders, 4400, '/Users/ada')).toEqual([
    { port: 3000, name: 'copy', folder: '/tmp/copy' },
    { port: 5199, name: 'shop', folder: '~/code/shop' },
  ])
})
