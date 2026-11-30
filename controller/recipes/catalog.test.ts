import { describe, expect, it, beforeEach, afterEach } from 'vitest'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { canonicalJson, refreshCatalog, sha256, signCatalog, verifyEnvelope, type Catalog, type Fetcher } from './catalog'
import { loadRecipes } from './store'

const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519')
const PRIVATE = privateKey.export({ type: 'pkcs8', format: 'pem' }) as string
const PUBLIC = publicKey.export({ type: 'spki', format: 'pem' }) as string
const OTHER_PUBLIC = crypto.generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'pem' }) as string

const URL_BASE = 'https://example.test/controller/recipes/'

function recipe(appId: string, name: string, extra: Record<string, unknown> = {}) {
  return {
    format: 1, platform: 'windows', app: { id: appId, name, ...(extra.app as object ?? {}) },
    abilities: { show: [{ role: 'Button', name: 'Go Live', action: { do: 'press' } }] },
    taught: { by: 'trilorah', at: '2026-11-30T00:00:00.000Z' },
    ...Object.fromEntries(Object.entries(extra).filter(([k]) => k !== 'app')),
  }
}

/** A site: recipe files by relative path, and the catalogue that describes them. */
function site(files: Record<string, unknown>, sign = PRIVATE, tamper?: (c: Catalog) => void) {
  const encoded = Object.fromEntries(Object.entries(files).map(([file, body]) => [file, Buffer.from(JSON.stringify(body))]))
  const catalog: Catalog = {
    format: 1, generatedAt: '2026-11-30T20:00:00.000Z',
    recipes: Object.entries(encoded).map(([file, bytes]) => {
      const body = files[file] as { platform: 'windows'; app: { id: string; name: string; versions?: string }; revision?: number }
      return { file, platform: body.platform, app: body.app, revision: body.revision ?? 0, sha256: sha256(bytes), bytes: bytes.byteLength }
    }),
  }
  tamper?.(catalog)
  const envelope = signCatalog(catalog, sign)
  const calls: string[] = []
  const fetch: Fetcher = async (url) => {
    calls.push(url)
    const rel = url.slice(URL_BASE.length)
    const bytes = rel === 'catalog.json' ? Buffer.from(JSON.stringify(envelope)) : encoded[rel]
    if (!bytes) return { ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) }
    return { ok: true, status: 200, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }
  }
  return { fetch, calls, envelope }
}

let dir: string
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'trilorah-catalog-')) })
afterEach(() => { fs.rmSync(dir, { recursive: true, force: true }) })

const refresh = (fetch: Fetcher) => refreshCatalog({ url: URL_BASE + 'catalog.json', dir, publicKeyPem: PUBLIC, fetch })
const cachedFiles = () => { try { return fs.readdirSync(path.join(dir, 'recipes')).sort() } catch { return [] } }

describe('canonical JSON', () => {
  it('sorts keys at every level and drops undefined, so a re-serialised catalogue signs the same', () => {
    expect(canonicalJson({ b: [{ z: 1, a: undefined }], a: 'x' })).toBe('{"a":"x","b":[{"z":1}]}')
  })
})

describe('verifyEnvelope', () => {
  it('accepts what the key signed and names what is wrong otherwise', () => {
    const { envelope } = site({ 'windows/ew.json': recipe('EasyWorship.exe', 'EasyWorship') })
    expect('envelope' in verifyEnvelope(envelope, PUBLIC)).toBe(true)
    expect(verifyEnvelope(envelope, OTHER_PUBLIC)).toEqual({ problem: 'the catalogue is not signed by Trilorah' })
    const edited = { ...envelope, catalog: { ...envelope.catalog, generatedAt: '2030-01-01T00:00:00.000Z' } }
    expect(verifyEnvelope(edited, PUBLIC)).toEqual({ problem: 'the catalogue is not signed by Trilorah' })
    expect(verifyEnvelope({ catalog: envelope.catalog }, PUBLIC)).toEqual({ problem: 'the catalogue carries no signature' })
  })

  it('refuses a file path that could leave the recipes folder, even when signed', () => {
    const { envelope } = site({ 'windows/ew.json': recipe('EasyWorship.exe', 'EasyWorship') }, PRIVATE, (c) => { c.recipes[0].file = '../../settings.json' })
    expect(verifyEnvelope(envelope, PUBLIC)).toEqual({ problem: 'a catalogue entry is malformed' })
  })
})

