/**
 * Which doors does this app open? A minute with an app nobody has taught:
 *
 *   npx tsx controller/cli/probe.ts <app> [--json] [--limit 6000]
 *
 * Reads the app's accessibility tree once, knocks on the ports its process
 * listens on, adds what we know about the vendor, and proposes a rung of the
 * ladder per ability (controller/recipes/probe.ts). Advice before teaching,
 * not proof: the recipe is still taught and rehearsed on the real app.
 */
import { execFile } from 'node:child_process'
import process from 'node:process'
import { findInspectorBinary, spawnInspector } from '../recipes/inspect'
import { assess, formatReport, portsOfPid, type PortKnock, type SeenElement } from '../recipes/probe'

const args = process.argv.slice(2)
const appQuery = args.find((a) => !a.startsWith('--'))
if (!appQuery) { console.error('which app? e.g. npx tsx controller/cli/probe.ts MediaShout'); process.exit(2) }
const flag = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined }
const limit = Math.max(200, Number(flag('limit') ?? 6000) || 6000)

const binary = findInspectorBinary()
if (!binary) { console.error('trilorah-inspect is not built — run scripts/build-inspect.sh'); process.exit(2) }
const inspect = spawnInspector(binary, 3 * 60 * 1000)

const run = (file: string, a: string[]) => new Promise<string>((resolve) => {
  execFile(file, a, { timeout: 15_000, windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (_err, stdout) => resolve(String(stdout ?? '')))
})

async function knock(port: number): Promise<PortKnock> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 1500)
  try {
    const resp = await fetch(`http://127.0.0.1:${port}/`, { signal: ctrl.signal, headers: { Accept: '*/*' } })
    const server = resp.headers.get('server')
    const body = server ? '' : (await resp.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 60)
    return { port, answered: { status: resp.status, says: server ?? (body || 'no words') } }
  } catch { return { port } }
  finally { clearTimeout(timer) }
}

async function main() {
  const apps = await inspect.run(['apps']) as { apps?: Array<{ name: string; bundle?: string; exe?: string; pid: number; version?: string }> }
  const q = appQuery!.toLowerCase()
  const app = apps.apps?.find((a) => a.name.toLowerCase() === q || (a.exe ?? a.bundle ?? '').toLowerCase() === q) ?? apps.apps?.find((a) => a.name.toLowerCase().includes(q))
  if (!app) { console.error(`"${appQuery}" is not running — open it first (trilorah-inspect apps lists what is)`); process.exit(2) }
  const id = app.exe || app.bundle || app.name

  console.error(`Looking at ${app.name}…`)
  const seen = await inspect.run(['see', String(app.pid), '--all', '--limit', String(limit)]) as { ok: boolean; error?: string; truncated?: boolean; elements?: SeenElement[] }
  if (!seen.ok) { console.error(`could not see ${app.name}: ${seen.error}`); process.exit(1) }

  const listing = process.platform === 'win32' ? await run('netstat', ['-ano', '-p', 'tcp']) : await run('lsof', ['-nP', '-iTCP', '-sTCP:LISTEN', '-p', String(app.pid)])
  const ports = await Promise.all(portsOfPid(listing, app.pid, process.platform).map(knock))

  const report = assess({ app: { id, name: app.name, ...(app.version ? { version: app.version } : {}) }, platform: process.platform, elements: seen.elements ?? [], truncated: !!seen.truncated, ports })
  console.log(args.includes('--json') ? JSON.stringify(report, null, 2) : formatReport(report))
  inspect.stop?.()
  process.exit(0)
}

void main().catch((e) => { console.error(e instanceof Error ? e.message : String(e)); inspect.stop?.(); process.exit(1) })
