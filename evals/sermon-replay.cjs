// npm run build, then npx electron evals/sermon-replay.cjs MODEL_ID SPEECH_MODEL_DIR INPUT.wav OUT.jsonl
// Offline, real-time replay of mono 16 kHz PCM at the main process audio
// boundary. Use a private output path. Logs include the transcript.
// A separate disposable profile prevents changes to the operator's settings.
const { app, BrowserWindow, ipcMain, utilityProcess } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const root = path.resolve(__dirname, '..')
const [model, dir, input, output] = process.argv.slice(2)
const capture = process.argv.includes('--capture')
const samples = Number(process.argv.find(arg => arg.startsWith('--samples='))?.split('=')[1] ?? 0)
assert.ok([0, 1024, 2048, 4096].includes(samples) && (!samples || capture))
assert.ok(output && /^(moonshine-(tiny|small|medium)|whisper-base(?:\.en)?|nemotron)$/.test(model), 'Expected model, model directory, WAV, and new JSONL file')
// The multilingual base model is used for the separate Spanish check.
const language = model === 'whisper-base'
  ? { asrLanguage: 'es-MX', engineLanguage: 'es', displayVersion: 'RVR' }
  : { asrLanguage: 'en-US', engineLanguage: 'en', displayVersion: 'KJV' }
const weights = fs.realpathSync(dir)
const wav = fs.readFileSync(input)
function pcmOf(wav) {
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF')
  assert.equal(wav.toString('ascii', 8, 12), 'WAVE')
  let checked = false
  for (let pos = 12; pos + 8 <= wav.length;) {
    const name = wav.toString('ascii', pos, pos + 4)
    const n = wav.readUInt32LE(pos + 4)
    if (name === 'fmt ') {
      assert.equal(wav.readUInt16LE(pos + 8), 1)
      assert.equal(wav.readUInt16LE(pos + 10), 1)
      assert.equal(wav.readUInt32LE(pos + 12), 16000)
      assert.equal(wav.readUInt16LE(pos + 22), 16)
      checked = true
    }
    if (name === 'data' && checked && n && pos + 8 + n <= wav.length) return wav.subarray(pos + 8, pos + 8 + n)
    pos += 8 + n + n % 2
  }
  throw Error('Missing PCM audio')
}
const data = pcmOf(wav)
const wavSha256 = createHash('sha256').update(wav).digest('hex')
const file = fs.openSync(output, 'wx', 0o600)
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'trilorah-replay-'))
app.setPath('userData', profile)
app.setAppPath(root)
process.chdir(profile)
for (const key of ['DEEPGRAM_API_KEY','HF_API_TOKEN','SUPABASE_URL','SUPABASE_ANON_KEY','SUPABASE_PUBLISHABLE_KEY','SUPABASE_SECRET_KEY','DESIGN_MODE','SANDBOX','SKIN','VITE_DEV_SERVER_URL']) delete process.env[key]
process.env.NODE_ENV = 'test'
process.env.TRILORAH_HIDDEN = '1'
process.env.SUPABASE_URL = 'http://127.0.0.1:1'
process.env.SUPABASE_PUBLISHABLE_KEY = 'offline-test'
global.fetch = async () => { throw Error('Sermon replay is offline') }
fs.writeFileSync('config.json', JSON.stringify({ asrProvider: 'offline', offlineSpeechModel: model,
  ...language, remoteControlEnabled: false,
  agentEnabled: false, slowPathEnabled: false, companionPollsEnabled: false }))
