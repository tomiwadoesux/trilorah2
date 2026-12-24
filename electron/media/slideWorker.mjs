// This module runs in a fresh child for each deck. Keep the WASM runtime, its
// process-wide loader hooks and the page bitmaps out of the live output process.
import { createReadStream, existsSync } from 'node:fs'
import { readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { extname, join, sep } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { createBrotliDecompress } from 'node:zlib'
import { PDFiumLibrary } from '@hyzyla/pdfium'
import { PNG } from 'pngjs'

const officeFormats = { '.ppt': 'ppt', '.pptx': 'pptx', '.odp': 'odp' }
const binaryOffice = Buffer.from('d0cf11e0a1b11ae1', 'hex')

// The converter already ships fallback fonts. Use the computer's own fonts
// when available, without bundling proprietary faces or copying them to disk.
async function localFonts() {
  const home = homedir()
  const dirs = process.platform === 'win32' ? [
    join(process.env.SystemRoot || 'C:\\Windows', 'Fonts'),
    join(process.env.LOCALAPPDATA || join(home, 'AppData', 'Local'), 'Microsoft', 'Windows', 'Fonts'),
  ] : process.platform === 'darwin' ? [
    '/System/Library/Fonts/Supplemental', '/System/Library/Fonts', '/Library/Fonts', join(home, 'Library/Fonts'),
  ] : ['/usr/share/fonts/truetype/msttcorefonts', join(home, '.local/share/fonts')]
  const common = /^(arial(?! unicode)|aptos|bahnschrift|bookman|calib|cambr|candara|comic|consol|constan|corbel|cour|georg|helvetica|impact|menlo|monaco|palat|segoeui|symbol|tahoma|times|treb|verdana|webding|wingding)/i
  const fonts = []
  let remaining = 64 * 1024 * 1024
  for (const dir of dirs) {
    const files = await readdir(dir, { withFileTypes: true }).catch(() => [])
    for (const file of files) {
      if (!file.isFile() || !/\.(ttf|otf|ttc)$/i.test(file.name)) continue
      if (!dir.startsWith(home + sep) && !common.test(file.name)) continue
      const source = join(dir, file.name)
      try {
        if ((await stat(source)).size > remaining) continue
        const data = await readFile(source)
        fonts.push({ filename: file.name, data })
        remaining -= data.length
      } catch { /* An optional font may be inaccessible. */ }
    }
  }
  return fonts
}

// Stream into the exact ArrayBuffer Emscripten will consume, without a second
// uncompressed copy or a persistent cache on the operator's computer.
async function unpack(file, size) {
  if (!Number.isSafeInteger(size) || size <= 0 || size > 256 * 1024 * 1024) {
    throw new Error('Invalid slide runtime size')
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  await pipeline(createReadStream(file), createBrotliDecompress({ chunkSize: 256 * 1024 }), async chunks => {
    for await (const chunk of chunks) {
      bytes.set(chunk, offset)
      offset += chunk.byteLength
    }
  })
  if (offset !== size) throw new Error('Incomplete slide runtime')
  return bytes.buffer
}

async function loadOfficeModule(loader, config) {
  // Use file URLs because the Office loader changes the working directory.
  const base = import.meta.resolve('@matbee/libreoffice-converter/wasm/loader')
  const manifest = new URL('sizes.json', base)
  // In development the npm package contains the original, uncompressed files.
  if (!existsSync(manifest)) return loader.createModule(config)
  const sizes = JSON.parse(await readFile(manifest, 'utf8'))
  const wasmBinary = await unpack(new URL('soffice.wasm.br', base), sizes['soffice.wasm'])
  let data = await unpack(new URL('soffice.data.br', base), sizes['soffice.data'])
  return loader.createModule({
    ...config,
    wasmBinary,
    getPreloadedPackage(_name, size) {
      if (data?.byteLength !== size) throw new Error('Mismatched slide runtime data')
      const contents = data
      data = undefined
      return contents
    },
  })
}

async function toPdf(input, ext) {
  if (ext === '.pdf') {
    if (!input.subarray(0, 1024).includes('%PDF-')) throw new Error('Invalid PDF')
    return input
  }
  const format = officeFormats[ext]
  if (!format) throw new Error('Unsupported file format')
  if (input.subarray(0, 8).equals(binaryOffice) && format !== 'ppt') throw new Error('Protected file')
  if (format === 'ppt' ? !input.subarray(0, 8).equals(binaryOffice) : input.readUInt32LE(0) !== 0x04034b50) {
    throw new Error('Invalid presentation')
  }
  const { createConverter } = await import('@matbee/libreoffice-converter')
  const { default: wasmLoader } = await import('@matbee/libreoffice-converter/wasm/loader')
  // Configure the converter's in-memory fontconfig before it scans the fonts.
  // "accept" keeps a real Aptos face first. The default fallback is wide enough
  // to wrap lines and clip content in many recent PowerPoint presentations.
  const loader = {
    async createModule(config) {
      const module = await loadOfficeModule(wasmLoader, config)
      const aliases = ['Aptos', 'Aptos Display'].map(family =>
        `<alias binding="strong"><family>${family}</family><accept><family>Carlito</family></accept></alias>`)
      module.FS.writeFile('/instdir/share/fontconfig/conf.d/01-trilorah.conf',
        `<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd"><fontconfig>${aliases.join('')}</fontconfig>`)
      return module
    },
  }
  const converter = await createConverter({ wasmLoader: loader, fonts: await localFonts() })
  try {
    const off = { type: 'boolean', value: 'false' }
    const { data } = await converter.convert(input, {
      inputFormat: format, outputFormat: 'pdf',
      filterOptions: JSON.stringify({
        UseLosslessCompression: { type: 'boolean', value: 'true' },
        ReduceImageResolution: off, ExportHiddenSlides: off, ExportNotesPages: off, ExportNotes: off,
      }),
    }, 'presentation.' + format)
    return data
  } finally {
    await converter.destroy()
  }
}

async function render(page, file, maxWidth, maxHeight) {
  const { originalWidth: w, originalHeight: h } = page.getOriginalSize()
  if (!(w > 0 && h > 0 && Number.isFinite(w + h))) throw new Error('Invalid page dimensions')
  const scale = Math.min(maxWidth / w, maxHeight / h)
  const width = Math.max(1, Math.round(w * scale))
  const height = Math.max(1, Math.round(h * scale))
  const { data } = await page.render({ width, height, colorSpace: 'RGBA', render: 'bitmap' })
  const pixels = Buffer.from(data.buffer, data.byteOffset, data.byteLength)
  const png = PNG.sync.write({ data: pixels, width, height }, { filterType: 1, deflateLevel: 3 })
  await writeFile(file, png, { flag: 'wx' })
}

async function convert({ source, output, uhd }) {
  const pdf = await toPdf(await readFile(source), extname(source).toLowerCase())
  const library = await PDFiumLibrary.init()
  const texts = []
  let doc
  try {
    doc = await library.loadDocument(pdf)
    const total = doc.getPageCount()
    if (!total) throw new Error('Empty presentation')
    for (let n = 1; n <= total; n++) {
      process.send({ kind: 'page', page: n, total })
      const page = doc.getPage(n - 1)
      try {
        await render(page, join(output, 'slide-' + n + '.png'), uhd ? 3840 : 1920, uhd ? 2160 : 1080)
        await render(page, join(output, 'thumb-' + n + '.png'), 384, 216)
        let text = ''
        try { text = page.getText() } catch { /* A page can be displayable without searchable text. */ }
        texts.push(text.replace(/\s+/g, ' ').trim().slice(0, 16000))
      } finally {
        page.close()
      }
    }
    return texts
  } finally {
    doc?.destroy()
    library.destroy()
  }
}

// Deliver the result before terminating the converter's remaining WASM threads.
process.once('disconnect', () => process.exit(1))
process.once('message', async job => {
  try {
    const texts = await convert(job)
    process.send({ kind: 'done', texts }, () => process.exit(0))
  } catch (error) {
    const reason = /password|protected file|unsupported security scheme/i.test(error?.message)
      ? 'protected' : error?.code === 'ENOSPC' ? 'space' : 'unreadable'
    console.error('Slide import failed', error?.message)
    process.send({ kind: 'failed', reason }, () => process.exit(1))
  }
})
process.send({ kind: 'ready' })
