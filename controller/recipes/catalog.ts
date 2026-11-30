import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { parseRecipe, type RecipePlatform } from './schema'
import { CATALOG_PUBLIC_KEY_PEM } from './catalogKey'

/**
 * The recipe catalogue: our shipped recipes, published as data on trilorah.com
 * so a fix for an app's new version reaches a church without a Trilorah
 * release. scripts/build-recipe-catalog.mjs writes and signs it; this file
 * fetches, checks and caches it.
 *
 * On the wire, one envelope: { catalog, signature }. The signature is Ed25519
 * over the canonical JSON of `catalog` (keys sorted, no spaces), so a church's
 * Trilorah trusts only what we signed, whatever served it. Each entry carries
 * the SHA-256 and byte length of its recipe file, so the files need no
 * signature of their own.
 *
 * On disk, <dir>/catalog.json (the envelope as verified) and
 * <dir>/recipes/<file>.json. A refresh writes new recipe files first, the
 * catalogue last, and removes what the new catalogue no longer lists; any
 * failure before the last step leaves the previous cache exactly as it was.
 */
export const CATALOG_FORMAT = 1
const MAX_ENVELOPE_BYTES = 512 * 1024
const MAX_RECIPE_BYTES = 256 * 1024
const MAX_ENTRIES = 200
const FETCH_TIMEOUT_MS = 15_000

export interface CatalogEntry {
  /** Relative to the catalogue's URL: "windows/easyworship.json". */
  file: string
  platform: RecipePlatform
  app: { id: string; name: string; versions?: string }
  revision: number
  sha256: string
  bytes: number
}

export interface Catalog {
  format: typeof CATALOG_FORMAT
  generatedAt: string
  recipes: CatalogEntry[]
}

export interface Envelope { catalog: Catalog; signature: string }

/** JSON with keys sorted at every level and no whitespace: the bytes that are signed. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
  if (value && typeof value === 'object') {
    const o = value as Record<string, unknown>
    return `{${Object.keys(o).sort().filter((k) => o[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`).join(',')}}`
  }
  return JSON.stringify(value)
}

export const sha256 = (bytes: Uint8Array): string => crypto.createHash('sha256').update(bytes).digest('hex')

export function signCatalog(catalog: Catalog, privateKeyPem: string): Envelope {
  const signature = crypto.sign(null, Buffer.from(canonicalJson(catalog)), privateKeyPem).toString('base64')
  return { catalog, signature }
}

const SAFE_FILE = /^[a-z0-9][a-z0-9_-]*(?:\/[a-z0-9][a-z0-9_-]*)*\.json$/
const str = (v: unknown, max = 400): v is string => typeof v === 'string' && v.length > 0 && v.length <= max

function parseEntry(raw: unknown): CatalogEntry | null {
  if (!raw || typeof raw !== 'object') return null
  const e = raw as Record<string, unknown>
  const app = e.app as Record<string, unknown> | undefined
  if (!str(e.file, 200) || !SAFE_FILE.test(e.file)) return null
  if (e.platform !== 'windows' && e.platform !== 'macos') return null
  if (!app || !str(app.id) || !str(app.name)) return null
  if (typeof e.revision !== 'number' || !Number.isInteger(e.revision) || e.revision < 0) return null
  if (!str(e.sha256, 64) || !/^[0-9a-f]{64}$/.test(e.sha256)) return null
  if (typeof e.bytes !== 'number' || !Number.isInteger(e.bytes) || e.bytes <= 0 || e.bytes > MAX_RECIPE_BYTES) return null
  return {
    file: e.file, platform: e.platform, revision: e.revision, sha256: e.sha256, bytes: e.bytes,
    app: { id: app.id, name: app.name, ...(str(app.versions, 120) ? { versions: app.versions } : {}) },
  }
}

/** The envelope as data, once its signature and shape have been checked; null with the reason otherwise. */
export function verifyEnvelope(raw: unknown, publicKeyPem = CATALOG_PUBLIC_KEY_PEM): { envelope: Envelope } | { problem: string } {
  if (!raw || typeof raw !== 'object') return { problem: 'the catalogue is not an object' }
  const env = raw as Record<string, unknown>
  if (!str(env.signature, 2000)) return { problem: 'the catalogue carries no signature' }
  if (!env.catalog || typeof env.catalog !== 'object') return { problem: 'the catalogue has no catalog' }
  let signed = false
  try {
    signed = crypto.verify(null, Buffer.from(canonicalJson(env.catalog)), publicKeyPem, Buffer.from(env.signature, 'base64'))
  } catch { signed = false }
  if (!signed) return { problem: 'the catalogue is not signed by Trilorah' }
  const c = env.catalog as Record<string, unknown>
  if (c.format !== CATALOG_FORMAT) return { problem: `the catalogue is format ${String(c.format)}; this Trilorah reads format ${CATALOG_FORMAT}` }
  if (!str(c.generatedAt, 40)) return { problem: 'the catalogue has no date' }
  if (!Array.isArray(c.recipes) || c.recipes.length > MAX_ENTRIES) return { problem: 'the catalogue lists no recipes, or too many' }
  const recipes: CatalogEntry[] = []
  const files = new Set<string>()
  for (const raw of c.recipes) {
    const entry = parseEntry(raw)
    if (!entry) return { problem: 'a catalogue entry is malformed' }
    if (files.has(entry.file)) return { problem: `the catalogue lists ${entry.file} twice` }
    files.add(entry.file)
    recipes.push(entry)
  }
  return { envelope: { catalog: { format: CATALOG_FORMAT, generatedAt: c.generatedAt, recipes }, signature: env.signature } }
}

