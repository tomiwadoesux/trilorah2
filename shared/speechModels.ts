export type WhisperSize = 'base' | 'small' | 'medium'
export type MoonshineSize = 'tiny' | 'small' | 'medium'
export type StreamingId = `moonshine-${MoonshineSize}` | 'nemotron'
export type LocalSpeechId = StreamingId | `whisper-${WhisperSize}${'' | '.en'}`
export const DEFAULT_SPEECH_MODEL = 'moonshine-small'

/** The Deepgram models the opt-in cloud engine can open. Nova-3 is current.
 *  Nova-2 is the setup the pilot churches listened through before Moonshine
 *  Small became the default, kept choosable at the owner's request: the model
 *  and its weighted keyword boosts both live on, one click away in Settings. */
export type DeepgramModel = 'nova-3' | 'nova-2'
export const DEFAULT_DEEPGRAM_MODEL: DeepgramModel = 'nova-3'
export const deepgramModels: { id: DeepgramModel; name: string; note: string }[] = [
  { id: 'nova-3', name: 'Nova-3', note: 'Current. Vocabulary phrases go along whole, as key terms.' },
  { id: 'nova-2', name: 'Nova-2', note: 'The former setup. Vocabulary words go along as boosted keywords.' },
]
export const isDeepgramModel = (value: unknown): value is DeepgramModel => value === 'nova-3' || value === 'nova-2'
/** Reader-facing name for a stored choice; anything unknown reads as the default. */
export const deepgramModelName = (value: unknown) => isDeepgramModel(value) && value === 'nova-2' ? 'Nova-2' : 'Nova-3'
export const englishSpeech = (language: string) => /^en(?:[-_]|$)/i.test(language.trim() || 'en')

// Preserve the installer's 64 MiB of working space. Recommendations, the
// download button and the final on-disk check must agree down to the byte.
export const speechInstallBytes = (bytes: number) => bytes + 64 * 1024 ** 2

// Decimal disk units, consistent with model file sizes. Never overstate
// available space or tell someone to clear less than the shortfall.
export function speechStorage(bytes: number, round: 'free' | 'required' | 'size' = 'size') {
  const format = round === 'free' ? Math.floor : round === 'required' ? Math.ceil : Math.round
  if (bytes < 1e9) {
    if (round === 'free' && bytes > 0 && bytes < 1e6) return 'Less than 1 MB'
    return format(bytes / 1e6) + ' MB'
  }
  return (format(bytes / 1e7) / 100).toFixed(2) + ' GB'
}

export function speechSpaceWarning(bytes: number, freeBytes: number | null) {
  const required = speechInstallBytes(bytes)
  if (freeBytes === null || freeBytes >= required) return null
  return 'Free up another ' + speechStorage(required - freeBytes, 'required') +
    '. Installation needs ' + speechStorage(required, 'required') + ' free, including setup space.'
}

// Nemotron 3.5 transcription-ready and broad-coverage languages. Other
// locales require adaptation. Never pass an unsupported prompt to sherpa.
const nemotronLanguages = new Set('en es fr it pt nl de tr ru ar hi ja ko vi uk pl sv cs nb da bg fi hr sk zh hu ro et auto multi'.split(' '))
export const supportsNemotron = (language: string) => nemotronLanguages.has(language.trim().toLowerCase().split(/[-_]/)[0])

export function whisperId(size: WhisperSize, language: string): LocalSpeechId {
  const safeSize = size === 'small' || size === 'medium' ? size : 'base'
  return `whisper-${safeSize}${englishSpeech(language) ? '.en' : ''}`
}

export interface SpeechSelection {
  asrProvider?: string
  asrLanguage?: string
  offlineSpeechModel?: LocalSpeechId
  whisperModelSize?: WhisperSize
}

/** A language change never feeds non-English speech to an English-only pack. */
export function offlineSelection(settings: SpeechSelection, supportsMoonshine = true): LocalSpeechId {
  const language = settings.asrLanguage || 'en-US'
  const chosen = typeof settings.offlineSpeechModel === 'string' ? settings.offlineSpeechModel : DEFAULT_SPEECH_MODEL
  if (settings.asrProvider !== 'whisper-local') {
    if (chosen === 'nemotron' && supportsNemotron(language)) return chosen
    if (supportsMoonshine && englishSpeech(language) && /^moonshine-(tiny|small|medium)$/.test(chosen)) return chosen
  }
  const explicit = settings.asrProvider !== 'whisper-local' && chosen.match(/^whisper-(base|small|medium)(?:\.en)?$/)
  return whisperId(explicit ? explicit[1] as WhisperSize : settings.whisperModelSize ?? 'base', language)
}

export interface SpeechPack {
  id: LocalSpeechId
  name: string
  bytes: number
  installed: boolean
  unavailable?: string
  fellBehind?: boolean
  check?: { ratio: number; text: string }
}
export interface ComputerCheck {
  memoryGiB: number
  processors: number
  freeBytes: number | null
  reason: 'hardware' | 'limited' | 'space' | 'sample' | 'language' | 'runtime' | 'backlog'
}
export interface SpeechLibrary {
  computer: ComputerCheck
  engineLanguage: string
  displayVersion: string
  packs: SpeechPack[]
  language: string
  offline: LocalSpeechId
  recommended: LocalSpeechId
  cloud: boolean
  /** Which Deepgram model cloud speech opens: Nova-3, or the former Nova-2 setup. */
  cloudModel: DeepgramModel
  cloudAvailable: boolean
  hasCloudKey: boolean
  listening: boolean
  job?: { id: LocalSpeechId; kind: 'download' | 'test'; progress: number }
}
export type SpeechAction = 'download' | 'remove' | 'test' | 'use' | 'cancel' | 'cloud' | 'offline'
