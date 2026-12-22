import { execFile } from 'node:child_process'
import { homedir } from 'node:os'
import { basename } from 'node:path'
import type { RunningApp } from '../events.ts'

/** Where programs run that nobody is working on: databases, menu bar apps and the system's own. */
const NOT_A_PROJECT = /^\/$|\.app(\/|$)|\/Library(\/|$)|^\/(opt|usr|var|System|etc)(\/|$)/

/** What listens on this machine and was started from a project folder, by port. */
export async function findApps(ownPort: number): Promise<RunningApp[]> {
  const ports = parsePorts(await lsof('-iTCP', '-sTCP:LISTEN', '-Fpn'))
  if (!ports.length) return []
  const pids = [...new Set(ports.map(({ pid }) => pid))]
  const folders = parseFolders(await lsof('-a', '-d', 'cwd', '-p', pids.join(), '-Fpn'))
  return toApps(ports, folders, ownPort, homedir())
}

/** Without `lsof`, or when it finds nothing, there is no list. The port can still be typed. */
const lsof = (...options: string[]) =>
  new Promise<string>((resolve) =>
    // It also counts one process it can't read as a failure, so only what it printed matters.
    execFile('lsof', ['-nP', ...options], { timeout: 3000 }, (_, output) => resolve(output)),
  )

/** `lsof` prints a line per field: `p` and a process, then `n` and a name for each of its files. */
function parse(output: string) {
  let pid = ''
  return output.split('\n').flatMap((line) => {
    if (line.startsWith('p')) pid = line.slice(1)
    return line.startsWith('n') ? [{ pid, name: line.slice(1) }] : []
  })
}

export const parsePorts = (output: string) =>
  parse(output).map(({ pid, name }) => ({ pid, port: Number(name.split(':').at(-1)) }))

export const parseFolders = (output: string) =>
  new Map(parse(output).map(({ pid, name }) => [pid, name]))

export function toApps(
  ports: { pid: string; port: number }[],
  folders: Map<string, string>,
  ownPort: number,
  home: string,
): RunningApp[] {
  // One app can listen on IPv4 and IPv6.
  const apps = new Map<number, RunningApp>()
  for (const { pid, port } of ports) {
    const folder = folders.get(pid)
    // Desktop apps can start in the home folder.
    if (!folder || folder === home || port === ownPort || NOT_A_PROJECT.test(folder)) continue
    const isAtHome = folder.startsWith(`${home}/`)
    apps.set(port, {
      port,
      name: basename(folder),
      folder: isAtHome ? `~${folder.slice(home.length)}` : folder,
    })
  }
  return [...apps.values()].toSorted((a, b) => a.port - b.port)
}
