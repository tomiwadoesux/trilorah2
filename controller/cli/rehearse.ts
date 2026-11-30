/**
 * The standard rehearsal against a running app, timed:
 *
 *   npx tsx controller/cli/rehearse.ts <app> [--reference "John 3:16-18"] [--only findVerse,show] [--pause 1500] [--json]
 *
 * Loads the recipe Trilorah would use for the app (taught, then catalogue,
 * then shipped), verifies it without pressing, then performs find a verse →
 * go live → next → previous → clear, each timed. The app's screen changes:
 * do this at sound check, never during a service. Exit 0 when it all worked.
 */
import process from 'node:process'
import { findInspectorBinary, spawnInspector } from '../recipes/inspect'
import { loadRecipes } from '../recipes/store'
import { rehearse, summarise } from '../recipes/rehearse'
import type { Ability } from '../recipes/schema'

const args = process.argv.slice(2)
const appQuery = args.find((a) => !a.startsWith('--'))
if (!appQuery) { console.error('which app? e.g. npx tsx controller/cli/rehearse.ts EasyWorship'); process.exit(2) }
const flag = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined }

const binary = findInspectorBinary()
if (!binary) { console.error('trilorah-inspect is not built — run scripts/build-inspect.sh'); process.exit(2) }
const inspect = spawnInspector(binary, 3 * 60 * 1000)

async function main() {
  const apps = await inspect.run(['apps']) as { apps?: Array<{ name: string; bundle?: string; exe?: string; pid: number; version?: string }> }
  const q = appQuery!.toLowerCase()
  const app = apps.apps?.find((a) => a.name.toLowerCase() === q || (a.exe ?? a.bundle ?? '').toLowerCase() === q) ?? apps.apps?.find((a) => a.name.toLowerCase().includes(q))
  if (!app) { console.error(`"${appQuery}" is not running — open it first`); process.exit(2) }
  const id = app.exe || app.bundle || app.name
  const versions = app.version ? { [id]: app.version } : undefined
  const loaded = loadRecipes({ appVersions: versions }).find((r) => r.recipe.app.id.toLowerCase() === id.toLowerCase() || r.recipe.app.name.toLowerCase() === app.name.toLowerCase())
  if (!loaded) { console.error(`no recipe for ${app.name} (${id}) — teach it first: npx tsx controller/cli/teach.ts "${app.name}"`); process.exit(2) }
  console.error(`Rehearsing ${app.name}${app.version ? ` ${app.version}` : ''} with its ${loaded.source} recipe${loaded.recipe.app.versions ? ` (for ${loaded.recipe.app.versions})` : ''}${loaded.recipe.revision ? `, revision ${loaded.recipe.revision}` : ''}.`)

  const only = flag('only')?.split(',').map((s) => s.trim()).filter(Boolean) as Ability[] | undefined
  const result = await rehearse(loaded.recipe, inspect, {
    ...(only ? { abilities: only } : {}),
    ...(flag('reference') ? { reference: flag('reference') } : {}),
    ...(flag('pause') ? { pauseMs: Number(flag('pause')) } : {}),
    say: (line) => console.error(line),
  })
  console.log(args.includes('--json') ? JSON.stringify({ ...result, version: app.version, recipe: { source: loaded.source, revision: loaded.recipe.revision, versions: loaded.recipe.app.versions } }, null, 2) : summarise(result, app.version))
  inspect.stop?.()
  process.exit(result.ok ? 0 : 1)
}

void main().catch((e) => { console.error(e instanceof Error ? e.message : String(e)); inspect.stop?.(); process.exit(1) })
