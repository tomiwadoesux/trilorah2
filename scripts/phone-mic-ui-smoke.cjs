// After npm run build, run: npx electron scripts/phone-mic-ui-smoke.cjs
// Isolated renderer only. No desktop bridge, live phone, or projection.
const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'trilorah-phone-ui-'));
app.setPath('userData', profile);
app.whenReady().then(async () => {
  const win = new BrowserWindow({
    show: false, useContentSize: true, width: 1366, height: 656,
    webPreferences: { partition: 'phone-mic-test', backgroundThrottling: false },
  });
  win.webContents.session.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
  await win.loadFile(path.resolve(__dirname, '../dist/index.html'));
  const run = code => win.webContents.executeJavaScript(code);
  const find = id => `document.querySelector('[data-guide="${id}"]')`;
  const waitFor = async (id, present = true) => {
    for (let i = 0; i < 80; i++) {
      if (await run(`!!${find(id)}`) === present) return;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    assert.fail(`${id} did not become ${present ? 'visible' : 'hidden'}`);
  };
  const click = async id => { await waitFor(id); await run(`${find(id)}.click()`); };
  const reachable = async id => {
    // Calling click() alone would pass even with Live or a font card on top.
    assert.ok(await run(`(() => {
      const el = ${find(id)}, r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    })()`), id + ' is covered');
  };
  await click('library-themes');
  for (const [trigger, option] of [['audio-input', 'audio-option-phone'], ['mobile-tools', 'mobile-microphone']]) {
    for (const dismiss of ['close', 'escape', 'outside']) {
      await click(trigger);
      await click(option);
      await waitFor('phone-panel');
      await reachable('phone-close');
      await reachable('phone-connect');
      if (dismiss === 'close') await click('phone-close');
      if (dismiss === 'escape') await run("document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))");
      if (dismiss === 'outside') await run('document.elementFromPoint(100, 200).click()');
      await waitFor('phone-panel', false);
      assert.equal(await run('document.activeElement.dataset.guide'), trigger);
    }
  }
  console.log('Phone microphone controls and dismissal passed from Audio and Mobile.');
  win.destroy();
  app.exit(0);
}).catch(error => { console.error(error); app.exit(1); });
