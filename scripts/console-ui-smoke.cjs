// Run after npm run build with npx electron scripts/console-ui-smoke.cjs.
// This window has a test bridge and no access to a service or a projector.
if (process.type === 'renderer') {
  const { contextBridge } = require('electron');
  const bible = verse => ({ book: 'John', chapter: 3, verse, version: 'KJV', text: 'Test passage' });
  const snapshot = { epoch: 1, seq: 1, target: 'trilorah', listening: true, preview: bible(17), live: bible(16), screen: 'live' };
  const commands = [];
  contextBridge.exposeInMainWorld('api', {
    commands: () => commands,
    getSessionVersion: async () => 'KJV',
    getBibleVersions: async () => ({ versions: ['KJV', 'BSB'].map(code => ({ code, name: code, available: true, source: 'bundled' })) }),
    controlCommand: async command => {
      if (!['status', 'target.list'].includes(command.kind)) commands.push(command);
      if (command.kind === 'scripture.stage') snapshot.preview.version = command.version;
      if (command.kind === 'live.take') snapshot.live = { ...snapshot.preview };
      return { ok: true, op: 'test', snapshot };
    },
  });
} else {
  const { app, BrowserWindow } = require('electron');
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
    const wait = async check => {
      for (let attempt = 0; attempt < 100; attempt++) {
        if (await run(check)) return;
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      throw Error('Timed out waiting for ' + check);
    };
    const click = async selector => run(`document.querySelector('${selector}').click()`);
    win.webContents.session.setPermissionRequestHandler((_wc, _permission, allow) => allow(false));
    await win.loadFile(path.resolve(__dirname, '../dist/console.html'));
    await wait('document.querySelector(".ds-version")?.textContent === "KJV"');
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
        await click('.tc-switch');
      }
    }
    await wait('!!document.querySelector(".ds-air")');
    assert.deepEqual(await run('window.api.commands()'), []);
    await click('.ds-version');
    await wait('!!document.querySelector(".tc-panel[open]")');
    await run(`for(let i=0; i<2; i++) window.dispatchEvent(new KeyboardEvent('keydown',{code:'Space'}))`);
    await click('.tc-versions button:nth-child(2)');
    await wait('document.querySelector(".ds-cue").textContent.includes("BSB")');
    assert.deepEqual(await run('window.api.commands()'), [{ kind: 'scripture.stage', reference: 'John 3:17', version: 'BSB' }]);
    assert.match(await run('document.querySelector(".ds-air").textContent'), /3:16KJV/);
    await click('.ds-send');
    await wait('document.querySelector(".ds-air").textContent.includes("3:17BSB")');
    assert.deepEqual(await run('window.api.commands().at(-1)'), { kind: 'live.take' });
    console.log('Console controls, finishes, menu interlock, staging and explicit send passed.');
    win.destroy();
    app.exit(0);
  }).catch(error => { console.error(error); app.exit(1); });
}
