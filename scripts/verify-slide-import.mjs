// Exercise the installed Electron runtime and its unpacked resources, without
// taking a dependency on an office program, Poppler or the machine's Node.
import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, existsSync } from 'node:fs'
import { mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import { createBrotliDecompress } from 'node:zlib'
import { listPackage } from '@electron/asar'

const mac = process.platform === 'darwin'
const root = resolve(process.argv[2] || (mac ? 'release/mac-arm64/Trilorah.app/Contents' : 'release/win-unpacked'))
const exe = join(root, mac ? 'MacOS/Trilorah' : 'Trilorah.exe')
const resources = join(root, mac ? 'Resources' : 'resources')
const unpacked = join(resources, 'app.asar.unpacked')
const worker = join(unpacked, 'electron/media/slideWorker.mjs')
const office = '@matbee/libreoffice-converter'
const modules = join(unpacked, 'node_modules')
const wasm = join(modules, office, 'wasm')

// A successful import could mask a second, uncompressed copy in app.asar.
const archive = listPackage(join(resources, 'app.asar')).map(file => file.replaceAll('\\', '/'))
let bytes = (await stat(worker)).size
for (const pkg of [office, '@hyzyla/pdfium', 'zod', 'pngjs']) {
  assert(!archive.some(file => file.startsWith('/node_modules/' + pkg + '/')), 'Duplicate slide package in app.asar: ' + pkg)
  const dir = join(modules, pkg)
  for (const entry of await readdir(dir, { recursive: true, withFileTypes: true })) {
    if (entry.isFile()) bytes += (await stat(join(entry.parentPath, entry.name))).size
  }
}
console.log('Packaged slide runtime:', (bytes / 1e6).toFixed(2), 'MB')
assert(bytes < 66_000_000, 'Packaged slide runtime grew beyond the 65 MB target')

// Check that compression preserved the complete engine, including the fonts.
const loader = import.meta.resolve('@matbee/libreoffice-converter/wasm/loader')
const sizes = JSON.parse(await readFile(join(wasm, 'sizes.json'), 'utf8'))
for (const name of ['soffice.wasm', 'soffice.data']) {
  const original = new URL(name, loader)
  assert(!existsSync(join(wasm, name)), 'Uncompressed copy of ' + name)
  assert.equal(sizes[name], (await stat(original)).size)
  const expected = createHash('sha256')
  const actual = createHash('sha256')
  await pipeline(createReadStream(original), expected)
  await pipeline(createReadStream(join(wasm, name + '.br')), createBrotliDecompress(), actual)
  assert.equal(actual.digest('hex'), expected.digest('hex'), name + ' differs from the installed package')
}

for (const ext of ['pdf', 'pptx']) {
  const source = fileURLToPath(new URL('../electron/media/fixtures/sunday.' + ext, import.meta.url))
  const output = await mkdtemp(join(tmpdir(), 'trilorah-check-'))
  try {
    const texts = await new Promise((accept, reject) => {
      const child = fork(worker, [], {
        cwd: output, execPath: exe, execArgv: [],
        env: { ...process.env, NODE_PATH: '', ELECTRON_RUN_AS_NODE: '1', PATH: '' },
      })
      const timer = setTimeout(() => child.kill('SIGKILL'), 150000)
      let pages
      child.on('message', msg => {
        if (msg.kind === 'ready') child.send({ source, output, uhd: false })
        if (msg.kind === 'done') pages = msg.texts
      })
      child.once('error', reject)
      child.once('close', code => {
        clearTimeout(timer)
        if (code === 0 && pages) accept(pages)
        else reject(new Error('Packaged ' + ext + ' conversion failed (' + code + ')'))
      })
    })
    assert.equal(texts.length, 2)
    assert.match(texts[0], /^Welcome/)
    assert.match(texts[1], /^See you on Sunday/)
    assert.doesNotMatch(texts.join(' '), /Hidden|Private/)
    for (const n of [1, 2]) {
      for (const kind of ['slide', 'thumb']) {
        const image = await readFile(join(output, kind + '-' + n + '.png'))
        const factor = kind === 'thumb' ? 5 : 1
        assert.equal(image.toString('ascii', 1, 4), 'PNG')
        assert.equal(image.readUInt32BE(16), (ext === 'pdf' ? 1440 : 1920) / factor)
        assert.equal(image.readUInt32BE(20), 1080 / factor)
      }
    }
    console.log('Packaged', ext, 'import passed')
  } finally {
    await rm(output, { recursive: true, force: true })
  }
}
