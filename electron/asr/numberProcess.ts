import path from 'node:path'
import { utilityProcess } from 'electron'
import type { BookCue, ChapterCue } from './bookCues'
import type { VerseNumber } from './verseNumbers'

// A stalled or missing number helper must never delay or stop Moonshine.
// Retain the opening frames if Moonshine loads first. Keep the helper's
// own backlog bounded and ignore results older than a second of audio.
export function startNumberProcess(runtime: string, onCue: (cue: VerseNumber) => void, onBook?: (cue: BookCue | ChapterCue) => void) {
  const child = utilityProcess.fork(path.join(__dirname, 'numberWorker.js'), [], { serviceName: 'Trilorah verse numbers' })
  let closed = false
  let ready = false
  let sent = 0
  let read = 0
  const opening: Uint8Array[] = []
  const timeout = setTimeout(stop, 30_000)
  function stop() {
    if (closed) return
    closed = true
    opening.length = 0
    clearTimeout(timeout)
    child.kill()
  }
  child.once('spawn', () => {
    if (closed) child.kill()
    else child.postMessage({ kind: 'start', runtime })
  })
  child.once('exit', () => {
    if (!closed) console.warn('Verse number helper exited. Moonshine is still available.')
    clearTimeout(timeout)
    closed = true
  })
  child.on('message', message => {
    if (closed) return
    if (message.kind === 'book-error') {
      console.warn('Book listener unavailable:', message.message)
    } else if (message.kind === 'error') {
      console.warn('Verse number helper unavailable:', message.message)
      stop()
    } else if (message.kind === 'ready') {
      clearTimeout(timeout)
      ready = true
      try {
        for (const pcm of opening) child.postMessage({ kind: 'audio', pcm })
        opening.length = 0
      } catch { stop() }
    } else if (message.kind === 'read') {
      read = message.bytes
      if (sent - read > 32_000) return
      if (message.chapterCue) onBook?.(message.chapterCue)
      if (message.bookCue) onBook?.(message.bookCue)
      if (message.cue) onCue(message.cue)
    }
  })
  return {
    stop,
    send(pcm: Buffer) {
      if (closed || !pcm.length) return
      sent += pcm.length
      if (sent - read > 160_000) return stop()
      if (!ready) {
        opening.push(Uint8Array.from(pcm))
        return
      }
      try { child.postMessage({ kind: 'audio', pcm: Uint8Array.from(pcm) }) }
      catch { stop() }
    }
  }
}
