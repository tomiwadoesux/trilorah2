// This optional helper never owns the microphone or the primary speech
// engine. Its entire input is a copy of English Moonshine Small PCM.
import { bookGrammar, BookCueTracker } from './bookCues'
import path from 'node:path'
import { verseGrammar, VerseNumberTracker } from './verseNumbers'

const port = process.parentPort
function open(runtime: string) {
  const ffi: typeof import('koffi') = require('koffi')
  const dir = path.join(runtime, 'vosk')
  if (process.platform === 'win32') {
    for (const file of ['libwinpthread-1.dll', 'libgcc_s_seh-1.dll', 'libstdc++-6.dll']) ffi.load(path.join(dir, file))
  }
  const api = ffi.load(path.join(dir, process.platform === 'win32' ? 'libvosk.dll' :
    process.platform === 'darwin' ? 'libvosk.dyld' : 'libvosk.so'))
  api.func('void vosk_set_log_level(int)')(-1)
  const model = api.func('vosk_model_new', 'void *', ['str'])(path.join(runtime, 'vosk-model-small-en-us-0.15'))
  if (!model) throw new Error('Verse number model unavailable')
  const create = api.func('vosk_recognizer_new_grm', 'void *', ['void *', 'float', 'str'])
  const setWords = api.func('void vosk_recognizer_set_words(void *, int)')
  function decoder(grammar: string[]) {
    const rec = create(model, 16000, JSON.stringify(grammar))
    if (!rec) throw new Error('Could not start scripture recognition')
    setWords(rec, 1)
    return rec
  }
  const numbers = decoder(verseGrammar())
  // Independent grammars share the same acoustic model and worker. The
  // broader vocabulary must never change the scores for “verse N”.
  let books: ReturnType<typeof decoder> | undefined
  try { books = decoder(bookGrammar()) }
  catch (error) { port.postMessage({ kind: 'book-error', message: String(error) }) }
  const accept = api.func('int vosk_recognizer_accept_waveform(void *, const void *, int)')
  const partial = api.func('vosk_recognizer_partial_result', 'str', ['void *'])
  const result = api.func('vosk_recognizer_result', 'str', ['void *'])
  const numberTracker = new VerseNumberTracker()
  const bookTracker = new BookCueTracker()
  let bytes = 0
  function recognize(rec: ReturnType<typeof decoder>, tracker: VerseNumberTracker | BookCueTracker, pcm: Uint8Array) {
    const final = accept(rec, pcm, pcm.byteLength)
    if (final < 0) throw new Error('Could not read scripture audio')
    const r = JSON.parse(final ? result(rec) : partial(rec))
    return tracker.update(r.text ?? r.partial ?? '', !!final, bytes / 32, r.result)
  }
  return (pcm: Uint8Array) => {
    bytes += pcm.byteLength
    const cue = recognize(numbers, numberTracker, pcm)
    let bookCue
    if (books) {
      try { bookCue = recognize(books, bookTracker, pcm) }
      catch (error) {
        books = undefined
        port.postMessage({ kind: 'book-error', message: String(error) })
      }
    }
    port.postMessage({ kind: 'read', bytes, cue, bookCue, chapterCue: bookTracker.takeChapter() })
  }
}

let feed: ReturnType<typeof open>
port.on('message', ({ data }) => {
  try {
    if (data.kind === 'start') {
      feed = open(data.runtime)
      port.postMessage({ kind: 'ready' })
    } else if (data.kind === 'audio') feed(data.pcm)
  } catch (error) {
    port.postMessage({ kind: 'error', message: String(error) })
  }
})
