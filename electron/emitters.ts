import { BrowserWindow } from 'electron'
import type { SegmentType, VerseDetection, VoiceCommandEvent } from '../shared/types'
import { capitalizeScriptureNames } from '../shared/normalizeDisplay'
import { stageLinkPreview } from './lan/stageLink'

let lastRef = ''
let lastTime = 0
export const DEBOUNCE_MS = 5000

/* The control dispatcher listens here too, so the CLI and console hear the
   same things the windows do. One tap, set by main; never throws upward. */
let controlTap: ((channel: string, payload: unknown) => void) | null = null
export function setEmitterTap(tap: ((channel: string, payload: unknown) => void) | null): void {
  controlTap = tap
}
function tap(channel: string, payload: unknown): void {
  try { controlTap?.(channel, payload) } catch { /* a broken listener is not the engine's problem */ }
}

export function shouldEmit(ref: string): boolean {
  const now = Date.now()
  if (ref === lastRef && now - lastTime < DEBOUNCE_MS) {
    return false
  }
  lastRef = ref
  lastTime = now
  return true
}

export function emitVerseDetected(
  detection: VerseDetection & Record<string, any>
): void {
  const refStr =
    detection.endVerse && detection.endVerse !== detection.verse
      ? `${detection.book} ${detection.chapter}:${detection.verse}-${detection.endVerse}`
      : `${detection.book} ${detection.chapter}:${detection.verse || 1}`
  if (detection.isPreview) {
    console.log(`👁️ Preview: ${refStr}`)
    tap('on-verse-preview', detection)
    // A reference the preacher NAMED also goes to any Trilorah Stage Timer
    // on the network (electron/lan/stageLink.ts filters; off = no-op).
    stageLinkPreview(detection)
    BrowserWindow.getAllWindows().forEach((win) => {
      if (!win.isDestroyed())
        win.webContents.send('on-verse-preview', detection)
    })
  } else {
    console.log(`📤 Live: ${refStr}`)
    tap('on-verse-detected', detection)
    BrowserWindow.getAllWindows().forEach((win) => {
      if (!win.isDestroyed())
        win.webContents.send('on-verse-detected', detection)
    })
  }
}

export function emitTranscript(text: string): void {
  BrowserWindow.getAllWindows().forEach((win) => {
    if (!win.isDestroyed()) win.webContents.send('on-transcript-update', text)
  })
}

/**
 * The transcript as something to READ: the recogniser's punctuation and
 * casing, and whether the line is finished. on-transcript-update carries
 * neither — every partial arrives there as if it were a new line — so a
 * surface that wants to show a sentence growing and then settling needs this.
 */
export function emitTranscriptLine(text: string, isFinal: boolean, caption?: string): void {
  const displayText = capitalizeScriptureNames(text)
  // The caption is only for readers. Followers and commands use text.
  const line = { text: displayText, isFinal }
  tap('on-transcript-line', line)
  const payload = caption && caption !== text ? { ...line, caption: capitalizeScriptureNames(caption) } : line
  BrowserWindow.getAllWindows().forEach((win) => {
    if (!win.isDestroyed()) win.webContents.send('on-transcript-line', payload)
  })
}

export function emitASRStatus(status: string): void {
  tap('on-asr-status', status)
  BrowserWindow.getAllWindows().forEach((win) => {
    if (!win.isDestroyed()) win.webContents.send('on-asr-status', status)
  })
}

export function emitSegmentChanged(data: {
  type: SegmentType
  startedAt: number
  confidence: number
  previous?: SegmentType
}): void {
  BrowserWindow.getAllWindows().forEach((win) => {
    if (!win.isDestroyed()) win.webContents.send('on-segment-changed', data)
  })
}

export function emitMediaSuggestion(data: {
  mediaId: string
  title: string
  confidence: number
}): void {
  BrowserWindow.getAllWindows().forEach((win) => {
    if (!win.isDestroyed()) win.webContents.send('on-media-suggestion', data)
  })
}

export function emitVerseAutoDismiss(): void {
  tap('on-verse-auto-dismiss', null)
  BrowserWindow.getAllWindows().forEach((win) => {
    if (!win.isDestroyed()) win.webContents.send('on-verse-auto-dismiss')
  })
}

/* ---------------- added post-recovery (agentic feature set) ---------------- */

function broadcast(channel: string, payload?: unknown): void {
  BrowserWindow.getAllWindows().forEach((win) => {
    if (!win.isDestroyed()) win.webContents.send(channel, payload)
  })
}

export function emitVoiceCommand(event: VoiceCommandEvent): void {
  broadcast('on-voice-command', event)
}

export function emitVersionChanged(version: string): void {
  broadcast('on-version-changed', version)
}

export function emitQueueUpdated(
  queue: Array<{ ref: string; reason: string; ts: number }>
): void {
  broadcast('on-queue-updated', queue)
}

export function emitPrayerMode(inPrayer: boolean): void {
  broadcast('on-prayer-mode', inPrayer)
}

export function emitIntentState(state: string): void {
  broadcast('on-intent-state', state)
}

/** Ask the app window to start capturing the microphone (getUserMedia)
 *  and stream PCM chunks back — used when SoX isn't installed. */
export function emitMicRequest(request: {
  sampleRate: number
  deviceLabel?: string
}): void {
  broadcast('on-mic-request', request)
}

export function emitMicStop(): void {
  broadcast('on-mic-stop')
}

export function emitAudioLevel(level: number): void {
  broadcast('on-audio-level', level)
}

/** Generic channel for the 2026-09 engine additions (auto mode, polls,
 *  candidates, remote). Renderer subscribes per channel. */
export function emitEngineEvent(channel: string, payload: unknown): void {
  broadcast(channel, payload)
}
