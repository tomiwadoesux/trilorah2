import fs from 'node:fs'
import os from 'node:os'
import { openEngine, type StreamingConfig, type StreamingEngine } from './streamingEngine'

// This process owns one model for the entire session. It has no access to
// renderer messages. The main process supplies already verified local paths.
const port = process.parentPort
let engine: StreamingEngine | undefined
const updates: { text: string; final: boolean }[] = []
function floats(bytes: Uint8Array): Float32Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const samples = new Float32Array(bytes.byteLength >> 1)
  for (let i = 0; i < samples.length; i++) samples[i] = view.getInt16(i * 2, true) / 32768
  return samples
}

function start(config: StreamingConfig, sample?: string) {
  // The bundled Apple Silicon runtime can use most cores for a single
  // revision. On 8 GB Macs keep inference on the worker's calling thread
  // so that capture and projection can run while the decoder is busy.
  if (config.id === 'moonshine-small' && process.platform === 'darwin' &&
      process.arch === 'arm64' && os.totalmem() <= 8 * 1024 ** 3) {
    process.env.MOONSHINE_ORT_SINGLE_THREAD ??= '1'
  }
  const finals: string[] = []
  engine = openEngine(config, (text, final) => {
    if (!sample) updates.push({ text, final })
    else if (final) finals.push(text)
  })
  if (!sample) return port.postMessage({ kind: 'ready' })
  // The bundled synthetic reference is 16 kHz mono PCM. Run it in small
  // frames at maximum speed to measure compute headroom, not latency.
  const wav = fs.readFileSync(sample)
  const offset = wav.indexOf('data')
  if (offset < 0) throw new Error('Speech check audio is missing.')
  const pcm = floats(wav.subarray(offset + 8, offset + 8 + wav.readUInt32LE(offset + 4)))
  const start = performance.now()
  // Match the 4,096-sample desktop microphone cadence for Moonshine.
  const frame = config.id === 'nemotron' ? 320 : 4096
  for (let i = 0; i < pcm.length; i += frame) engine.feed(pcm.subarray(i, i + frame))
  engine.finish()
  const ratio = (performance.now() - start) * 16 / pcm.length
  port.postMessage({ kind: 'result', ratio, text: finals.join(' ') })
}

port.on('message', ({ data }) => {
  try {
    if (data.kind === 'start') start(data.config, data.sample)
    else if (data.kind === 'keyterms') engine?.setKeyterms?.(data.value)
    else if (engine && data.kind === 'audio') {
      engine.feed(floats(data.pcm))
      // Let the next queued audio start before the main process searches
      // for quotations. All of this batch's text still arrives in order.
      port.postMessage({ kind: 'consumed', bytes: data.pcm.byteLength })
      for (const update of updates) port.postMessage({ kind: 'text', ...update })
      updates.length = 0
    }
  } catch (error) {
    port.postMessage({ kind: 'error', message: error instanceof Error ? error.message : String(error) })
  }
})