describe('refreshCatalog', () => {
  it('fetches, checks and caches every listed recipe, and the store then serves them', async () => {
    const { fetch } = site({ 'windows/ew.json': recipe('EasyWorship.exe', 'EasyWorship'), 'windows/ms.json': recipe('MediaShout 7.exe', 'MediaShout') })
    const r = await refresh(fetch)
    expect(r).toEqual({ ok: true, changed: ['windows/ew.json', 'windows/ms.json'], removed: [], listed: 2 })
    expect(cachedFiles()).toEqual(['windows__ew.json', 'windows__ms.json'])
    const loaded = loadRecipes({ catalogDir: dir, taughtDir: path.join(dir, 'none'), shippedDir: path.join(dir, 'none'), platform: 'win32' })
    expect(loaded.map((l) => [l.id, l.source])).toEqual([['app:EasyWorship.exe', 'catalog'], ['app:MediaShout 7.exe', 'catalog']])
  })

  it('downloads nothing it already has, and only what changed', async () => {
    const first = site({ 'windows/ew.json': recipe('EasyWorship.exe', 'EasyWorship'), 'windows/ms.json': recipe('MediaShout 7.exe', 'MediaShout') })
    await refresh(first.fetch)
    const again = site({ 'windows/ew.json': recipe('EasyWorship.exe', 'EasyWorship'), 'windows/ms.json': recipe('MediaShout 7.exe', 'MediaShout') })
    expect((await refresh(again.fetch)).changed).toEqual([])
    expect(again.calls).toEqual([URL_BASE + 'catalog.json'])
    const changed = site({ 'windows/ew.json': recipe('EasyWorship.exe', 'EasyWorship', { revision: 2 }), 'windows/ms.json': recipe('MediaShout 7.exe', 'MediaShout') })
    expect((await refresh(changed.fetch)).changed).toEqual(['windows/ew.json'])
    expect(changed.calls).toEqual([URL_BASE + 'catalog.json', URL_BASE + 'windows/ew.json'])
  })

  it('removes what the new catalogue no longer lists', async () => {
    await refresh(site({ 'windows/ew.json': recipe('EasyWorship.exe', 'EasyWorship'), 'windows/old.json': recipe('Old.exe', 'Old') }).fetch)
    const r = await refresh(site({ 'windows/ew.json': recipe('EasyWorship.exe', 'EasyWorship') }).fetch)
    expect(r.removed).toEqual(['windows/old.json'])
    expect(cachedFiles()).toEqual(['windows__ew.json'])
  })

  it('leaves the cache untouched when the signature is wrong', async () => {
    await refresh(site({ 'windows/ew.json': recipe('EasyWorship.exe', 'EasyWorship') }).fetch)
    const before = fs.readFileSync(path.join(dir, 'catalog.json'), 'utf8')
    const forged = site({ 'windows/ew.json': recipe('EasyWorship.exe', 'Forged') }, crypto.generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' }) as string)
    const r = await refresh(forged.fetch)
    expect(r.ok).toBe(false)
    expect(r.problem).toBe('the catalogue is not signed by Trilorah')
    expect(fs.readFileSync(path.join(dir, 'catalog.json'), 'utf8')).toBe(before)
    expect(forged.calls).toEqual([URL_BASE + 'catalog.json'])
  })

  it('leaves the cache untouched when a file is not what the catalogue describes', async () => {
    await refresh(site({ 'windows/ew.json': recipe('EasyWorship.exe', 'EasyWorship') }).fetch)
    const { fetch } = site({ 'windows/ew.json': recipe('EasyWorship.exe', 'EasyWorship', { revision: 3 }), 'windows/ms.json': recipe('MediaShout 7.exe', 'MediaShout') }, PRIVATE, (c) => { c.recipes[1].sha256 = '0'.repeat(64) })
    const r = await refresh(fetch)
    expect(r.ok).toBe(false)
    expect(r.problem).toBe('windows/ms.json is not the file the catalogue describes')
    expect(cachedFiles()).toEqual(['windows__ew.json'])
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'recipes', 'windows__ew.json'), 'utf8')).revision).toBeUndefined()
  })

  it('refuses a recipe whose app is not the one the catalogue entry names', async () => {
    const { fetch } = site({ 'windows/ew.json': recipe('EasyWorship.exe', 'EasyWorship') }, PRIVATE, (c) => { c.recipes[0].app.id = 'Other.exe' })
    expect((await refresh(fetch)).problem).toBe('windows/ew.json is for a different app than the catalogue says')
  })

  it('says so when the site is unreachable or answers an error', async () => {
    const down: Fetcher = async () => { throw new Error('getaddrinfo ENOTFOUND') }
    expect((await refresh(down)).problem).toContain('ENOTFOUND')
    const missing: Fetcher = async () => ({ ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) })
    expect((await refresh(missing)).problem).toBe(URL_BASE + 'catalog.json answered 404')
    expect(cachedFiles()).toEqual([])
  })
})

