#!/usr/bin/env node
/**
 * Publish the shipped recipes as Trilorah's signed recipe catalogue.
 *
 *   npm run recipes:catalog              build web/public/controller/recipes from controller/recipes/shipped
 *   npm run recipes:catalog -- --check   only report what would change (no key needed)
 *   node scripts/build-recipe-catalog.mjs --keygen   make a new signing key pair (once)
 *
 * The private key is read from $TRILORAH_RECIPE_KEY_FILE or ~/.trilorah/recipe-signing.pem
 * and never enters the repository; its public half is controller/recipes/catalogKey.ts.
 * The envelope's signature covers the canonical JSON of `catalog` (keys sorted at every
 * level, no whitespace, undefined dropped) — the same bytes controller/recipes/catalog.ts
 * checks, so the two must agree.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const shippedDir = path.join(root, 'controller', 'recipes', 'shipped')
const outDir = path.join(root, 'web', 'public', 'controller', 'recipes')
const keyFile = process.env.TRILORAH_RECIPE_KEY_FILE || path.join(os.homedir(), '.trilorah', 'recipe-signing.pem')
const args = new Set(process.argv.slice(2))

function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().filter((k) => value[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(',')}}`
  }
  return JSON.stringify(value)
}

// The ladder of doors, as controller/recipes/schema.ts ranks them (steadiest first).
const DOORS = ['api', 'hotkey', 'accessible', 'structural', 'message', 'pointer']
function doorOf(step) {
  const a = step.action ?? {}
  if (a.do === 'wait') return null
  if (a.do === 'key') return 'hotkey'
  if (a.do === 'menu') return 'accessible'
  if (a.via === 'message') return 'message'
  if (a.do === 'press' && (a.via === 'click' || a.at)) return 'pointer'
  return step.name || step.id ? 'accessible' : 'structural'
}
function worstDoor(steps) {
  let worst = null
  for (const step of steps) { const d = doorOf(step); if (d && (!worst || DOORS.indexOf(d) > DOORS.indexOf(worst))) worst = d }
  return worst
}

if (args.has('--keygen')) {
  if (fs.existsSync(keyFile)) { console.error(`${keyFile} exists; move it away first if you mean to replace the key.`); process.exit(2) }
  fs.mkdirSync(path.dirname(keyFile), { recursive: true })
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519')
  fs.writeFileSync(keyFile, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 })
  fs.writeFileSync(`${keyFile}.pub`, publicKey.export({ type: 'spki', format: 'pem' }))
  console.log(`Private key: ${keyFile} (back it up; it is not in git)\nPublic key for controller/recipes/catalogKey.ts:\n${publicKey.export({ type: 'spki', format: 'pem' })}`)
  process.exit(0)
}

const entries = []
const files = []
for (const name of fs.readdirSync(shippedDir).filter((n) => n.endsWith('.json')).sort()) {
  // Hashed and published as LF whatever the checkout's line endings: git stores these
  // files as LF (.gitattributes), and the hash must be of the bytes the site serves.
  const raw = Buffer.from(fs.readFileSync(path.join(shippedDir, name), 'utf8').replace(/\r\n/g, '\n'))
  let recipe
  try { recipe = JSON.parse(raw.toString('utf8')) } catch { console.error(`${name}: not JSON`); process.exit(1) }
  if (recipe.format !== 1 || !['windows', 'macos'].includes(recipe.platform) || !recipe.app?.id || !recipe.app?.name || !recipe.abilities?.show) {
    console.error(`${name}: not a complete recipe (format, platform, app.id, app.name, abilities.show)`); process.exit(1)
  }
  if (!/^[a-z0-9][a-z0-9_-]*\.json$/.test(name)) { console.error(`${name}: file names are lower-case letters, digits, - and _`); process.exit(1) }
  // The gate (controller/recipes/shipped.test.ts applies the same rules): a version range, a
  // revision, and a reason for every ability that goes below the accessible rung of the ladder.
  if (!recipe.app.versions) { console.error(`${name}: app.versions must say which versions it is for ("7.x")`); process.exit(1) }
  if (!Number.isInteger(recipe.revision) || recipe.revision < 1) { console.error(`${name}: revision must be 1 or more`); process.exit(1) }
  for (const [ability, steps] of Object.entries(recipe.abilities)) {
    const door = worstDoor(steps)
    if (door && DOORS.indexOf(door) > DOORS.indexOf('accessible') && !recipe.doors?.[ability]) {
      console.error(`${name}: ${ability} goes through the ${door} door; doors.${ability} must say why nothing higher works`); process.exit(1)
    }
  }
  const file = `${recipe.platform}/${name}`
  // The published bytes are the file as committed, so the hash in the catalogue is the hash of what is served.
  entries.push({
    file, platform: recipe.platform,
    app: { id: recipe.app.id, name: recipe.app.name, ...(recipe.app.versions ? { versions: recipe.app.versions } : {}) },
    revision: Number.isInteger(recipe.revision) ? recipe.revision : 0,
    sha256: crypto.createHash('sha256').update(raw).digest('hex'), bytes: raw.byteLength,
  })
  files.push({ file, raw })
}
const seen = new Map()
for (const e of entries) {
  const key = `${e.platform} ${e.app.id} ${e.app.versions ?? '*'}`
  if (seen.has(key)) { console.error(`${e.file} and ${seen.get(key)} are both for ${key}; give each its own app.versions`); process.exit(1) }
  seen.set(key, e.file)
}

const previous = (() => { try { return JSON.parse(fs.readFileSync(path.join(outDir, 'catalog.json'), 'utf8')).catalog } catch { return null } })()
const before = new Map((previous?.recipes ?? []).map((e) => [e.file, e.sha256]))
const changed = entries.filter((e) => before.get(e.file) !== e.sha256).map((e) => e.file)
const gone = [...before.keys()].filter((f) => !entries.some((e) => e.file === f))
for (const f of changed) console.log(`${before.has(f) ? 'changed' : 'new    '} ${f}`)
for (const f of gone) console.log(`removed ${f}`)
if (!changed.length && !gone.length) console.log(`${entries.length} recipes, none changed`)
if (args.has('--check')) process.exit(0)

let privateKey
try { privateKey = fs.readFileSync(keyFile, 'utf8') } catch {
  console.error(`No signing key at ${keyFile}. Set TRILORAH_RECIPE_KEY_FILE, or make one with --keygen.`); process.exit(2)
}
const catalog = { format: 1, generatedAt: new Date().toISOString(), recipes: entries }
const signature = crypto.sign(null, Buffer.from(canonicalJson(catalog)), privateKey).toString('base64')

fs.rmSync(outDir, { recursive: true, force: true })
for (const { file, raw } of files) {
  fs.mkdirSync(path.join(outDir, path.dirname(file)), { recursive: true })
  fs.writeFileSync(path.join(outDir, file), raw)
}
fs.writeFileSync(path.join(outDir, 'catalog.json'), JSON.stringify({ catalog, signature }, null, 2) + '\n')
console.log(`Wrote ${entries.length} recipes and catalog.json to ${path.relative(root, outDir)}`)
