// After npm run build: npx electron scripts/sermon-commands-smoke.cjs
// Feed recognizer events through the normal desktop path in a disposable
// offline profile. No microphone, real projection window or cloud session.
const { app, BrowserWindow, ipcMain } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'trilorah-commands-'));
app.setAppPath(root);
app.setPath('userData', profile);
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('use-fake-device-for-media-stream');
app.on('browser-window-created', (_, win) => {
  win.hide();
  win.setFocusable(false);
  win.setIgnoreMouseEvents(true);
  win.webContents.setAudioMuted(true);
});
process.chdir(profile);
fs.mkdirSync('electron');
fs.symlinkSync(path.join(root, 'electron/data'), 'electron/data', 'junction');
for (const key of ['DEEPGRAM_API_KEY', 'HF_API_TOKEN', 'SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SECRET_KEY', 'DESIGN_MODE', 'SANDBOX']) delete process.env[key];
process.env.NODE_ENV = 'test';
process.env.TRILORAH_HIDDEN = '1';
process.env.SUPABASE_URL = 'http://127.0.0.1:1';
process.env.SUPABASE_PUBLISHABLE_KEY = 'offline-test';
fs.writeFileSync('config.json', JSON.stringify({
  remoteControlEnabled: false, slowPathEnabled: false, agentEnabled: false,
  voiceCommandsEnabled: true, displayVersion: 'KJV',
}));
require('../dist-electron/main.js');
ipcMain.removeHandler('catch-signal');
ipcMain.handle('catch-signal', () => 'none');
ipcMain.removeAllListeners('start-listening');

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(label, read) {
  for (let i = 0; i < 180; i++) {
    const value = await read();
    if (value) return value;
    await wait(80);
  }
  throw Error('Timed out waiting for ' + label);
}

