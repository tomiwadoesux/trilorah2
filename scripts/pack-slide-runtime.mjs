// electron-builder afterPack, for the main desktop app only. Keep the npm
// install intact so development and subsequent builds still use stock files.
import { createReadStream, createWriteStream } from 'node:fs'
import { copyFile, mkdir, readdir, stat, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { constants, createBrotliCompress } from 'node:zlib'

const require = createRequire(import.meta.url)
const office = '@matbee/libreoffice-converter'

async function compress(input, output) {
  const { size } = await stat(input)
  await pipeline(
    createReadStream(input),
    createBrotliCompress({ params: {
      [constants.BROTLI_PARAM_QUALITY]: 8,
      [constants.BROTLI_PARAM_LGWIN]: 24,
      [constants.BROTLI_PARAM_SIZE_HINT]: size,
    } }),
    createWriteStream(output),
  )
  return size
}

// Copy only the entry points used by the worker. The regular package.json
// files preserve ESM resolution and the packages' original export maps.
async function stage(modules, name, files, jsTree) {
  const source = dirname(require.resolve(name + '/package.json'))
  const dest = join(modules, name)
  const paths = ['package.json', ...files]
  if (jsTree) {
    const entries = await readdir(join(source, jsTree), { recursive: true })
    paths.push(...entries.filter(file => file.endsWith('.js')).map(file => join(jsTree, file)))
  }
  for (const file of paths) {
    const target = join(dest, file)
    await mkdir(dirname(target), { recursive: true })
    await copyFile(join(source, file), target)
  }
  return { source, dest }
}

export default async function packSlideRuntime({ appOutDir, packager }) {
  const modules = join(packager.getResourcesDir(appOutDir), 'app.asar.unpacked', 'node_modules')
  await stage(modules, '@hyzyla/pdfium', [
    'LICENSE.md', 'THIRD_PARTY_NOTICES.md', 'dist/index.esm.js', 'dist/pdfium.wasm',
  ])
  await stage(modules, 'pngjs', ['LICENSE'], 'lib')
  await stage(modules, 'zod', ['LICENSE', 'index.js'], 'v4')
  const { source, dest } = await stage(modules, office, [
    'dist/index.js', 'wasm/loader.cjs', 'wasm/soffice.cjs', 'wasm/soffice.js',
    'wasm/soffice.worker.cjs', 'wasm/soffice.worker.js',
  ])
  // The worker allocates one buffer of the original size per payload. Both
  // the complete WASM program and its bundled fonts stay available offline.
  const sizes = {}
  for (const name of ['soffice.wasm', 'soffice.data']) {
    sizes[name] = await compress(join(source, 'wasm', name), join(dest, 'wasm', name + '.br'))
  }
  await writeFile(join(dest, 'wasm', 'sizes.json'), JSON.stringify(sizes))
}