fs.symlinkSync(weights, 'models', 'junction')
fs.mkdirSync('electron')
for (const [src, dest] of [['electron/data','electron/data'], ['data','data'], ['electron/agent','electron/agent']]) {
  fs.symlinkSync(path.join(root, src), dest, 'junction')
}
app.commandLine.appendSwitch('use-fake-device-for-media-stream')
app.commandLine.appendSwitch('disable-background-timer-throttling')
app.on('browser-window-created', (_event, w) => {
  w.hide()
  w.setFocusable(false)
  w.setIgnoreMouseEvents(true)
  w.webContents.setAudioMuted(true)
})
app.on('session-created', s => s.webRequest.onBeforeRequest({ urls: ['https://*/*','http://*/*'] }, (_d, cb) => cb({ cancel: true })))
// Observe acknowledgements without replacing the recognizer or its guard.
// Input minus consumed bytes includes both pending PCM and worker time.
const streaming = model.startsWith('moonshine-') || model === 'nemotron'
let consumed = 0
let peakBytes = 0
let batches = 0
let logNumber
if (streaming) {
  const fork = utilityProcess.fork.bind(utilityProcess)
  utilityProcess.fork = (file, ...args) => {
    const child = fork(file, ...args)
    if (path.basename(file) === 'numberWorker.js') child.on('message', msg => {
      const { bookCue, chapterCue, ...number } = msg
      if (msg.kind === 'ready' || msg.kind === 'error' || msg.cue) logNumber?.('verse-number', number)
      if (chapterCue) logNumber?.('chapter-cue', chapterCue)
      if (bookCue) logNumber?.('book-cue', bookCue)
      if (msg.kind === 'book-error') logNumber?.('book-error', msg)
    })
    if (path.basename(file) === 'speechWorker.js') child.on('message', msg => {
      if (msg.kind === 'consumed') {
        consumed += msg.bytes
        batches++
      }
    })
    return child
  }
}
require(path.join(root, 'dist-electron/main.js'))
// The replay has no operator. A signal must never light up the host screen.
ipcMain.removeHandler('catch-signal')
ipcMain.handle('catch-signal', () => 'none')
if (capture) {
  ipcMain.removeHandler('request-mic-permission')
  ipcMain.handle('request-mic-permission', () => ({ granted: true }))
}
const delay = ms => new Promise(resolve => setTimeout(resolve, ms))
async function until(check, seconds = 45) {
  const t = performance.now()
  while (performance.now() - t < seconds * 1000) {
    const answer = await check()
    if (answer) return answer
    await delay(50)
  }
  throw Error('Timed out waiting for Trilorah')
}
async function run() {
  await app.whenReady()
  const win = await until(() => BrowserWindow.getAllWindows().find(w => w.webContents.getURL().endsWith('/index.html')))
  assert.equal(win.isVisible(), false, 'Sermon replay must run in a hidden window')
  const js = code => win.webContents.executeJavaScript(code)
  await until(() => js('!!window.api?.getSpeechLibrary && !!window.api?.startListening').catch(() => false))
  const lib = await js('window.api.getSpeechLibrary()')
  assert.equal(lib.cloud, false)
  assert.equal(lib.offline, model)
  assert.ok(lib.packs.find(pack => pack.id === model)?.installed, 'Install the requested model first')
  let mic = false, ready = false, error = '', sent = 0, start = 0, liveEvents = 0
  const log = (kind, item) => fs.writeSync(file, JSON.stringify({
    kind, ms: start ? Math.round(performance.now() - start) : null, pcmMs: sent / 32,
    ...(streaming && start ? { outstandingMs: (sent - consumed) / 32 } : {}), item
  }) + '\n')
  const send = win.webContents.send.bind(win.webContents)
  logNumber = log
  win.webContents.send = (channel, ...args) => {
    const item = args[0]
    if (channel === 'on-mic-request') {
      mic = item.sampleRate === 16000
      if (capture) send(channel, { sampleRate: item.sampleRate })
      return
    }
    if (channel === 'on-verse-detected') liveEvents++
    if (channel === 'on-asr-status') {
      if (/^Listening/.test(item)) ready = true
      if (/^Error/.test(item)) error = item
    }
    if (['on-asr-status','on-transcript-line','on-verse-preview','on-verse-detected','on-recognition-withdrawn'].includes(channel)) log(channel, item)
    return send(channel, ...args)
  }
  let captureFrame = 0
  if (capture) {
    const { installCapture } = require('./sermon-replay/capture.cjs')
    assert.ok(streaming && data.length <= 32000 * 90, 'Capture probe accepts up to 90 seconds of streaming audio')
    win.webContents.setBackgroundThrottling(false)
    win.setSize(1300, 840)
    assert.equal(await js(`(${installCapture.toString()})('${data.toString('base64')}',${samples})`), 'running')
    ipcMain.prependListener('audio-chunk', (event, chunk) => {
      if (event.sender !== win.webContents) return
      captureFrame = chunk.byteLength
      sent += captureFrame
      peakBytes = Math.max(peakBytes, sent - consumed)
      log('capture-frame', { bytes: captureFrame })
    })
  }
  const init = performance.now()
  // Force window capture on hosts with SoX as well. The request is intercepted
  // above, so no audio from a system microphone or phone can enter the test.
  await js('window.api.startListening("Phone microphone (over Wi-Fi)")')
  await until(() => error || (mic && ready))
  if (error) throw Error(error)
  if (capture) {
    await until(() => error || sent > 0)
    if (error) throw Error(error)
    const origin = await js('window.startReplay()')
    start = origin - performance.timeOrigin
    log('capture-start', { model, wavSha256, seconds: data.length / 32000, frameMs: captureFrame / 32 })
    await delay(data.length / 32 + 2750)
    send('on-mic-stop')
    const { frames, count } = await js('window.finishReplay()')
    await delay(600)
    await until(() => error || consumed === sent, 10)
    if (error) throw Error(error)
    for (const frame of frames) {
      fs.writeSync(file, JSON.stringify({ kind: frame.kind, ms: Math.round(frame.at - origin), item: frame.text }) + '\n')
    }
    log('backlog', { sent, consumed, peakMs: peakBytes / 32, batches })
    await js('window.api.stopListening()')
    const captions = frames.filter(frame => frame.kind === 'caption-frame').length
    assert.ok(captions && count > 1, 'No operator captions in the viewport')
    assert.equal(win.isVisible(), false)
    assert.equal(liveEvents, 0, 'Unexpected live delivery during replay')
    log('capture-done', { count, captions })
    return
  }
  const frame = 4096 * 2
  start = performance.now()
  log('start', { model, language, wavSha256, initMs: start - init, seconds: data.length / 32000, frameMs: frame / 32 })
  const lag = []
  // Add a silent tail for endpointing and for the final partial Whisper window.
  while (sent < data.length + 32000 * 6) {
    const bytes = Buffer.alloc(frame)
    if (sent < data.length) data.copy(bytes, 0, sent, Math.min(data.length, sent + frame))
    const due = start + (sent + frame) / 32
    await delay(Math.max(0, due - performance.now()))
    if (error) throw Error(error)
    lag.push(performance.now() - due)
    sent += frame
    ipcMain.emit('audio-chunk', { sender: win.webContents }, bytes)
    if (streaming) peakBytes = Math.max(peakBytes, sent - consumed)
  }
  await delay(3000)
  if (error) throw Error(error)
  if (streaming) {
    log('backlog', { sent, consumed, peakMs: peakBytes / 32, batches })
    assert.equal(consumed, sent, 'Worker had unprocessed audio after the silent tail')
  }
  await js('window.api.stopListening()')
  assert.equal(liveEvents, 0, 'Unexpected live delivery during preview-only replay')
  assert.equal(win.isVisible(), false, 'Operator window became visible during replay')
  lag.sort((a,b) => a-b)
  log('done', { frames: lag.length, p99LagMs: lag[Math.floor(lag.length * 0.99)], maxLagMs: lag.at(-1) })
}
function finish(code) {
  fs.closeSync(file)
  process.chdir(root)
  // rm removes the links themselves. The linked data and weights are shared.
  try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 2 }) }
  catch { console.warn('Could not remove temporary profile', profile) }
  app.exit(code)
}
run().then(() => finish(0), error => { console.error(error); finish(1) })