describe('loadRecipes with a catalogue', () => {
  it('lets taught beat catalogue beat shipped, one recipe per app', async () => {
    await refresh(site({ 'windows/ew.json': recipe('EasyWorship.exe', 'EasyWorship (catalogue)'), 'windows/ms.json': recipe('MediaShout 7.exe', 'MediaShout (catalogue)') }).fetch)
    const taught = path.join(dir, 'taught'), shipped = path.join(dir, 'shipped')
    fs.mkdirSync(taught); fs.mkdirSync(shipped)
    fs.writeFileSync(path.join(taught, 'ew.json'), JSON.stringify(recipe('EasyWorship.exe', 'EasyWorship (taught)')))
    fs.writeFileSync(path.join(shipped, 'ms.json'), JSON.stringify(recipe('MediaShout 7.exe', 'MediaShout (shipped)')))
    fs.writeFileSync(path.join(shipped, 'zw.json'), JSON.stringify(recipe('ZionWorx.exe', 'ZionWorx (shipped)')))
    const names = loadRecipes({ catalogDir: dir, taughtDir: taught, shippedDir: shipped, platform: 'win32' }).map((l) => `${l.recipe.app.name} ${l.source}`).sort()
    expect(names).toEqual(['EasyWorship (taught) taught', 'MediaShout (catalogue) catalog', 'ZionWorx (shipped) shipped'])
  })

  it('picks the catalogue recipe written for the running version, or the one for any version', async () => {
    await refresh(site({
      'windows/ew7.json': recipe('EasyWorship.exe', 'EasyWorship 7', { app: { versions: '>=7 <8' }, revision: 4 }),
      'windows/ew6.json': recipe('EasyWorship.exe', 'EasyWorship 6', { app: { versions: '6.x' }, revision: 1 }),
      'windows/ew.json': recipe('EasyWorship.exe', 'EasyWorship any', { revision: 2 }),
    }).fetch)
    const pick = (appVersions?: Record<string, string>) => loadRecipes({ catalogDir: dir, taughtDir: path.join(dir, 'none'), shippedDir: path.join(dir, 'none'), platform: 'win32', appVersions })[0].recipe.app.name
    expect(pick({ 'EasyWorship.exe': '7.4.2.12' })).toBe('EasyWorship 7')
    expect(pick({ 'EasyWorship.exe': '6.7.1' })).toBe('EasyWorship 6')
    expect(pick({ 'EasyWorship.exe': '8.0.1' })).toBe('EasyWorship any')
    expect(pick()).toBe('EasyWorship any')
  })
})
