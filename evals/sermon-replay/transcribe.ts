/** Process the labelled PCM without the live backlog limit. Store the private
 * transcript with its position in the audio stream, never in the repo. */
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { openEngine } from '../../electron/asr/streamingEngine'
import { speechHints } from '../../electron/asr/speechHints'
import { packLocation, isInstalled } from '../../electron/asr/speechFiles'
import labels from './nigeria.json'

const [file, models, output] = process.argv.slice(2)
assert.ok(output, 'Usage: transcribe.ts WAV MODELS PRIVATE.jsonl')
const id = 'moonshine-small'
assert.ok(isInstalled(models, id), 'Install Moonshine Small first')
const wav = fs.readFileSync(file)
const wavSha256 = createHash('sha256').update(wav).digest('hex')
assert.equal(wavSha256, labels.replayWavSha256, 'Use the labelled PCM from prepare.py --nigeria')
const data = wav.indexOf('data')
const pcm = wav.subarray(data + 8, data + 8 + wav.readUInt32LE(data + 4))
const out = fs.openSync(output, 'wx', 0o600)
let cursor = 0
function log(kind: string, item: unknown) {
  fs.writeSync(out, JSON.stringify({ kind, pcmMs: cursor / 32, item }) + '\n')
}
try {
  const engine = openEngine({
    id, directory: packLocation(models, id), language: 'en-US',
    runtime: path.resolve('data/models/moonshine-runtime', process.platform + '-' + process.arch),
    terms: speechHints([], null, null, true).local,
  }, (text, isFinal) => log('on-transcript-line', { text, isFinal }))
  log('ready', { id, seconds: pcm.length / 32000, wavSha256 })
  const started = performance.now()
  while (cursor < pcm.length + 6 * 32000) {
    const frame = new Float32Array(4096)
    for (let i = 0; i < frame.length && cursor + 2 * i < pcm.length; i++) {
      frame[i] = pcm.readInt16LE(cursor + 2 * i) / 32768
    }
    cursor += frame.length * 2
    engine.feed(frame)
  }
  engine.finish()
  const elapsedMs = performance.now() - started
  log('done', { elapsedMs, ratio: elapsedMs * 32 / cursor })
} finally {
  fs.closeSync(out)
}
