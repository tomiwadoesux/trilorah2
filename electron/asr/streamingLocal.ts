import { clearAudioSink, setAudioSink } from './audioBus'
import { requestCapture, stopCapture } from './captureRoute'
import { startSpeechProcess, streamingConfig } from './speechProcess'
import { startNumberProcess } from './numberProcess'
import { ensureSpeechPack, reportSpeechBacklog } from './speechLibrary'
import { speechName } from './speechFiles'
import { getSetting } from '../data/settings'
import { englishSpeech, type StreamingId } from '../../shared/speechModels'
import { readingKeyterms } from './speechHints'
import type { ASRProvider } from './provider'

export function streamingProvider(id: StreamingId, terms: string[]): ASRProvider {
  let stop = () => {}
  let catchingUp = () => false
  const serviceTerms = terms.join(',')
  let keyterms = serviceTerms
  let updateTerms: ((value: string) => void) | undefined
  return {
    id: id === 'nemotron' ? 'nemotron' : 'moonshine',
    catchingUp: () => catchingUp(),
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
      let worker: ReturnType<typeof startSpeechProcess> | undefined
      let numbers: ReturnType<typeof startNumberProcess> | undefined
      stop = () => {
        alive = false
        catchingUp = () => false
        updateTerms = undefined
        keyterms = serviceTerms
        numbers?.stop()
        worker?.stop()
        if (capturing) { capturing = false; clearAudioSink(); stopCapture() }
      }
      const fail = (error: Error) => {
        if (!alive) return
        stop()
        onError?.(error)
      }
      const config = streamingConfig(id, getSetting('asrLanguage') || 'en-US', terms)
      void ensureSpeechPack(id, message => { if (alive) onStatus?.(message) }).then(() => {
        if (!alive) return
        onStatus?.('Loading ' + speechName(id) + '…')
        if (id === 'moonshine-small' && /^en($|[-_])/i.test(config.language) && onVerseNumber) {
          try {
            numbers = startNumberProcess(config.runtime,
              cue => { if (alive && capturing) onVerseNumber(cue) },
              cue => { if (alive && capturing) onBook?.(cue) })
          } catch (error) { console.warn('Could not start verse numbers:', error) }
        }
        worker = startSpeechProcess(config, {
          ready() {
            if (!alive || !worker) return
            capturing = true
            const primary = worker
            // A reading can change while the model is loading. Apply only
            // the latest one before accepting the first microphone frame.
            if (id !== 'nemotron' && englishSpeech(config.language)) {
              updateTerms = primary.setKeyterms
              if (keyterms !== serviceTerms) updateTerms(keyterms)
            }
            setAudioSink(pcm => {
              primary.send(pcm)
              numbers?.send(pcm)
            })
            requestCapture({ sampleRate: 16000, deviceLabel })
            onStatus?.('Listening...')
          },
          text(text, final) { if (alive) onText(text.toLowerCase(), final, text) },
          behind() { reportSpeechBacklog(id) },
          error: fail,
        })
        catchingUp = worker.catchingUp
      }).catch(fail)
    },
    stop() { stop() }
  }
}
