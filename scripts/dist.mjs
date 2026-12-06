#!/usr/bin/env node
/**
 * Build an installer, the same on every shell:
 *
 *   node scripts/dist.mjs                                   Trilorah (electron-builder.yml)
 *   node scripts/dist.mjs --dir                             unpacked, for a look
 *   node scripts/dist.mjs --config electron-builder.listen.yml [--dir]   Trilorah Listen
 *
 * The steps are the ones `npm run dist` always did — fetch the allusion models, bake the
 * service keys into the source, build, run electron-builder — with the one difference that
 * matters: the keys are put back whatever happens, in a `finally`, not after a `;`. npm runs
 * scripts through cmd.exe on Windows, where `;` is not a separator: the old one-liners handed
 * "dir;" and "restore" to electron-builder as arguments and left the real keys sitting in
 * the working tree (found 2026-12-04).
 */
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx'
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'

function run(file, runArgs, what) {
  console.log(`\n▶ ${what}`)
  // Windows runs these through cmd.exe (npm.cmd and npx.cmd need it), which
  // concatenates rather than escapes: a node.exe under "C:\Program Files"
  // became 'C:\Program' and the bake step died before the build (2026-12-06).
  const shell = process.platform === 'win32'
  const r = spawnSync(shell && file.includes(' ') ? `"${file}"` : file, runArgs, { cwd: root, stdio: 'inherit', shell })
  if (r.status !== 0) throw new Error(`${what} failed (exit ${r.status ?? r.signal})`)
}

let baked = false
try {
  run(npm, ['run', 'passages:model'], 'the allusion models')
  run(process.execPath, ['scripts/write-service-defaults.mjs'], 'baking the service keys')
  baked = true
  run(npm, ['run', 'build'], 'the build')
  run(npx, ['electron-builder', ...args], `electron-builder ${args.join(' ')}`.trim())
} catch (e) {
  console.error(`\n✗ ${e instanceof Error ? e.message : String(e)}`)
  process.exitCode = 1
} finally {
  if (baked) run(process.execPath, ['scripts/write-service-defaults.mjs', '--restore'], 'putting the keys back')
}
