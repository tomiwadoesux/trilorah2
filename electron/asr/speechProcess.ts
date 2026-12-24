import path from 'node:path'
import fs from 'node:fs'
import { app, utilityProcess } from 'electron'
import type { StreamingConfig, EmitSpeech } from './streamingEngine'
import type { StreamingId } from '../../shared/speechModels'
import { packLocation } from './speechFiles'

export const speechRoot = () => path.join(app.getPath('userData'), 'models')
export const sampleFile = () => app.isPackaged ? path.join(process.resourcesPath, 'speech-check.wav')
  : path.join(app.getAppPath(), 'artifacts/preacher-learning/reference.wav')
const runtime = () => app.isPackaged ? path.join(process.resourcesPath, 'moonshine-runtime')
  : path.join(app.getAppPath(), 'data/models/moonshine-runtime', process.platform + '-' + process.arch)

export function supportsMoonshine() {
  // The upstream Apple Silicon dylib is built for macOS 15 and later.
  if (process.platform === 'darwin' && Number.parseInt(process.getSystemVersion(), 10) < 15) return false
  return fs.existsSync(path.join(runtime(), 'moonshine_voice', process.platform === 'win32' ? 'moonshine.dll' :
    process.platform === 'darwin' ? 'libmoonshine.dylib' : 'libmoonshine.so'))
}

export function streamingConfig(id: StreamingId, language: string, terms: string[]): StreamingConfig {
  return { id, language, terms, directory: packLocation(speechRoot(), id), runtime: runtime() }
}

interface Session {
  ready?: () => void
  text?: EmitSpeech
  result?: (check: { text: string; ratio: number }) => void
  error: (error: Error) => void
  behind?: () => void
}
const BYTES_PER_SECOND = 16_000 * 2
const MAX_BACKLOG = 8 * BYTES_PER_SECOND
// Under heavy load, two seconds of new input can arrive before a read
// finishes. Drain up to half the limit per read without waiting to fill it.
const MAX_BATCH = MAX_BACKLOG / 2

export function startSpeechProcess(config: StreamingConfig, session: Session) {
  const child = utilityProcess.fork(path.join(__dirname, 'speechWorker.js'), [], { serviceName: 'Trilorah offline speech' })
  let closed = false
  let inFlight = 0
  let buffered = 0
  let lastBusyAt = -Infinity
  const waiting: Buffer[] = []
  // A Moonshine read revises the entire unfinished line. If one is still
  // running, keep the next frames here so a single read can catch up. Never
  // wait to fill a batch, and never skip PCM or reorder it across pauses.
  function flush() {
    if (closed || inFlight || !buffered) return
    const pcm = new Uint8Array(Math.min(buffered, MAX_BATCH))
    let offset = 0
    while (offset < pcm.length) {
      const head = waiting[0]
      const take = Math.min(pcm.length - offset, head.length)
      pcm.set(head.subarray(0, take), offset)
      offset += take
      if (take === head.length) waiting.shift()
      else waiting[0] = head.subarray(take)
    }
    buffered -= pcm.length
    inFlight = pcm.length
    child.postMessage({ kind: 'audio', pcm })
  }
  const timeout = setTimeout(() => fail('Offline speech took too long. Try a smaller model.'), 60000)
  function stop() {
    if (closed) return
    closed = true
    waiting.length = 0
    clearTimeout(timeout)
    child.kill()
  }
  function fail(message: string) {
    if (closed) return
    stop()
    session.error(new Error(message))
  }
  child.once('exit', () => fail('Offline speech stopped unexpectedly. Check the model in Audio & speech.'))
  child.once('spawn', () => {
    if (!closed) child.postMessage({ kind: 'start', config, sample: session.result ? sampleFile() : undefined })
    else child.kill()
  })
  child.on('message', (message) => {
    if (closed) return
    switch (message.kind) {
      case 'ready': clearTimeout(timeout); session.ready?.(); break
      case 'text': session.text?.(message.text, message.final); break
      case 'consumed':
        inFlight -= message.bytes
        flush()
        break
      case 'result': stop(); session.result?.({ text: message.text, ratio: message.ratio }); break
      case 'error': fail(message.message); break
    }
  })
  return {
    stop,
    setKeyterms(value: string) {
      if (!closed) child.postMessage({ kind: 'keyterms', value })
    },
    // Avoid repeatedly waking the semantic models in brief gaps between
    // catch-up batches. A recently busy worker gets a short recovery period.
    catchingUp: () => !closed && (inFlight + buffered >= BYTES_PER_SECOND || performance.now() - lastBusyAt < 2500),
    send(pcm: Buffer) {
      if (closed || !pcm.length) return
      if (config.id === 'moonshine-small' && inFlight + buffered + pcm.length >= 2 * BYTES_PER_SECOND) {
        lastBusyAt = performance.now()
      }
      // Count both sides of IPC against the same bounded audio budget.
      if (inFlight + buffered + pcm.length > MAX_BACKLOG) {
        session.behind?.()
        return fail('Speech fell behind. Close other busy apps and check the recommendation in Audio & speech.')
      }
      if (config.id === 'nemotron' || (!inFlight && pcm.length <= MAX_BATCH)) {
        inFlight += pcm.length
        child.postMessage({ kind: 'audio', pcm: Uint8Array.from(pcm) })
        return
      }
      waiting.push(Buffer.from(pcm))
      buffered += pcm.length
      flush()
    }
  }
}
