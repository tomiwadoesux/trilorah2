// Loaded only inside the speech utility process. Never load either ONNX
// runtime into the projector, Electron main or the other recognizer.
import path from 'node:path'
import type { StreamingId } from '../../shared/speechModels'

export type StreamingConfig = {
  id: StreamingId
  directory: string
  runtime: string
  language: string
  terms: string[]
}
export type EmitSpeech = (text: string, final: boolean) => void
export interface StreamingEngine {
  feed(samples: Float32Array): void
  setKeyterms?(value: string): void
  finish(): void
}

export function openEngine(options: StreamingConfig, emit: EmitSpeech): StreamingEngine {
  return options.id === 'nemotron' ? nemotron(options, emit) : moonshine(options, emit)
}

function moonshine({ directory, id, runtime, terms }: StreamingConfig, emit: EmitSpeech): StreamingEngine {
  const ffi: typeof import('koffi') = require('koffi')
  const folder = path.join(runtime, 'moonshine_voice')
  // Windows searches loaded DLLs by basename. Resolve our own ORT first.
  if (process.platform === 'win32') ffi.load(path.join(folder, 'onnxruntime.dll'))
  const lib = ffi.load(path.join(folder, process.platform === 'win32' ? 'moonshine.dll' :
    process.platform === 'darwin' ? 'libmoonshine.dylib' : 'libmoonshine.so'))

  // moonshine-c-api.h v0.1.6, MOONSHINE_HEADER_VERSION 30000. Native line
  // memory belongs to the transcriber until the next call. Copy text only.
  const option = ffi.struct({ name: 'str', value: 'str' })
  const line = ffi.struct({
    text: 'str', audio: 'void *', audioCount: 'size_t', start: 'float', duration: 'float', id: 'uint64_t',
    complete: 'int8_t', updated: 'int8_t', fresh: 'int8_t', changed: 'int8_t', speakersChanged: 'int8_t',
    spans: 'void *', spanCount: 'uint64_t', latency: 'uint32_t', words: 'void *', wordCount: 'uint64_t',
  })
  const transcript = ffi.struct({ lines: 'void *', count: 'uint64_t' })
  const load = lib.func('moonshine_load_transcriber_from_files', 'int', ['str', 'uint32_t', ffi.pointer(option), 'uint64_t', 'int'])
  const create = lib.func('int moonshine_create_stream(int, uint32_t)')
  const start = lib.func('int moonshine_start_stream(int, int)')
  const add = lib.func('int moonshine_transcribe_add_audio_to_stream(int, int, const float *, uint64_t, int, uint32_t)')
  const read = lib.func('int moonshine_transcribe_stream(int, int, uint32_t, _Out_ void **)')
  const stop = lib.func('int moonshine_stop_stream(int, int)')
  const freeStream = lib.func('int moonshine_free_stream(int, int)')
  const free = lib.func('void moonshine_free_transcriber(int)')
  function checked(code: number): number {
    if (code < 0) throw new Error('Moonshine could not process this model (' + code + '). Download it again or choose another model.')
    return code
  }
  const opts = [
    { name: 'return_audio_data', value: 'false' },
    { name: 'transcription_interval', value: '0.32' },
    ...(terms.length ? [{ name: 'keyterms', value: terms.join(',') }] : []),
  ]
  const arch = id === 'moonshine-tiny' ? 2 : id === 'moonshine-medium' ? 5 : 4
  const handle = checked(load(directory, arch, opts, opts.length, 30000))
  const stream = checked(create(handle, 0))
  checked(start(handle, stream))
  // The worker serializes hint updates between transcribe calls. Older
  // libraries can still transcribe normally using their original load options.
  let replaceTerms: ((handle: number, value: string) => number) | undefined
  try { replaceTerms = lib.func('int32_t moonshine_transcriber_set_keyterms(int32_t, const char *)') }
  catch { /* Optional in older runtimes. */ }
  let pending = 0
  let firstUnfinished = 0
  function update() {
    const result = [null]
    checked(read(handle, stream, 0, result))
    if (!result[0]) return
    const { lines, count } = ffi.decode(result[0], transcript)
    // The C API keeps every line in the stream at a stable index. Only the
    // last can be unfinished. Avoid copying a whole sermon on every read.
    for (let i = firstUnfinished; i < count; i++) {
      const item = ffi.decode(lines, i * line.size, line)
      if (item.complete) firstUnfinished = i + 1
      if (item.text?.trim() && (item.complete || item.changed)) {
        emit(item.text.trim(), Boolean(item.complete))
      }
    }
  }
  return {
    setKeyterms(value) {
      if (!replaceTerms) return
      try {
        if (replaceTerms(handle, value) !== 0) replaceTerms = undefined
      } catch { replaceTerms = undefined }
    },
    feed(samples) {
      checked(add(handle, stream, samples, samples.length, 16000, 0))
      pending += samples.length
      if (pending >= 5120) { pending = 0; update() }
    },
    finish() {
      checked(stop(handle, stream))
      update()
      freeStream(handle, stream)
      free(handle)
    }
  }
}

function nemotron({ directory, language }: StreamingConfig, emit: EmitSpeech): StreamingEngine {
  const { OnlineRecognizer } = require('sherpa-onnx-node')
  const model = (name: string) => path.join(directory, name + '.int8.onnx')
  const recognizer = new OnlineRecognizer({
    featConfig: { sampleRate: 16000, featureDim: 80 },
    modelConfig: {
      transducer: { encoder: model('encoder'), decoder: model('decoder'), joiner: model('joiner') },
      tokens: path.join(directory, 'tokens.txt'), numThreads: 2, provider: 'cpu',
    },
    decodingMethod: 'greedy_search', enableEndpoint: true,
    rule1MinTrailingSilence: 2.4, rule2MinTrailingSilence: 0.65, rule3MinUtteranceLength: 15,
  })
  const stream = recognizer.createStream()
  const lang = language.trim().toLowerCase().split(/[-_]/)[0]
  if (lang && lang !== 'multi' && lang !== 'auto') stream.setOption('language', lang)
  let partial = ''
  function processSamples(samples: Float32Array, finish = false) {
    stream.acceptWaveform({ samples, sampleRate: 16000 })
    if (finish) stream.inputFinished()
    while (recognizer.isReady(stream)) {
      recognizer.decode(stream)
      const text = recognizer.getResult(stream).text.trim()
      const final = recognizer.isEndpoint(stream)
      if (text && (text !== partial || final)) emit(text, final)
      partial = final ? '' : text
      if (final) recognizer.reset(stream)
    }
    if (finish && partial) emit(partial, true)
  }
  return { feed: samples => processSamples(samples), finish: () => processSamples(new Float32Array(16000), true) }
}
