import { DEFAULT_SPEECH_MODEL, type LocalSpeechId, type StreamingId } from '../../shared/speechModels'
import { streamingProvider } from './streamingLocal'
import { startDeepgram, stopDeepgram } from './deepgram'
import { startWhisperLocal, stopWhisperLocal } from './whisperLocal'
import { startPracticeSermon, stopPracticeSermon } from './practiceSermon'
import { gateConfigured } from '../cloud/serviceGate'

export type ASRProviderId = 'deepgram' | 'whisper-local' | 'moonshine' | 'nemotron' | 'practice'

import type { WordTiming } from '../../shared/wordTimings'
import type { BookCue, ChapterCue } from './bookCues'
import type { VerseNumber } from './verseNumbers'

export interface ASRProvider {
  id: ASRProviderId
  /** True while the streaming worker has at least one second of audio outstanding. */
  catchingUp?: () => boolean
  /** Replace temporary reading vocabulary. An empty list restores the service hints. */
  setReadingHints?: (terms: string[]) => void
  /** Load the engine now, ahead of play, when it runs on this computer and is installed. */
  warm?: () => void
  start: (
    /* `display` is the recogniser's own casing and punctuation, when it has
       any. The engine matches on lowercase; a person reading the transcript
       wants the sentence. */
    /* `words` carries per-word timings when the recogniser supplies them —
       Deepgram does, the local engines do not. The companion page needs them to
       highlight the word being spoken rather than fading a paragraph. */
    onText: (text: string, isFinal: boolean, display?: string, words?: WordTiming[] | null) => void,
    onError?: (error: Error) => void,
    deviceLabel?: string,
    onStatus?: (message: string) => void,
    onVerseNumber?: (cue: VerseNumber) => void,
    onBook?: (cue: BookCue | ChapterCue) => void
  ) => void
  stop: () => void
}

const deepgramProvider: ASRProvider = {
  id: 'deepgram',
  start: startDeepgram,
  stop: stopDeepgram
}

const whisperProvider: ASRProvider = {
  id: 'whisper-local',
  start: startWhisperLocal,
  stop: stopWhisperLocal
}

/** Not a recogniser: the scripted practice sermon (see practiceSermon.ts),
    chosen by picking PRACTICE_SERMON_DEVICE as the audio input. */
export const practiceSermonProvider: ASRProvider = {
  id: 'practice',
  // The practice function's optional fifth argument is a test script.
  start: (onText, onError, device, onStatus) => startPracticeSermon(onText, onError, device, onStatus),
  stop: stopPracticeSermon
}

export function resolveASRProvider(requested: string | undefined, local: LocalSpeechId = DEFAULT_SPEECH_MODEL, terms: string[] = []): ASRProvider {
  // Presence of a credential is not consent to send audio off the computer.
  if (requested === 'deepgram' && (process.env.DEEPGRAM_API_KEY || gateConfigured())) return deepgramProvider
  if (requested === 'whisper-local' || local.startsWith('whisper-')) return whisperProvider
  return streamingProvider(local as StreamingId, terms)
}
