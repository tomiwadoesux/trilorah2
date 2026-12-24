// Official wheels supply the native C libraries without a Python dependency.
// Bundle the small Vosk model for number cues alongside the libraries.
// Churches still choose and download their main speech pack separately.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { pipeline } from 'node:stream/promises'
import yauzl from 'yauzl'

const platforms = JSON.parse(fs.readFileSync(new URL('./moonshine-runtime.json', import.meta.url), 'utf8'))
const vosk = JSON.parse(fs.readFileSync(new URL('./vosk-runtime.json', import.meta.url), 'utf8'))
const platform = process.platform + '-' + process.arch
const base = fileURLToPath(new URL('../data/models/moonshine-runtime/', import.meta.url))
const dir = path.join(base, platform)
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const valid = manifest => Object.entries(manifest.files).every(([name, hash]) => {
  const file = path.join(dir, name)
  return fs.existsSync(file) && sha(fs.readFileSync(file)) === hash
})

async function ensureArchive(label, manifest) {
  if (valid(manifest)) return
  const response = await fetch(manifest.url, { signal: AbortSignal.timeout(180_000) })
  if (!response.ok) throw new Error('Could not fetch ' + label + ' (' + response.status + ')')
  const bytes = Buffer.from(await response.arrayBuffer())
  if (sha(bytes) !== manifest.sha256) throw new Error(label + ' archive failed verification')
  await new Promise((resolve, reject) => {
    yauzl.fromBuffer(bytes, { lazyEntries: true }, (err, zip) => {
      if (err) return reject(err)
      zip.on('error', reject).on('end', resolve)
      zip.on('entry', entry => {
        if (!Object.hasOwn(manifest.files, entry.fileName)) return zip.readEntry()
        zip.openReadStream(entry, (error, stream) => {
          if (error) return reject(error)
          const file = path.join(dir, entry.fileName)
          fs.mkdirSync(path.dirname(file), { recursive: true })
          pipeline(stream, fs.createWriteStream(file)).then(() => zip.readEntry(), reject)
        })
      })
      zip.readEntry()
    })
  })
  if (!valid(manifest)) throw new Error(label + ' files failed verification')
}

if (platforms[platform]) {
  if (!vosk[platform]) throw new Error('Missing Vosk library manifest for ' + platform)
  await ensureArchive('Moonshine runtime', platforms[platform])
  await ensureArchive('Vosk runtime', vosk[platform])
  await ensureArchive('Vosk English model', vosk.model)
  console.log('Verified Moonshine and Vosk for ' + platform)
} else {
  console.log('No Moonshine build for ' + platform + '. Whisper is available.')
}
