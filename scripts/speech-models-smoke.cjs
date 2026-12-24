// Run with Electron after npm run build. Uses a disposable profile, synthetic
// microphone and a real model download. Optional TRILORAH_TEST_MODELS points
// to a prefilled models folder (a directory per pack, as in userData).
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const root = path.join(__dirname, '..');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'trilorah-speech-'));
const models = path.join(profile, 'models');
const sample = path.join(root, 'artifacts/preacher-learning/reference.wav');
const source = process.env.TRILORAH_TEST_MODELS && fs.realpathSync(process.env.TRILORAH_TEST_MODELS);
assert.ok(fs.statSync(sample).size > 44);
app.setPath('userData', profile);
app.setAppPath(root);
app.commandLine.appendSwitch('use-fake-device-for-media-stream');
app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.on('browser-window-created', (_, win) => win.hide());
process.chdir(profile);
fs.mkdirSync('electron');
fs.symlinkSync(path.join(root, 'electron/data'), 'electron/data', 'junction');
for (const key of ['DEEPGRAM_API_KEY', 'HF_API_TOKEN', 'SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SECRET_KEY', 'DESIGN_MODE', 'SANDBOX']) delete process.env[key];
process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = 'http://127.0.0.1:1';
process.env.SUPABASE_PUBLISHABLE_KEY = 'offline-test';
const legacy = process.env.TRILORAH_TEST_LEGACY === '1';
fs.writeFileSync(path.join(profile, 'config.json'), JSON.stringify({
  remoteControlEnabled: false, slowPathEnabled: false, agentEnabled: false,
  ...(legacy ? { asrProvider: 'whisper-local', whisperModelSize: 'base', deepgramApiKey: 'dummy-test-value' } : {}),
}));
if (source && process.env.TRILORAH_TEST_FIRST_USE === '1') {
  // Replay a download with the real files from the cache. The production
  // installer still verifies every byte and hash, without another web request.
  const { Readable } = require('node:stream');
  const manifest = require('../electron/asr/speechFiles.json');
  global.fetch = async url => {
    const parts = /^https:\/\/download\.moonshine\.ai\/model\/(small|tiny)-streaming-en\/(quantized_\d+_\d+_\d+)\/([\w.-]+)$/.exec(url);
    if (!parts) throw Error('Offline test');
    const [, size, release, name] = parts;
    const id = 'moonshine-' + size;
    assert.ok(manifest[id].some(file => file.name === name));
    await new Promise(resolve => setTimeout(resolve, 150));
    return new Response(Readable.toWeb(fs.createReadStream(path.join(source, id + '-' + release, name))));
  };
} else if (source) {
  fs.mkdirSync(models);
  for (const file of fs.readdirSync(source)) {
    const original = path.join(source, file);
    if (fs.statSync(original).isDirectory()) fs.symlinkSync(fs.realpathSync(original), path.join(models, file), 'junction');
    else fs.linkSync(original, path.join(models, file));
  }
}
require('../dist-electron/main.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(description, condition, timeout = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const result = await condition();
    if (result) return result;
    await wait(150);
  }
  throw Error('Timed out waiting for ' + description);
}

