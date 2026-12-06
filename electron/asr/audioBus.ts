/**
 * Audio bus — routes microphone PCM captured IN THE APP WINDOW to whichever
 * ASR provider is live.
 *
 * Why: the recovered engine shelled out to SoX (`rec`), an external tool
 * most machines don't have (`spawn rec ENOENT` = silent dead transcript).
 * The renderer captures the mic with getUserMedia instead — no system
 * dependencies — and streams 16-bit mono PCM chunks over IPC to this bus.
 * SoX still works as a fallback when it IS installed (some setups use
 * AUDIODEV routing for external audio interfaces).
 */

import { spawnSync } from 'node:child_process'

type AudioSink = (chunk: Buffer) => void

let sink: AudioSink | null = null

export function setAudioSink(next: AudioSink): void {
  sink = next
}

export function clearAudioSink(): void {
  sink = null
}

/** Called by main.ts for every 'audio-chunk' IPC message from the window. */
export function feedAudioChunk(chunk: Buffer): void {
  if (watch) stopWatchingForAudio()
  sink?.(chunk)
}

/*
 * The watch for a capture that never starts.
 *
 * Asking the window for sound used to be fire-and-forget: a renderer that
 * never answered (seen on 2026-12-06 in an app open for 33 hours, and again
 * in one open for an hour) left the status on "Listening..." with nothing
 * arriving, for as long as the service lasted. The first chunk ends the
 * watch; silence past the first mark asks the window again, and past the
 * second says so, out loud, and lets the engine stop.
 */
let watch: { slow: ReturnType<typeof setTimeout>; none: ReturnType<typeof setTimeout> } | null = null

export function watchForAudio(handlers: { onSlow: () => void; onNone: () => void }, slowMs: number, noneMs: number): void {
  stopWatchingForAudio()
  const slow = setTimeout(() => handlers.onSlow(), slowMs)
  const none = setTimeout(() => { watch = null; clearTimeout(slow); handlers.onNone() }, noneMs)
  watch = { slow, none }
}

export function stopWatchingForAudio(): void {
  if (!watch) return
  clearTimeout(watch.slow)
  clearTimeout(watch.none)
  watch = null
}

/** Whether a capture is still being waited for. */
export function isWatchingForAudio(): boolean { return watch !== null }

export function hasAudioSink(): boolean {
  return sink !== null
}

let soxChecked: boolean | null = null

/** Is the SoX `rec` binary available on this machine? (cached) */
export function soxAvailable(): boolean {
  if (soxChecked !== null) return soxChecked
  try {
    const res = spawnSync('rec', ['--version'], { timeout: 3000 })
    soxChecked = !res.error
  } catch {
    soxChecked = false
  }
  return soxChecked
}
