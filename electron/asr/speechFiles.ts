import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import manifest from './speechFiles.json'
import { speechSpaceWarning, type LocalSpeechId } from '../../shared/speechModels'

export const speechIds = Object.keys(manifest) as LocalSpeechId[]
export const isSpeechId = (id: unknown): id is LocalSpeechId => typeof id === 'string' && Object.hasOwn(manifest, id)
export const speechBytes = (id: LocalSpeechId) => manifest[id].reduce((n, file) => n + file.bytes, 0)
export function speechName(id: LocalSpeechId) {
  if (id === 'nemotron') return 'Nemotron 3.5'
  const [engine, size] = id.replace('.en', '').split('-')
  return [engine, size].map(s => s[0].toUpperCase() + s.slice(1)).join(' ') +
    (engine === 'whisper' ? (id.endsWith('.en') ? ' · English' : ' · Multilingual') : '')
}

// IDs are validated before any disk access. Keep old Whisper files in place.
const moonshineRelease = 'quantized_26_11_02'
const nemoRelease = 'sherpa-onnx-nemotron-3.5-asr-streaming-0.6b-560ms-int8-2026-06-11'
export function packLocation(root: string, id: LocalSpeechId) {
  if (!isSpeechId(id)) throw new Error('Unknown speech model.')
  if (id.startsWith('whisper-')) return path.join(root, manifest[id][0].name)
  return path.join(root, id === 'nemotron' ? nemoRelease : id + '-' + moonshineRelease)
}
function location(root: string, id: LocalSpeechId, name: string) {
  return id.startsWith('whisper-') ? packLocation(root, id) : path.join(packLocation(root, id), name)
}
function downloadRoot(id: LocalSpeechId) {
  if (id.startsWith('whisper-')) return 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main'
  if (id === 'nemotron') return 'https://huggingface.co/csukuangfj2/' + nemoRelease + '/resolve/main'
  return 'https://download.moonshine.ai/model/' + id.slice('moonshine-'.length) + '-streaming-en/' + moonshineRelease
}
export function isInstalled(root: string, id: LocalSpeechId) {
  try {
    return manifest[id].every(file => fs.statSync(location(root, id, file.name)).size === file.bytes)
  } catch { return false }
}

/** Measure the volume that will hold the staged model, including a relocated
 * models directory. Only walk up when the directory hasn't been created yet. */
export function freeSpeechBytes(root: string): number | null {
  let directory = root
  for (;;) {
    try {
      const { bavail, bsize } = fs.statfsSync(directory)
      const free = bavail * bsize
      return bsize > 0 && Number.isFinite(free) && free >= 0 ? free : null
    } catch (error) {
      const parent = path.dirname(directory)
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT' || parent === directory) return null
      directory = parent
    }
  }
}

export async function downloadPack(root: string, id: LocalSpeechId, signal: AbortSignal, progress: (pct: number) => void) {
  const target = packLocation(root, id)
  if (isInstalled(root, id)) return
  await fs.promises.mkdir(root, { recursive: true })
  const total = speechBytes(id)
  const stage = target + '.partial'
  const single = id.startsWith('whisper-')
  let received = 0
  let last = -1
  await fs.promises.rm(stage, { force: true, recursive: true })
  const warning = speechSpaceWarning(total, freeSpeechBytes(root))
  if (warning) throw new Error('Not enough storage for ' + speechName(id) + '. ' + warning)
  try {
    if (!single) await fs.promises.mkdir(stage)
    for (const file of manifest[id]) {
      const response = await fetch(downloadRoot(id) + '/' + file.name, { signal: AbortSignal.any([signal, AbortSignal.timeout(1_800_000)]) })
      if (!response.ok || !response.body) throw new Error('Speech download failed (HTTP ' + response.status + '). Try again.')
      const digest = createHash('sha256')
      let bytes = 0
      const verify = new Transform({
        transform(chunk: Buffer, _encoding, done) {
          bytes += chunk.length
          if (bytes > file.bytes) return done(new Error('Unexpected speech file size. Try again.'))
          received += chunk.length
          digest.update(chunk)
          const pct = Math.min(99, Math.floor(100 * received / total))
          if (pct !== last) { last = pct; progress(pct) }
          done(null, chunk)
        },
      })
      const dest = single ? stage : path.join(stage, file.name)
      await pipeline(Readable.fromWeb(response.body), verify, fs.createWriteStream(dest, { flags: 'wx' }), { signal })
      if (bytes !== file.bytes || digest.digest('hex') !== file.sha256) throw new Error('The speech model failed verification. Download it again.')
    }
    signal.throwIfAborted()
    // Never expose a partial pack. Only replace a broken copy after verification.
    if (fs.existsSync(target) && !single) await fs.promises.rm(target, { recursive: true })
    await fs.promises.rename(stage, target)
    progress(100)
  } finally {
    await fs.promises.rm(stage, { recursive: true, force: true })
  }
}