async function run() {
  await app.whenReady();
  const win = await until('main window', () => BrowserWindow.getAllWindows().find(w => w.webContents.getURL().endsWith('/index.html')));
  const js = code => win.webContents.executeJavaScript(code);
  const query = selector => 'document.querySelector(' + JSON.stringify(selector) + ')';
  const click = async selector => {
    await until(selector, () => js('!!' + query(selector) + '?.checkVisibility() && !' + query(selector) + '.matches(":disabled, [aria-disabled=true]")').catch(() => false));
    await js(query(selector) + '.click()');
  };
  const state = () => js('window.api.getSpeechLibrary()');
  const pack = async id => (await state()).packs.find(p => p.id === id);
  const act = (action, id) => js('window.api.speechModelAction(' + JSON.stringify(action) + ',' + JSON.stringify(id) + ')');
  const capture = async name => {
    if (!process.env.TRILORAH_SPEECH_REVIEW) return;
    await wait(500);
    const page = await win.webContents.capturePage();
    fs.writeFileSync(path.join(process.env.TRILORAH_SPEECH_REVIEW, name + '.png'), page.resize({ width: win.getContentSize()[0] }).toPNG());
  };
  win.setSize(1360, 900);
  await click('[data-view=settings]');
  await click('[data-guide=settings-page-S-10b]');
  await until('speech models', () => js('!!document.querySelector("[data-guide=speech-model-moonshine-small]")'));
  if (legacy) {
    assert.equal((await state()).offline, 'whisper-base.en');
    assert.equal((await state()).cloud, false);
    await act('cloud');
    assert.equal((await state()).cloud, true);
    await act('offline');
    assert.equal((await state()).offline, 'whisper-base.en');
    await capture('speech-existing-whisper');
    await click('[data-guide=speech-use-moonshine-small]');
    await until('Moonshine selection after upgrade', async () => (await state()).offline === 'moonshine-small');
    console.log('PASS – retained Whisper after upgrade and cloud round trip');
  }
  assert.equal((await state()).offline, 'moonshine-small');
  assert.equal((await state()).cloud, false);
  const choose = async (code, locale, version) => {
    await until('available languages', () => js('document.querySelector("#service-language:enabled")?.options.length === 6'));
    await js(`(() => { const menu = document.querySelector('#service-language');
      menu.value = ${JSON.stringify(code)}; menu.dispatchEvent(new Event('change', {bubbles:true})); })()`);
    await until('saved language ' + code, async () => (await state()).engineLanguage === code &&
      await js('document.querySelector("#service-language:enabled")?.value === ' + JSON.stringify(code)));
    const library = await state();
    assert.equal(library.language, locale);
    assert.equal(library.displayVersion, version);
    assert.equal(library.cloud, false);
    assert.equal(library.recommended, code === 'en' ? 'moonshine-small' : 'whisper-base');
    assert.ok(!library.job);
    if (code !== 'en') assert.equal(library.offline, 'whisper-base');
  };
  const initial = await state();
  assert.ok(initial.computer.processors > 0 && initial.computer.memoryGiB > 0);
  assert.equal(initial.recommended, 'moonshine-small');
  assert.equal(await js('document.querySelector("[data-guide=settings-whisperModelSize]").open'), false);
  assert.equal(await js('Array.from(document.querySelectorAll("[data-guide^=speech-model-]")).filter(el => el.checkVisibility()).length'), 1);
  assert.match(await js('document.querySelector("[data-guide=speech-recommendation]").innerText'), /GB of memory.*Moonshine Small/);
  const storage = await js('document.querySelector("[data-guide=speech-storage]").innerText');
  if (initial.computer.freeBytes === null) assert.match(storage, /check free storage/);
  else assert.match(storage, /[\d.]+ (GB|MB) free where models are stored/);
  await capture('speech-models');
  await choose('es', 'es', 'RVR');
  assert.equal(await js('window.api.getSessionVersion()'), 'RVR');
  await capture('speech-spanish');
  await click('[data-guide=settings-page-S-10c]');
  await until('Language page', () => js('document.querySelector("[data-guide=setting-displayVersion]")?.textContent.includes("RVR")'));
  await capture('speech-language');
  await js('window.api.setSessionVersion("KJV")');
  await choose('zh', 'zh-CN', 'CUV');
  assert.equal(await js('window.api.getSessionVersion()'), 'KJV');
  await js('window.api.setSessionVersion(null)');
  assert.equal(await js('window.api.getSessionVersion()'), 'CUV');
  await choose('hi', 'hi', 'CUV');
  assert.ok(await js('document.body.innerText.includes("No bundled Hindi Bible")'));
  await choose('fr', 'fr', 'APEE');
  await choose('pt', 'pt-BR', 'AA');
  await choose('en', 'en-US', 'KJV');
  assert.equal((await state()).offline, 'moonshine-small');
  await click('[data-guide=settings-page-S-10b]');
  await until('back to Audio & speech', () => js('!!document.querySelector("[data-guide=speech-offline-models]")'));
  console.log('PASS – one recommendation, six languages, per-service Bible override and restoration');
  if (!(await pack('moonshine-small')).installed) {
    // First listen must provision the default before requesting audio.
    await js('window.api.startListening()');
    await until('first download', async () => (await state()).job?.id === 'moonshine-small');
    await until('visible progress', () => js('!!document.querySelector("progress[aria-label*=Moonshine]")'));
    await capture('speech-downloading');
    await until('Small on disk', async () => {
      const library = await state();
      if (!library.job && !library.listening) throw Error('First listen could not download Small');
      return library.packs.find(p => p.id === 'moonshine-small')?.installed;
    }, 240000);
    await js('window.api.stopListening()');
    await until('first listen stopped', async () => !(await state()).listening);
  }
  const test = async id => {
    await act('test', id);
    const check = (await pack(id)).check;
    console.log('Test', id, check);
    assert.ok(check.ratio > 0);
    assert.match(check.text, /proverbs/i);
  };
  await click('[data-guide=speech-test-moonshine-small]');
  await until('speed result', async () => !!(await pack('moonshine-small')).check, 65000);
  const small = (await pack('moonshine-small')).check;
  console.log('Test moonshine-small', small);
  assert.match(small.text, /proverbs/i);
  for (const id of ['moonshine-medium', 'nemotron', 'whisper-base.en']) if ((await pack(id)).installed) await test(id);
  await until('speed result', async () => !(await state()).job && await js('document.body.innerText.includes("× real time") && !!document.querySelector("[data-guide=speech-test-moonshine-small]:not([aria-disabled])")'));
  await capture('speech-checked');
  if (process.env.TRILORAH_SPEECH_REVIEW) {
    win.setSize(1024, 720);
    await js('document.querySelector("[data-guide=settings-asrProvider]").scrollIntoView({block:"center"})');
    await capture('speech-compact');
    assert.equal(await js('Array.from(document.querySelectorAll("[data-guide=settings-asrProvider] li")).every(row => row.scrollWidth <= row.clientWidth)'), true);
    win.setSize(1360, 900);
  }
  assert.equal(await js('document.querySelector("[data-guide=settings-whisperModelSize]").open'), false, 'Speed checks should keep the other downloads collapsed');
  await click('[data-guide=settings-whisperModelSize] summary');
  if (!(await pack('moonshine-tiny')).installed) {
    await click('[data-guide=speech-download-moonshine-tiny]');
    await until('download', async () => {
      const message = await js('document.querySelector("[data-guide=settings-asrProvider] [role=alert]")?.textContent');
      if (message) throw Error(message);
      return (await pack('moonshine-tiny')).installed;
    }, 180000);
  }
  await test('moonshine-tiny');
  await click('[data-guide=speech-use-moonshine-tiny]');
  await until('switch to Tiny', async () => (await state()).offline === 'moonshine-tiny');
  await click('[data-guide=speech-use-moonshine-small]');
  await until('switch to Small', async () => (await state()).offline === 'moonshine-small');
  await click('[data-guide=speech-remove-moonshine-tiny]');
  await click('[data-guide=speech-confirm-moonshine-tiny]');
  await until('removal', async () => !(await pack('moonshine-tiny')).installed);
  // A browser MediaStream exercises the actual audio capture and resampling
  // pipeline even on Macs where the audio sandbox cannot open a fake WAV.
  await js(`navigator.mediaDevices.getUserMedia = async () => {
    const ctx = new AudioContext();
    const audio = await ctx.decodeAudioData(Uint8Array.from(atob("${fs.readFileSync(sample).toString('base64')}"), c => c.charCodeAt(0)).buffer);
    const out = ctx.createMediaStreamDestination();
    const src = ctx.createBufferSource();
    src.buffer = audio;
    src.connect(out);
    await ctx.resume();
    src.start(ctx.currentTime + 0.5);
    return out.stream;
  }; true`);
  await js('window.heard = []; window.statuses = []; window.api.onAsrStatus(s => window.statuses.push(s)); window.api.onTranscriptLine(line => window.heard.push(line)); window.api.startListening()');
  await until('service audio', async () => {
    const { statuses, heard } = await js('({statuses, heard})');
    if (statuses.some(s => /error/i.test(s))) throw Error(JSON.stringify(statuses));
    return heard.find(line => line.isFinal && /proverbs/i.test(line.text));
  }, 30000);
  console.log('Service heard', await js('window.heard.slice(0, 8)'));
  assert.equal((await state()).listening, true);
  await assert.rejects(act('test', 'moonshine-small'), /Stop listening/);
  await assert.rejects(js('window.api.setServiceLanguage("es")'), /Stop listening/);
  await until('language locked', () => js('document.querySelector("#service-language").disabled'));
  await js('window.api.stopListening()');
  await until('service stop', async () => !(await state()).listening);
  await js('window.api.createPreacherProfile("test", "Test")');
  await js('window.api.startPreacherTraining("test", "whisper-local", ["Proverbs"])');
  const training = await until('training', async () => {
    const s = await js('window.api.getPreacherTraining()');
    return s && ['finished', 'error'].includes(s.status) ? s : null;
  }, 40000);
  assert.equal(training.results[0]?.outcome, 'caught', JSON.stringify(training));
  await click('[data-guide=settings-whisperModelSize] summary');
  await click('[data-guide=speech-online-options] summary');
  await js('document.querySelector("[data-guide=speech-online-options]").scrollIntoView({block:"center"})');
  await until('unlocked controls', () => js('!document.querySelector("#speech-cloud-key").disabled'));
  await capture('speech-cloud');
  await js(`const keyInput = document.getElementById("speech-cloud-key");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(keyInput, 'dummy-test-value');
    keyInput.dispatchEvent(new Event('input', {bubbles:true}));`);
  await click('[data-guide=speech-online-options] button[type=submit]');
  await until('optional key', async () => (await state()).hasCloudKey);
  assert.equal((await state()).cloud, false);
  assert.equal(await js('window.api.getSetting("deepgramApiKey")'), undefined);
  assert.equal((await js('window.api.getSettings()')).deepgramApiKey, undefined);
  await click('[data-guide=speech-cloud]');
  await until('opt in', async () => (await state()).cloud);
  await click('[data-guide=speech-offline]');
  await until('opt out', async () => !(await state()).cloud);
  assert.equal((await state()).offline, 'moonshine-small');
  assert.equal((await state()).cloud, false);
  console.log('PASS – offline default, speed checks, picker, removal, service and voice training');
}
function finish(code) {
  process.chdir(root);
  // Remove only the disposable model directory created here. The rest of
  // the Chromium profile may still have open files on Windows.
  if (fs.existsSync(models)) fs.rmSync(models, { recursive: true });
  app.exit(code);
}
run().then(() => finish(0)).catch(async e => {
  console.error(e);
  const win = BrowserWindow.getAllWindows().find(w => w.webContents.getURL().endsWith('/index.html'));
  if (win) console.log(await win.webContents.executeJavaScript('({statuses:window.statuses,heard:window.heard?.slice(0,5),alert:document.querySelector("[data-guide=settings-asrProvider] [role=alert]")?.textContent})').catch(() => null));
  finish(1);
});
