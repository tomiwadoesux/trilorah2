// Run after npm run build with npx electron scripts/console-ui-smoke.cjs.
// This window has a test bridge and no access to a service or a projector.
if (process.type === 'renderer') {
  const { contextBridge, ipcRenderer } = require('electron');
  const item = (number, version, text) => ({ name: 'Ruth 1:' + number, reference: 'Ruth 1:' + number, version, text });
  const desk = {
    revision: 'original', live: item(4, 'WEB', 'Live words'), ready: null,
    transcript: 'Words from before the popup opened.',
    catches: [{ reference: 'Ruth 1:6', version: 'WEB', text: 'Caught before opening' }],
  };
  const snapshot = { epoch: 1, seq: 1, target: 'trilorah', listening: true, desk, screen: 'live',
    consoleInput: 'Test mixer', live: null, preview: { book: 'John', chapter: 3, verse: 16, version: 'KJV', text: 'Old catch' } };
  const commands = [];
  const changes = new Set();
  contextBridge.exposeInMainWorld('api', {
    commands: () => commands,
    fitConsole: height => ipcRenderer.send('test-height', height),
    getAudioCaptureCapabilities: async () => ({ deviceAudio: true }),
    setSetting: async (key, value) => {
      if (key !== 'micDeviceLabel') return false;
      snapshot.consoleInput = value;
      return true;
    },
    findHeardScripture: async () => ({
      heard: 'Joseph was sold', matches: [{ reference: 'Genesis 37:28', version: 'ASV', text: 'Joseph' }],
    }),
    getSessionVersion: async () => 'KJV',
    onEngineEvent: (name, fn) => {
      if (name === 'on-console-changed') changes.add(fn);
      return () => changes.delete(fn);
    },
    choose: () => {
      desk.revision = 'changed';
      desk.ready = item(4, 'BSB', 'Selected words');
      for (const fn of changes) fn();
    },
    setScreen: state => {
      snapshot.screen = state;
      for (const fn of changes) fn();
    },
    speak: () => {
      desk.transcript = 'Fresh speech after staging.';
      desk.catches = [];
      for (const fn of changes) fn();
    },
    controlCommand: async (command, revision) => {
      if (!['status', 'target.list'].includes(command.kind)) commands.push({ command, revision });
      if (command.kind === 'listen.stop') snapshot.listening = false;
      if (command.kind === 'listen.start') snapshot.listening = true;
      if (command.kind === 'live.next') {
        desk.ready = item(5, 'WEB', 'Next words');
        desk.revision = 'next';
      }
      if (command.kind === 'scripture.stage') {
        desk.ready = { name: command.reference, reference: command.reference, text: 'Joseph', version: command.version };
        desk.revision = 'found';
      }
      if (command.kind === 'live.take' && desk.revision === revision) {
        desk.live = desk.ready;
        desk.ready = null;
        desk.revision = 'sent';
      }
      return { ok: true, op: 'test', snapshot };
    },
  });
} else {
  const { app, BrowserWindow, ipcMain } = require('electron');
  const assert = require('node:assert/strict');
  const path = require('node:path');
  const os = require('node:os');
  const fs = require('node:fs');
  app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'trilorah-console-test-')));
  app.whenReady().then(async () => {
    const win = new BrowserWindow({
      show: false, frame: false, transparent: true, width: 850, height: 530,
      webPreferences: { preload: __filename, partition: 'console-test', backgroundThrottling: false },
    });
    const run = code => win.webContents.executeJavaScript(code);
    win.webContents.on('console-message', (event) => {
      if (event.level === 'error') console.error(event.message);
    });
    ipcMain.on('test-height', (_event, height) => win.setContentSize(win.getSize()[0], height));
    const wait = async check => {
      for (let attempt = 0; attempt < 100; attempt++) {
        if (await run(check)) return;
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      throw Error('Timed out waiting for ' + check + ' in ' + await run('document.body.innerText.slice(0, 240)'));
    };
    const click = async selector => run(`document.querySelector('${selector}').click()`);
    win.webContents.session.setPermissionRequestHandler((_wc, _permission, allow) => allow(false));
    await win.loadFile(path.resolve(__dirname, '../dist/console.html'), { search: 'skin=silver' }); // the silver console under test; the default popup is now StudioConsole
    const act = key => click('[data-act="' + key + '"]');
    const row = text => run(`[...document.querySelectorAll('.sr-content button')].find(el => el.textContent.includes(${JSON.stringify(text)})).click()`);
    const shot = async name => {
      if (!process.env.CONSOLE_TEST_SHOTS) return;
      await new Promise(resolve => setTimeout(resolve, 570));
      const image = await win.webContents.capturePage();
      fs.writeFileSync(path.join(os.tmpdir(), 'trs-remote-' + name + '.png'), image.toPNG());
    };
    await wait('document.querySelector(".silver-remote .channel.a .ref")?.textContent === "Ruth 1:4"');
    await wait('innerHeight < 300');
    const closedHeight = await run('innerHeight');
    assert.equal(await run('document.querySelector(".send").disabled'), true);
    assert.equal(await run('!!document.querySelector(".channel.b .ref, input[type=search]")'), false);
    assert.equal(await run('document.querySelector(".peek span").textContent'), 'Live words');
    await shot('live');
    await act('live');
    await wait('innerHeight > 330 && document.querySelector(".caption")?.textContent.includes("WEB")');
    await shot('passage');
    await row('Transcript');
    await wait('document.querySelector(".versecopy")?.textContent.includes("before the popup opened")');
    await act('more');
    await row('Catches');
    await wait('document.querySelector(".detail")?.textContent.includes("Ruth 1:6")');
    assert.equal(await run('document.querySelector(".send").disabled'), true);
    await act('live');
    await run('window.api.choose()');
    await wait('document.querySelector(".channel.b .ref")?.textContent==="Ruth 1:4"');
    assert.equal(await run('document.querySelector(".versecopy").textContent'), 'Live words');
    await act('ready');
    await wait('document.querySelector(".caption").textContent.includes("BSB")');
    assert.equal(await run('document.querySelector(".versecopy").textContent'), 'Selected words');
    assert.equal(await run('document.querySelector(".silver-remote").textContent.includes("KJV")'), false);
    await shot('ready');
    await act('mic');
    await wait('document.querySelector(".detail").textContent.includes("System default")');
    await row('System default');
    await wait('document.querySelector(".dial").ariaLabel.includes("System default")');
    await shot('inputs');
    assert.deepEqual(await run('window.api.commands()'), []);
    await row('Stop listening');
    await wait('document.querySelector(".mic-label").textContent === "Mic off"');
    await row('Resume listening');
    await wait('document.querySelector(".mic-label").textContent === "Listening"');
    await act('find');
    await wait('document.querySelector(".detail").textContent.includes("Genesis 37:28")');
    assert.equal(await run('document.querySelector(".send").disabled'), true);
    await row('Stage');
    await wait('document.querySelector(".channel.b .ref")?.textContent==="Genesis 37:28"');
    assert.equal(await run('document.querySelector(".channel.a .ref").textContent'), 'Ruth 1:4');
    assert.deepEqual(await run('window.api.commands().map(x=>x.command.kind)'), ['listen.stop', 'listen.start', 'scripture.stage']);
    assert.equal(await run('window.api.commands().at(-1).command.version'), 'ASV');
    await run('window.api.speak()');
    await row('Transcript');
    await wait('document.querySelector(".versecopy")?.textContent.includes("Fresh speech after staging")');
    assert.equal(await run('document.querySelector(".channel.b .ref").textContent'), 'Genesis 37:28');
    await act('go');
    await wait('document.querySelector(".channel.a .ref").textContent==="Genesis 37:28"');
    assert.equal(await run('window.api.commands().at(-1).revision'), 'found');
    assert.equal(await run('document.querySelector(".send").disabled'), true);
    await click('.sr-content .exit');
    await wait('innerHeight === ' + closedHeight);
    await act('next');
    await wait('document.querySelector(".channel.b .ref")?.textContent==="Ruth 1:5"');
    assert.equal(await run('document.querySelector(".channel.a .ref").textContent'), 'Genesis 37:28');
    for (const state of ['black', 'logo']) {
      await run(`window.api.setScreen("${state}")`);
      await wait(`document.querySelector(".channel.a .ref").textContent === "${state}"`);
      for (const key of ['go', 'undo', 'clear']) {
        assert.equal(await run(`document.querySelector('[data-act="${key}"]').disabled`), true);
      }
    }
    await run('window.api.setScreen("live")');
    await wait('!document.querySelector(".send").disabled');
    await act('more');
    await row('Appearance');
    await row('Full console');
    await wait('!!document.querySelector(".ds-air")');
    console.log('Silver Remote checks passed for window fit, edition sync, mic controls, speech staging and explicit send.');
    await win.loadFile(path.resolve(__dirname, '../dist/console.html'), { search: 'skin=silver' }); // the silver console under test; the default popup is now StudioConsole
    await wait('document.querySelector(".ds-air")?.textContent.includes("1:4WEB")');
    assert.equal(await run('document.querySelector(".ds-send").disabled'), true);
    assert.equal(await run('document.querySelector(".ds-text").textContent'), 'Live words');
    assert.equal(await run('!!document.querySelector(".ds-cue")'), false);
    await run('window.api.choose()');
    await wait('document.querySelector(".ds-cue")?.textContent.includes("1:4BSB")');
    for (const [width, height] of [[850, 530], [400, 780], [340, 480], [650, 480]]) {
      win.setContentSize(width, height);
      await wait(`innerWidth === ${width} && innerHeight === ${height}`);
      for (const finish of ['orbit', 'silver']) {
        await wait(`document.querySelector(".tc-body").dataset.finish === "${finish}"`);
        await run('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))');
        const hidden = await run(`[...document.querySelectorAll('.tc-body button, .tc-dock button')].filter(el => {
          const r = el.getBoundingClientRect();
          return !el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
        }).map(el => el.className)`);
        assert.deepEqual(hidden, [], finish + ' controls covered at ' + width + 'x' + height);
        assert.equal(await run('!!document.querySelector(".ds-version,.cc-version,.tc-versions")'), false);
        assert.equal(await run('document.querySelector(".tc-body").textContent.includes("KJV")'), false);
        assert.equal(await run('document.querySelector(".ds-text,.cc-text").textContent'), 'Selected words');
        if (process.env.CONSOLE_TEST_SHOTS) {
          const image = await win.webContents.capturePage();
          fs.writeFileSync(path.join(os.tmpdir(), 'trs-' + finish + '-' + width + '.png'), image.toPNG());
        }
        await click('.tc-switch');
      }
    }
    await wait('!!document.querySelector(".ds-air")');
    assert.deepEqual(await run('window.api.commands()'), []);
    await click('.tc-status');
    await wait('!!document.querySelector(".tc-panel[open]")');
    await run(`for(let i=0; i<2; i++) window.dispatchEvent(new KeyboardEvent('keydown',{code:'Space'}))`);
    await click('.tc-panel[open] .tc-panel-header button');
    assert.deepEqual(await run('window.api.commands()'), []);
    assert.match(await run('document.querySelector(".ds-air").textContent'), /1:4WEB/);
    await click('.ds-send');
    await wait('document.querySelector(".ds-air").textContent.includes("1:4BSB")');
    assert.equal(await run('!!document.querySelector(".ds-cue")'), false);
    assert.equal(await run('document.querySelector(".ds-send").disabled'), true);
    assert.deepEqual(await run('window.api.commands()'), [{ command: { kind: 'live.take' }, revision: 'changed' }]);
    console.log('Console controls, finishes, menu interlock, desktop version sync and explicit send passed.');
    win.destroy();
    app.exit(0);
  }).catch(error => { console.error(error); app.exit(1); });
}
