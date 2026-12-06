/**
 * Where an engine's sound comes from when it is not SoX: the app window's
 * microphone (on-mic-request, answered by src/lib/micCapture.ts), or another
 * computer sending over the network (electron/ndi/networkSound.ts), which
 * main receives itself. Both land on the same audio bus, so the engines
 * cannot tell them apart.
 */

import { isNetworkSound, networkSoundComputer, networkSoundSource } from '../../shared/audioInput'
import { emitAudioLevel, emitMicRequest, emitMicStop } from '../emitters'
import { publishServiceNotice } from '../serviceNotices'
import { startReceiving, stopReceiving } from '../ndi/networkSound'
import { feedAudioChunk, stopWatchingForAudio, watchForAudio } from './audioBus'

const NOTICE_ID = 'audio-network'
const CAPTURE_NOTICE_ID = 'audio-capture'
/** A fresh app opens the computer's sound in under a second, a slow one in ~30 s (measured 2026-12-06). */
export const CAPTURE_SLOW_MS = 15_000
export const CAPTURE_NONE_MS = 45_000

let onCaptureFailure: ((message: string) => void) | null = null
let captureNoticeRaised = false

/** What main does when the window never delivers sound: stop the engine and say so on the status pill. */
export function setCaptureFailureHandler(handler: (message: string) => void): void {
  onCaptureFailure = handler
}

export function requestCapture(request: { sampleRate: number; deviceLabel?: string }): void {
  const label = request.deviceLabel
  if (!label || !isNetworkSound(label)) {
    const input = label || 'the default microphone'
    emitMicRequest(request)
    watchForAudio({
      onSlow: () => {
        console.warn(`🎙️ No sound from the window ${CAPTURE_SLOW_MS / 1000} s after asking for ${input} — asking again`)
        emitMicRequest(request)
      },
      onNone: () => {
        const message = `No sound arrived from ${input} within ${CAPTURE_NONE_MS / 1000} seconds. Choose another input, or restart Trilorah if it has been open a long time.`
        console.error(`❌ ${message}`)
        captureNoticeRaised = true
        publishServiceNotice({
          id: CAPTURE_NOTICE_ID,
          title: 'The sound input did not open',
          detail: message,
          severity: 'error',
          target: 'audio',
          actions: [{ kind: 'command', command: 'restart-listening', label: 'Restart listening' }, { kind: 'navigate', target: 'audio', label: 'Choose audio input' }],
        })
        onCaptureFailure?.(message)
      },
    }, CAPTURE_SLOW_MS, CAPTURE_NONE_MS)
    return
  }
  const source = networkSoundSource(label)
  const computer = networkSoundComputer(source)
  startReceiving(source, request.sampleRate, {
    onChunk: feedAudioChunk,
    onLevel: emitAudioLevel,
    onQuiet: (quiet) => publishServiceNotice(quiet
      ? {
          id: NOTICE_ID,
          title: `No sound from ${computer}`,
          detail: `Trilorah has stopped hearing ${computer}. Check that its sender window is still open, that the right sound is chosen there, and that both computers are on the same network.`,
          severity: 'warning',
          target: 'audio',
          actions: [{ kind: 'navigate', target: 'audio', label: 'Choose audio input' }],
        }
      : { id: NOTICE_ID, title: `Hearing ${computer} again`, detail: 'Sound is arriving over the network.', severity: 'info', target: 'audio', status: 'resolved' }),
    onError: (message) => publishServiceNotice({
      id: NOTICE_ID,
      title: `Could not listen to ${computer}`,
      detail: `${message}. Choose another input, or restart listening to try again.`,
      severity: 'error',
      target: 'audio',
      actions: [{ kind: 'command', command: 'restart-listening', label: 'Restart listening' }, { kind: 'navigate', target: 'audio', label: 'Choose audio input' }],
    }),
  })
}

/** The first chunk arrived: an earlier "did not open" notice is over. Called by main from its audio-chunk handler. */
export function captureArrived(): void {
  if (!captureNoticeRaised) return
  captureNoticeRaised = false
  publishServiceNotice({ id: CAPTURE_NOTICE_ID, title: 'The sound input is open', detail: 'Sound is arriving again.', severity: 'info', target: 'audio', status: 'resolved' })
}

export function stopCapture(): void {
  stopWatchingForAudio()
  stopReceiving()
  emitMicStop()
  publishServiceNotice({ id: NOTICE_ID, title: 'Network sound closed', detail: 'Listening stopped.', severity: 'info', target: 'audio', status: 'resolved' })
}
