#!/usr/bin/env node
/**
 * Review the recipes churches offered for the catalogue (recipe_submissions).
 *
 *   node scripts/review-recipe-submissions.mjs                      list what is new
 *   node scripts/review-recipe-submissions.mjs --show 12            print one submission's recipe
 *   node scripts/review-recipe-submissions.mjs --take 12 --as easyworship-6   copy it into controller/recipes/shipped/<as>.json
 *   node scripts/review-recipe-submissions.mjs --decline 12 --note "duplicate of the shipped recipe"
 *
 * Reads with the project's secret key: SUPABASE_SECRET_KEY and NEXT_PUBLIC_SUPABASE_URL from
 * the environment or web/.env.local. A taken recipe still needs its `doors` reasons and a
 * rehearsal (controller/cli/rehearse.ts) before `npm run recipes:catalog` will take it; the
 * gate says what is missing.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const flag = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined }

function env(name) {
  if (process.env[name]) return process.env[name]
  try {
    const text = fs.readFileSync(path.join(root, 'web', '.env.local'), 'utf8')
    const line = text.split(/\r?\n/).find((l) => l.startsWith(`${name}=`))
    return line ? line.slice(name.length + 1).trim().replace(/^["']|["']$/g, '') : undefined
  } catch { return undefined }
}
const url = env('NEXT_PUBLIC_SUPABASE_URL')
const key = env('SUPABASE_SECRET_KEY') || env('SUPABASE_SERVICE_ROLE_KEY')
if (!url || !key) { console.error('Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (environment or web/.env.local).'); process.exit(2) }
const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }

async function rest(pathAndQuery, init = {}) {
  const res = await fetch(`${url}/rest/v1/${pathAndQuery}`, { ...init, headers: { ...headers, ...(init.headers ?? {}) } })
  if (!res.ok) { console.error(`${pathAndQuery}: ${res.status} ${await res.text()}`); process.exit(1) }
  return res.status === 204 ? null : res.json()
}

const id = flag('show') ?? flag('take') ?? flag('decline')
if (!id) {
  const rows = await rest('recipe_submissions?select=id,received_at,platform,app_name,app_version,trilorah_version,rehearsed,recipe&status=eq.new&order=received_at.desc&limit=100')
  if (!rows.length) { console.log('No new submissions.'); process.exit(0) }
  for (const r of rows) {
    const abilities = Object.keys(r.recipe?.abilities ?? {}).join(', ')
    console.log(`#${r.id}  ${r.received_at.slice(0, 10)}  ${r.app_name} ${r.app_version ?? '(version unknown)'}  ${r.platform}  Trilorah ${r.trilorah_version}${r.rehearsed ? '  rehearsed' : ''}\n      ${abilities}`)
  }
  process.exit(0)
}

const [row] = await rest(`recipe_submissions?select=*&id=eq.${encodeURIComponent(id)}`)
if (!row) { console.error(`no submission #${id}`); process.exit(1) }

if (flag('show')) {
  console.log(JSON.stringify({ ...row, recipe: undefined }, null, 2))
  console.log(JSON.stringify(row.recipe, null, 2))
  process.exit(0)
}

if (flag('decline')) {
  await rest(`recipe_submissions?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status: 'declined', reviewed_at: new Date().toISOString(), review_note: flag('note') ?? null }), headers: { Prefer: 'return=minimal' } })
  console.log(`#${id} declined`)
  process.exit(0)
}

const as = flag('as')
if (!as || !/^[a-z0-9][a-z0-9_-]*$/.test(as)) { console.error('--take needs --as <file-name> (lower-case letters, digits, - and _), e.g. --as easyworship-6'); process.exit(2) }
const recipe = row.recipe
const major = String(row.app_version ?? '').split('.')[0]
recipe.app = { ...recipe.app, ...(row.app_version ? { version: row.app_version } : {}), ...(recipe.app.versions ? {} : major ? { versions: `${major}.x` } : {}) }
recipe.revision = 1
recipe.taught = { by: 'trilorah', at: new Date().toISOString() }
// Reasons for low doors are ours to write after looking: leave the gate to ask for them.
const out = path.join(root, 'controller', 'recipes', 'shipped', `${as}.json`)
if (fs.existsSync(out)) { console.error(`${out} exists; pick another --as or move it away`); process.exit(2) }
fs.writeFileSync(out, JSON.stringify(recipe, null, 2) + '\n')
await rest(`recipe_submissions?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status: 'taken', reviewed_at: new Date().toISOString(), review_note: flag('note') ?? `shipped/${as}.json` }), headers: { Prefer: 'return=minimal' } })
console.log(`#${id} → ${path.relative(root, out)}\nNext: read it, add doors.<ability> reasons where the gate asks, rehearse it on the real app (npx tsx controller/cli/rehearse.ts "${row.app_name}"), add its row to shipped/README.md, then npm run recipes:catalog.`)