async function run() {
  await app.whenReady();
  const win = await until('operator', () => BrowserWindow.getAllWindows().find(w => w.webContents.getURL().endsWith('/index.html')));
  assert.equal(win.isVisible(), false);
  const js = code => win.webContents.executeJavaScript(code);
  const shot = async name => {
    if (!process.env.TRILORAH_COMMAND_REVIEW) return;
    await wait(400);
    const page = await win.webContents.capturePage();
    fs.writeFileSync(path.join(process.env.TRILORAH_COMMAND_REVIEW, name + '.png'), page.resize({ width: win.getContentSize()[0] }).toPNG());
  };
  win.setSize(1300, 840);
  await until('ready', () => js('!!document.querySelector(".catches-pane")').catch(() => false));
  await js(`
    window.lines = []; window.cards = []; window.actions = []; window.steps = [];
    window.api.onTranscriptLine(d => lines.push([d.text, d.isFinal]));
    window.api.onVoiceCommand(d => actions.push(d.kind));
    window.api.onVersePreview(d => { if (!d.operatorPush) cards.push([d.book, d.chapter, d.verse, d.endVerse ?? null]); });
    window.api.onReadAlongNav(d => steps.push(d));
    true
  `);
  const hear = async (text, final = true, times = 1) => {
    const command = JSON.stringify({ kind: 'transcript.hear', text, final });
    assert.ok(await js(`Promise.all(Array.from({length: ${times}}, () => window.api.controlCommand(${command}))).then(rs => rs.every(r => r.ok))`));
  };
  const tabs = () => js('[...document.querySelectorAll(".scripture-tab__select span")].map(e => e.textContent)');
  const live = () => js('window.api.getOutputContent().then(({verse:v}) => v && [v.book, v.chapter, v.verse, v.endVerse ?? null])');
  const show = async reference => {
    await js(`window.api.mobileVerse(${JSON.stringify(reference)}, 'KJV', true)`);
    await until(reference, () => js(`[...document.querySelectorAll('.scripture-tab__select')].some(e => e.textContent === '${reference}live')`));
    await wait(200);
  };

  const sentence = 'will know that his word';
  await hear(sentence + 's', false, 6);
  await hear(sentence, false, 4);
  await hear(sentence, true, 2);
  await until('committed transcript', () => js('lines.at(-1)?.[1]'));
  assert.deepEqual(await js('lines'), [[sentence + 's', false], [sentence, false], [sentence, true]]);

  await hear('Ezekiel chapter thirty four verse twenty three');
  await until('single verse', async () => (await tabs()).includes('Ezekiel 34:23'));
  await hear('to verse twenty', false);
  await hear('to verse twenty six');
  await until('extended suggestion', async () => (await tabs()).includes('Ezekiel 34:23-26'));
  assert.deepEqual(await tabs(), ['Ezekiel 34:23-26']);
  assert.deepEqual(await js('cards'), [['Ezekiel', 34, 23, null], ['Ezekiel', 34, 23, 26]]);
  await shot('suggestion');

  await hear('Ezekiel chapter thirty four verse twenty four');
  await show('Ezekiel 34:24');
  await hear('through verse twenty seven');
  await until('extended preview', () => js('cards.at(-1)[3] === 27'));
  assert.deepEqual(await live(), ['Ezekiel', 34, 24, null]);
  await shot('projection-held');

  await show('John 3:15-17');
  const count = await js('cards.length');
  await hear('and Jesus answered and said', false);
  await hear('and Jesus answered and said unto him');
  await hear('the next verse', false);
  await hear('the next verse tells us to pray');
  assert.equal(await js('cards.length'), count);
  await hear('next verse', false, 3);
  await until('verse 16', async () => (await live())[2] === 16);
  await wait(3400); // later than the navigation debounce
  await hear('Next verse.', true, 2);
  await hear('Next verse, next verse please.');
  await wait(250);
  assert.deepEqual(await live(), ['John', 3, 16, null]);
  await shot('next-verse');
  await hear('previous verse', false);
  await hear('previous verse');
  await hear('Go back one verse, please.');
  await until('verse 15', async () => (await live())[2] === 15);
  assert.deepEqual(await js('steps'), ['next', 'previous']);
  assert.deepEqual(await js('actions'), ['navigate-next', 'navigate-previous']);

  await hear('Jesus answered and said unto him');
  await hear('verily verily I say unto thee', false);
  assert.equal(await js('cards.length'), count);
  await hear('verily verily I say unto thee except a man be born again');
  await until('distinctive quote', () => js(`cards.length > ${count}`));
  assert.deepEqual(await js(`cards.slice(${count})`), [['John', 3, 3, null]]);
  assert.deepEqual(await js('window.api.getVerseQueue()'), []);
  assert.deepEqual(await live(), ['John', 3, 15, null]);
  const marked = () => js("document.querySelector('.catches-pane .catch-spot__text mark')?.textContent.toLowerCase()");
  await until('operator quotation emphasis', async () => (await marked())?.includes('except a man be born again'));
  if (process.env.TRILORAH_COMMAND_REVIEW) {
    win.setSize(1080, 710);
    await shot('compact');
    await until('last word visible after resize', () => js(`(() => {
      const el = document.querySelector('.preaching-card__caption');
      return el && el.scrollHeight - el.scrollTop <= el.clientHeight + 1;
    })()`));
    await js('document.querySelector("[data-guide=library-songs]").click()');
    await shot('songs');
    await js('document.querySelector("[data-guide=library-scriptures]").click()');
  }
  await hear('He gave us his only Son');
  await until('John 3:16 KJV wording', async () => await marked() === 'he gave his only begotten son');
  assert.deepEqual(await js('cards.at(-1)'), ['John', 3, 16, null]);
  await shot('emphasis');
  assert.deepEqual(await live(), ['John', 3, 15, null]);

  await hear('He simply said, Lazarus, come forth.');
  await until('focused story', () => js("cards.at(-1)?.[2] === 43"));
  assert.deepEqual(await js('cards.at(-1)'), ['John', 11, 43, null]);
  await hear('John chapter eleven verse thirty nine to forty five');
  await until('full explicit reading', () => js('cards.at(-1)?.[3] === 45'));
  const before = await js('cards.length');
  await hear('Now listen carefully, Lazarus, come forth!');
  await until('evidence on existing catch', async () => (await marked())?.includes('lazarus, come forth'));
  assert.equal(await js('cards.length'), before);
  await show('John 11:39-45');
  await hear('Now he simply said, Lazarus, come forth.');
  await hear('What the next verse tells us is very important');
  await wait(300);
  assert.equal(await js('cards.length'), before);
  assert.deepEqual(await live(), ['John', 11, 39, 45]);

  // Drive the real follower from the text feed. Skip capture entirely.
  win.webContents.send('on-asr-status', 'Listening...');
  await show('John 3:16');
  await js(`document.querySelector('[data-guide="scripture-auto-advance"]').click()`);
  await until('following', () => js("document.querySelector('.scripture-tools__status')?.textContent.includes('Following')"));
  const current = await js('window.api.getOutputContent().then(({verse})=>verse.text)');
  assert.equal(current.includes('<mark'), false);
  await hear(current, false);
  await hear(current);
  await hear('Church, notice the word everlasting here.');
  await wait(400);
  assert.deepEqual(await live(), ['John', 3, 16, null]);
  await hear('Stay on this verse');
  await until('explicit hold', () => js("document.querySelector('.scripture-tools__status')?.textContent.includes('Holding')"));
  await hear('For God sent not his Son into the world');
  await wait(400);
  assert.deepEqual(await live(), ['John', 3, 16, null]);
  await hear('Next, please.');
  await hear('Next verse, next verse.');
  await until('one spoken step', async () => (await live())[2] === 17);
  await wait(350);
  assert.deepEqual(await live(), ['John', 3, 17, null]);
  await hear('He that believeth on him is not condemned');
  await until('reading resumed', async () => (await live())[2] === 18);
  await hear('Previous, please.');
  await hear('Previous verse, previous verse.');
  await until('one previous step', async () => (await live())[2] === 17);
  await wait(300);
  assert.deepEqual(await live(), ['John', 3, 17, null]);

  // The same reading across an incomplete reference, a quotation and a
  // pronunciation aside. John must never receive the leading seven.
  const at = await js('cards.length');
  await hear('Nahum verse seven');
  await hear('The Lord is good');
  assert.equal(await js('cards.length'), at);
  await hear('a stronghold in the day of trouble');
  await until('chapter from the reading', async () => (await tabs()).includes('Nahum 1:7'));
  await hear('In American English they say Nahum. In British English they say Nahum.');
  assert.equal(await js('cards.length'), at + 1);
  const activeCatch = () => js("document.querySelector('.catches-pane .catch-spot__ref')?.textContent");
  await hear('Look at verse twenty eight of Romans chapter eight');
  await until('intervening passage', async () => (await activeCatch()) === 'Romans 8:28');
  await wait(6100);
  await hear('Look at verse seven', false);
  await hear('Look at verse seven Nahum chapter one');
  await until('return to an older tab', async () => (await activeCatch()) === 'Nahum 1:7');
  await until('complete verse-first caption', () => js(`[...document.querySelectorAll('.preaching-card__caption .transcript-reference[data-pill]')]
    .some(el => el.textContent === 'Nahum 1:7')`));
  assert.deepEqual(await js(`cards.slice(${at})`), [['Nahum', 1, 7, null], ['Romans', 8, 28, null], ['Nahum', 1, 7, null]]);
  assert.equal((await tabs()).filter(label => label === 'Nahum 1:7').length, 1);
  assert.deepEqual(await live(), ['John', 3, 17, null]);
  await shot('nahum');

  await show('Nahum 1:7');
  await hear('The Lord is good, a strong hole in the day of trouble.');
  const caption = () => js("document.querySelector('.preaching-card--rail .preaching-card__caption')?.textContent.toLowerCase()");
  await until('caption matches the KJV reading', async () => (await caption())?.includes('strong hold'));
  assert.match(await js('lines.at(-1)[0]'), /strong hole/i);
  await hear('Bring three tins of milk.');
  await until('literal tins stay literal', async () => (await caption())?.includes('three tins of milk'));
  await hear('All these tins shall be added unto you.');
  await until('supported English phrase', async () => (await caption())?.includes('these things shall be added'));
  assert.match(await js('lines.at(-1)[0]'), /these tins/i);
  assert.deepEqual(await live(), ['Nahum', 1, 7, null]);
  await shot('contextual-caption');
  assert.equal(win.isVisible(), false);
  console.log('SERMON_COMMANDS_PASS');
}
run().then(() => app.exit(0), error => { console.error('SERMON_COMMANDS_FAIL', error); app.exit(1); });
setTimeout(() => app.exit(2), 90000).unref();
