import { clearAudioSink, setAudioSink } from './audioBus'
import { requestCapture, stopCapture } from './captureRoute'
import { speechRoot, startSpeechProcess, streamingConfig } from './speechProcess'
import { startNumberProcess } from './numberProcess'
import { ensureSpeechPack, reportSpeechBacklog } from './speechLibrary'
import { isInstalled, speechName } from './speechFiles'
import { getSetting } from '../data/settings'
import { englishSpeech, type StreamingId } from '../../shared/speechModels'
import { readingKeyterms } from './speechHints'
import type { ASRProvider } from './provider'
import type { StreamingConfig } from './streamingEngine'
import type { BookCue, ChapterCue } from './bookCues'
import type { VerseNumber } from './verseNumbers'

/* Where a listening session plugs its handlers into an engine, which may
   have been loaded before the session existed. */
interface Sink {
  ready?: () => void
  text?: (text: string, final: boolean) => void
  error?: (error: Error) => void
  behind?: () => void
  verse?: (cue: VerseNumber) => void
  book?: (cue: BookCue | ChapterCue) => void
}

/* One loaded engine: the speech worker and, beside English Moonshine Small,
   the Vosk number helper. */
interface Engine {
  key: string
  terms: string
  worker: ReturnType<typeof startSpeechProcess>
  numbers?: ReturnType<typeof startNumberProcess>
  sink: Sink
  ready: boolean
  dead?: Error
  since: number
  stop(): void
}

const keyOf = (config: StreamingConfig) => `${config.id}|${config.language}|${config.runtime}`
const wantsNumbers = (config: StreamingConfig) => config.id === 'moonshine-small' && /^en($|[-_])/i.test(config.language)

function load(config: StreamingConfig, withNumbers: boolean): Engine {
  const sink: Sink = {}
  const engine: Engine = {
    key: keyOf(config), terms: config.terms.join(','), sink, ready: false, since: performance.now(),
    worker: undefined as unknown as Engine['worker'],
    stop() { engine.numbers?.stop(); engine.worker.stop() },
  }
  if (withNumbers) {
    try {
      engine.numbers = startNumberProcess(config.runtime, cue => sink.verse?.(cue), cue => sink.book?.(cue))
    } catch (error) { console.warn('Could not start verse numbers:', error) }
  }
  engine.worker = startSpeechProcess(config, {
    ready() { engine.ready = true; sink.ready?.() },
    text(text, final) { sink.text?.(text, final) },
    behind() { sink.behind?.() },
    error(error) { engine.dead = error; sink.error?.(error) },
  })
  return engine
}

let warm: Engine | null = null

/**
 * Load the engine before anyone presses play, so the first words are heard
 * the moment the microphone opens, not after the model has loaded. 5.0 made
 * the operator wait through that load on every press (owner, 29 Dec 2026:
 * "once it starts hearing, it doesn't start hearing immediately, it waits a
 * lot"); 4.x's cloud speech never had a load. Nothing is downloaded here: a
 * pack that is not installed waits for the first press, which fetches it.
 */
export function warmStreaming(id: StreamingId, terms: string[]): void {
  if (!isInstalled(speechRoot(), id)) return
  const config = streamingConfig(id, getSetting('asrLanguage') || 'en-US', terms)
  if (warm && warm.key === keyOf(config) && !warm.dead) return
  warm?.stop()
  const engine = load(config, wantsNumbers(config))
  warm = engine
  engine.sink.ready = () => console.log(`🎤 ${speechName(id)} loaded ahead of play in ${((performance.now() - engine.since) / 1000).toFixed(1)} s`)
  engine.sink.error = error => {
    if (warm === engine) warm = null
    console.warn(`🎤 ${speechName(id)} could not load ahead of play: ${error.message}`)
  }
}

/** The warm engine when it is the one wanted; any other is let go. */
function takeWarm(config: StreamingConfig): Engine | null {
  const engine = warm
  warm = null
  if (!engine) return null
  if (engine.key === keyOf(config) && !engine.dead) return engine
  engine.stop()
  return null
}

export function streamingProvider(id: StreamingId, terms: string[]): ASRProvider {
  let stop = () => {}
  let catchingUp = () => false
  const serviceTerms = terms.join(',')
  let keyterms = serviceTerms
  let updateTerms: ((value: string) => void) | undefined
  return {
    id: id === 'nemotron' ? 'nemotron' : 'moonshine',
    catchingUp: () => catchingUp(),
    warm: () => warmStreaming(id, terms),
    setReadingHints: id === 'nemotron' ? undefined : hints => {
      const next = readingKeyterms(terms, hints)
      if (next === keyterms) return
      keyterms = next
      updateTerms?.(next)
    },
    start(onText, onError, deviceLabel, onStatus, onVerseNumber, onBook) {
      stop()
      let alive = true
      let capturing = false
      let engine: Engine | undefined
      stop = () => {
        alive = false
        catchingUp = () => false
        updateTerms = undefined
        keyterms = serviceTerms
        engine?.stop()
        engine = undefined
        if (capturing) { capturing = false; clearAudioSink(); stopCapture() }
      }
      const fail = (error: Error) => {
        if (!alive) return
        stop()
        onError?.(error)
      }
      const pressed = performance.now()
      const config = streamingConfig(id, getSetting('asrLanguage') || 'en-US', terms)
      void ensureSpeechPack(id, message => { if (alive) onStatus?.(message) }).then(() => {
        if (!alive) return
        const kept = takeWarm(config)
        if (!kept) onStatus?.('Loading ' + speechName(id) + '…')
        const live = kept ?? load(config, wantsNumbers(config) && !!onVerseNumber)
        engine = live
        const { sink } = live
        sink.text = (text, final) => { if (alive) onText(text.toLowerCase(), final, text) }
        sink.behind = () => reportSpeechBacklog(id)
        sink.error = fail
        sink.verse = cue => { if (alive && capturing) onVerseNumber?.(cue) }
        sink.book = cue => { if (alive && capturing) onBook?.(cue) }
        const begin = () => {
          if (!alive || engine !== live) return
          capturing = true
          // A reading can change while the model is loading, and a warm
          // engine loaded with the hints of its time: the service's now,
          // then the reading's, before the first microphone frame.
          if (id !== 'nemotron' && englishSpeech(config.language)) {
            updateTerms = live.worker.setKeyterms
            if (live.terms !== serviceTerms) updateTerms(serviceTerms)
            if (keyterms !== serviceTerms) updateTerms(keyterms)
          }
          setAudioSink(pcm => {
            live.worker.send(pcm)
            live.numbers?.send(pcm)
          })
          requestCapture({ sampleRate: 16000, deviceLabel })
          onStatus?.('Listening...')
          console.log(`🎤 Hearing ${((performance.now() - pressed) / 1000).toFixed(1)} s after play${kept ? ' (the engine was loaded ahead)' : ''}`)
        }
        if (live.dead) return fail(live.dead)
        if (live.ready) begin()
        else sink.ready = begin
        catchingUp = live.worker.catchingUp
      }).catch(fail)
    },
    stop() {
      stop()
      // The next press should be as quick: load again now, while nobody waits.
      warmStreaming(id, terms)
    }
  }
}
