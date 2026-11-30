import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { parseRecipe, versionMatches, type Recipe } from './schema'

/**
 * Where recipes live, and how they are read.
 *
 * - shipped: written by us for the common apps, inside the build.
 * - catalog: the same recipes, fetched signed from trilorah.com after launch
 *   (catalog.ts), so a fix for an app's new version reaches a church without
 *   a Trilorah release. Cached in Trilorah's data folder; offline, the cache.
 * - taught: written by the operator's four answers, in Trilorah's own data
 *   folder, so an update of Trilorah never erases what a church taught it.
 *
 * A taught recipe for the same app wins over a catalogued one, which wins over
 * a shipped one: the church's own screen beats our guess about it, and our
 * latest guess beats the one in the installer.
 */
export interface LoadedRecipe {
  /** How commands name it: app:<its id>. */
  id: string
  recipe: Recipe
  source: 'shipped' | 'catalog' | 'taught'
  file: string
}

export const APP_DATA_NAME = 'ai-preacher-assistant'

/** Trilorah's data folder, the same one Electron's app.getPath('userData') gives. */
export function userDataDir(): string {
  const home = os.homedir()
  if (process.platform === 'darwin') return path.join(home, 'Library', 'Application Support', APP_DATA_NAME)
  if (process.platform === 'win32') return path.join(process.env.APPDATA || path.join(home, 'AppData', 'Roaming'), APP_DATA_NAME)
  return path.join(process.env.XDG_CONFIG_HOME || path.join(home, '.config'), APP_DATA_NAME)
}

export function taughtRecipesDir(userData = userDataDir()): string {
  return path.join(userData, 'controller', 'recipes')
}

/** The fetched catalogue's home: catalog.json beside a recipes/ folder (catalog.ts). */
export function catalogDir(userData = userDataDir()): string {
  return path.join(userData, 'controller', 'catalog')
}

export const targetId = (recipe: Recipe): string => `app:${recipe.app.id}`

function readDir(dir: string, source: LoadedRecipe['source']): LoadedRecipe[] {
  let names: string[]
  try { names = fs.readdirSync(dir).filter((n) => n.endsWith('.json')) } catch { return [] }
  const out: LoadedRecipe[] = []
  for (const name of names) {
    const file = path.join(dir, name)
    try {
      const recipe = parseRecipe(JSON.parse(fs.readFileSync(file, 'utf8')))
      if (recipe) out.push({ id: targetId(recipe), recipe, source, file })
    } catch { /* a bad file is not a reason to lose the good ones */ }
  }
  return out
}

/**
 * Of several recipes for one app from one source (the catalogue keeps one per
 * version range), the one for the version running: the first whose range
 * holds the reported version; with no version known, one written for any
 * version; failing both, the highest revision, so a church on an unknown
 * build still gets our latest.
 */
export function pickForVersion(candidates: LoadedRecipe[], version?: string): LoadedRecipe | undefined {
  if (candidates.length <= 1) return candidates[0]
  const byRevision = (a: LoadedRecipe, b: LoadedRecipe) => (b.recipe.revision ?? 0) - (a.recipe.revision ?? 0)
  if (version) {
    // One written for this version beats one written for any version, whatever their revisions.
    const fits = candidates.filter((r) => versionMatches(r.recipe.app.versions, version))
      .sort((a, b) => Number(!a.recipe.app.versions) - Number(!b.recipe.app.versions) || byRevision(a, b))
    if (fits.length) return fits[0]
  }
  const any = candidates.filter((r) => !r.recipe.app.versions).sort(byRevision)
  if (any.length) return any[0]
  return [...candidates].sort(byRevision)[0]
}

export interface LoadOptions {
  shippedDir?: string
  taughtDir?: string
  /** The catalogue's home (catalogDir()); its recipes are read from <dir>/recipes. */
  catalogDir?: string
  platform?: NodeJS.Platform
  /** What version of each app (by its id) is running, where the inspector has said. */
  appVersions?: Record<string, string>
}

/** Every usable recipe for this platform: taught first, then catalogued, then shipped, one per app. */
export function loadRecipes(opts: LoadOptions = {}): LoadedRecipe[] {
  const platform = opts.platform ?? process.platform
  const want = platform === 'win32' ? 'windows' : 'macos'
  const sources: LoadedRecipe[][] = [
    readDir(opts.taughtDir ?? taughtRecipesDir(), 'taught'),
    readDir(path.join(opts.catalogDir ?? catalogDir(), 'recipes'), 'catalog'),
    readDir(opts.shippedDir ?? path.resolve(__dirname, 'shipped'), 'shipped'),
  ]
  const seen = new Set<string>()
  const out: LoadedRecipe[] = []
  for (const all of sources) {
    const byApp = new Map<string, LoadedRecipe[]>()
    for (const r of all) {
      if (r.recipe.platform !== want || seen.has(r.id)) continue
      byApp.set(r.id, [...(byApp.get(r.id) ?? []), r])
    }
    for (const [id, candidates] of byApp) {
      const chosen = pickForVersion(candidates, opts.appVersions?.[candidates[0].recipe.app.id])
      if (!chosen) continue
      seen.add(id)
      out.push(chosen)
    }
  }
  return out
}