/** The cached recipe file for an entry: "windows/easyworship.json" → recipes/windows__easyworship.json. */
export const cachedName = (file: string): string => file.replace(/\//g, '__')

export type Fetcher = (url: string, init: { signal: AbortSignal; headers: Record<string, string> }) => Promise<{ ok: boolean; status: number; arrayBuffer(): Promise<ArrayBuffer> }>

async function download(fetchImpl: Fetcher, url: string, max: number, userAgent: string): Promise<Uint8Array | { problem: string }> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS)
  try {
    const resp = await fetchImpl(url, { signal: ctrl.signal, headers: { 'User-Agent': userAgent, Accept: 'application/json' } })
    if (!resp.ok) return { problem: `${url} answered ${resp.status}` }
    const bytes = new Uint8Array(await resp.arrayBuffer())
    if (bytes.byteLength > max) return { problem: `${url} is larger than ${Math.round(max / 1024)} KiB` }
    return bytes
  } catch (e) {
    return { problem: ctrl.signal.aborted ? `${url} took longer than ${FETCH_TIMEOUT_MS / 1000} s` : `${url}: ${e instanceof Error ? e.message : String(e)}` }
  } finally { clearTimeout(timer) }
}

/** The catalogue on disk, if a verified one is cached. */
export function readCachedCatalog(dir: string, publicKeyPem = CATALOG_PUBLIC_KEY_PEM): Envelope | null {
  try {
    const checked = verifyEnvelope(JSON.parse(fs.readFileSync(path.join(dir, 'catalog.json'), 'utf8')), publicKeyPem)
    return 'envelope' in checked ? checked.envelope : null
  } catch { return null }
}

export interface RefreshOptions {
  url: string
  dir: string
  publicKeyPem?: string
  fetch?: Fetcher
  userAgent?: string
}

export interface RefreshResult {
  ok: boolean
  /** Recipe files written this time ("windows/easyworship.json"). */
  changed: string[]
  /** Cached files the new catalogue no longer lists. */
  removed: string[]
  /** How many entries the catalogue carries for this computer's and the other platform. */
  listed: number
  problem?: string
}

/**
 * Fetch the catalogue, check it, bring the cache up to date. Never throws:
 * the answer says what happened in one line, and on any failure the cache is
 * exactly what it was before.
 */
export async function refreshCatalog(opts: RefreshOptions): Promise<RefreshResult> {
  const publicKeyPem = opts.publicKeyPem ?? CATALOG_PUBLIC_KEY_PEM
  const fetchImpl: Fetcher = opts.fetch ?? ((url, init) => fetch(url, init))
  const userAgent = opts.userAgent ?? 'Trilorah (+https://trilorah.com)'
  const none = (problem: string): RefreshResult => ({ ok: false, changed: [], removed: [], listed: 0, problem })

  const envelopeBytes = await download(fetchImpl, opts.url, MAX_ENVELOPE_BYTES, userAgent)
  if (!(envelopeBytes instanceof Uint8Array)) return none(envelopeBytes.problem)
  let raw: unknown
  try { raw = JSON.parse(Buffer.from(envelopeBytes).toString('utf8')) } catch { return none('the catalogue is not JSON') }
  const checked = verifyEnvelope(raw, publicKeyPem)
  if ('problem' in checked) return none(checked.problem)
  const { envelope } = checked

  const recipesDir = path.join(opts.dir, 'recipes')
  const previous = readCachedCatalog(opts.dir, publicKeyPem)
  const had = new Map((previous?.catalog.recipes ?? []).map((e) => [e.file, e]))
  const pending: Array<{ file: string; bytes: Uint8Array }> = []
  for (const entry of envelope.catalog.recipes) {
    const cached = had.get(entry.file)
    const target = path.join(recipesDir, cachedName(entry.file))
    if (cached && cached.sha256 === entry.sha256 && fs.existsSync(target)) continue
    const bytes = await download(fetchImpl, new URL(entry.file, opts.url).toString(), MAX_RECIPE_BYTES, userAgent)
    if (!(bytes instanceof Uint8Array)) return none(bytes.problem)
    if (bytes.byteLength !== entry.bytes || sha256(bytes) !== entry.sha256) return none(`${entry.file} is not the file the catalogue describes`)
    let recipe: ReturnType<typeof parseRecipe>
    try { recipe = parseRecipe(JSON.parse(Buffer.from(bytes).toString('utf8'))) } catch { recipe = null }
    if (!recipe) return none(`${entry.file} is not a complete recipe`)
    if (recipe.app.id !== entry.app.id || recipe.platform !== entry.platform) return none(`${entry.file} is for a different app than the catalogue says`)
    pending.push({ file: entry.file, bytes })
  }

  try {
    fs.mkdirSync(recipesDir, { recursive: true })
    for (const p of pending) writeAtomically(path.join(recipesDir, cachedName(p.file)), p.bytes)
    writeAtomically(path.join(opts.dir, 'catalog.json'), Buffer.from(JSON.stringify(envelope, null, 2)))
  } catch (e) {
    return none(`the catalogue could not be saved: ${e instanceof Error ? e.message : String(e)}`)
  }

  const keep = new Set(envelope.catalog.recipes.map((e) => cachedName(e.file)))
  const removed: string[] = []
  try {
    for (const name of fs.readdirSync(recipesDir)) {
      if (keep.has(name) || !name.endsWith('.json')) continue
      try { fs.unlinkSync(path.join(recipesDir, name)); removed.push(name.replace(/__/g, '/')) } catch { /* next launch */ }
    }
  } catch { /* nothing cached */ }
  return { ok: true, changed: pending.map((p) => p.file), removed, listed: envelope.catalog.recipes.length }
}

function writeAtomically(file: string, bytes: Uint8Array) {
  const tmp = `${file}.${process.pid}.tmp`
  fs.writeFileSync(tmp, bytes)
  fs.renameSync(tmp, file)
}
