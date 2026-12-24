#!/usr/bin/env node
/*
 * Builds the chassis reference board: one local HTML page that shows, for
 * every component of the skeuomorphic redesign, the reference images found
 * for it, with why each fits Trilorah and what to take from it.
 *
 *   node scripts/chassis-refs-board.mjs
 *   open design/references/chassis/index.html
 *
 * Input:  design/references/chassis/<group>/manifest.json (+ the images)
 * Output: design/references/chassis/index.html
 *
 * The folder is gitignored: the images are other people's artwork, kept as a
 * private mood board, and the repository is public. Picks are kept in the
 * browser (localStorage) and can be copied out as text.
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..', 'design', 'references', 'chassis');
const GROUPS = ['owner', 'sites', 'vintage', 'live', 'kit', 'displays', 'windows', 'art'];

/* What each component is for in Trilorah, shown above its references. */
const USE = {
  K1: 'Every panel and card in the app is built from this: body, corners, edges, screws.',
  K2: 'The strip across the top of every panel and window, with its end cap and button cluster.',
  K3: 'All buttons: normal, hover, pressed, lit. Go live, Clear, Black, view switches.',
  K4: 'Tabs: Catches / Songs / Media / Run of service, and settings pages.',
  K5: 'On/off settings: glow on catch, offer songs, auto mode.',
  K6: 'The scripture and song search box, and every text field.',
  K7: 'Dialogs (import, phone mic, confirm) and dropdowns (audio source, Bible version).',
  K8: 'The handle you drag between catches and the stage to resize them.',
  K9: 'File / Service / View / Help, borrowed from the 7.css test but in chassis chrome.',
  D1: 'The hero readout: the verse reference plus the rolling transcript.',
  D2: 'The lettering inside every LCD readout.',
  D3: 'Mic level, confidence and the timer, all one meter style.',
  D4: "A preacher's trust percentage on the profile page.",
  D5: 'Wall boldness, shadow, size, volume, lyric size.',
  D6: 'Optional: only if a control reads better as a knob than a fader.',
  D7: 'The bottom strip: listening, Bible version, screens, people on the phone page.',
  D8: 'The "John 3:16 caught" notice.',
  D9: 'The stage timer and sermon clock, red past zero.',
  L1: 'The status orb: green listening, orange caught, red live.',
  L2: 'How the orb sits in its housing with the toolbar controls around it.',
  L3: 'The frame around the preview and live pictures.',
  L4: 'How preview and live sit side by side as one operator surface.',
  L5: 'The strip or bezel that lights up when a scripture is caught.',
  L6: 'The song dock: previous, play, next, and the lyric section readout.',
  L7: 'The whole LIVE screen as one organised surface.',
  W1: 'The catches list, song list, Bible results and run of service.',
  W2: 'Scrollbars inside every list.',
  W3: 'Settings / Options: tabs plus OK, Cancel, Apply.',
  W4: 'The dashboard: each card becomes a module with a label plate.',
  W5: 'Readiness: mic, Bible, displays as labelled status lights.',
  W6: 'Outputs: a bank of tiny screens showing what each display shows.',
  W7: "Voice training rounds on the preacher's page.",
  W8: 'The Bible shelf on the preacher page.',
  W9: 'The pop-up console.',
  A1: 'GENERATE: the app emblem, badge and tray icon. The one image you must make.',
  A2: 'GENERATE (optional): a sculpted housing for the orb, the one piece of jewelry.',
  A3: 'GENERATE (optional): tileable brushed metal / grain textures, one per finish.',
  A4: 'GENERATE (optional): how finishes (Onyx, Steel...) are shown in the skin picker.',
  A5: 'GENERATE (optional): the first-run moment, a dark chassis powering on.',
  A6: 'GENERATE (optional): book spines for the Bible shelf.',
};

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const groups = [];
for (const g of GROUPS) {
  const p = join(ROOT, g, 'manifest.json');
  if (!existsSync(p)) continue;
  try {
    const m = JSON.parse(readFileSync(p, 'utf8'));
    for (const c of m.components ?? []) {
      // A ref needs its image on disk, unless it is a link-only card (a site that blocks screenshots).
      c.refs = (c.refs ?? []).filter(r => (r.file && existsSync(join(ROOT, g, r.file))) || (!r.file && r.url));
    }
    groups.push({ key: g, ...m });
  } catch (e) {
    console.error(`skipping ${g}: ${e.message}`);
  }
}

const total = groups.reduce((n, g) => n + g.components.reduce((k, c) => k + c.refs.length, 0), 0);

const nav = groups.map(g => `
  <div class="nav-group">
    <a href="#g-${g.key}" class="nav-title">${esc(g.title)}</a>
    ${g.components.map(c => `<a href="#c-${esc(c.id)}">${esc(c.id)} · ${esc(c.name)} <span class="n">${c.refs.length}</span></a>`).join('')}
  </div>`).join('');

const body = groups.map(g => `
  <section class="group" id="g-${g.key}">
    <h2>${esc(g.title)}</h2>
    ${g.components.map(c => `
      <article class="comp" id="c-${esc(c.id)}">
        <header>
          <span class="id">${esc(c.id)}</span>
          <h3>${esc(c.name)}</h3>
          <p class="use">${esc(c.use ?? USE[c.id] ?? '')}</p>
          ${c.refs.length < 3 && !c.links ? `<p class="weak">Only ${c.refs.length} reference${c.refs.length === 1 ? '' : 's'} found. ${esc(c.note ?? '')}</p>` : ''}
        </header>
        <div class="cards">
          ${c.refs.map(r => {
            const key = `${g.key}/${r.file ?? r.url}`;
            const open = r.full ? `${g.key}/${r.full}` : (r.url ?? `${g.key}/${r.file}`);
            const host = r.url ? new URL(r.url).hostname.replace(/^www\./, '') : '';
            return `
          <figure class="card" data-key="${esc(key)}" data-label="${esc(`${c.id} ${c.name}: ${r.title}`)}">
            <a class="img" href="${esc(open)}" target="_blank" rel="noreferrer">${r.file ? `<img loading="lazy" src="${esc(`${g.key}/${r.file}`)}" alt="${esc(r.title)}">` : `<span class="plate">${esc(host)}<small>opens in your browser</small></span>`}</a>
            <figcaption>
              <b>${esc(r.title)}</b>
              ${r.why ? `<p><i>Why</i>${esc(r.why)}</p>` : ''}
              ${r.take ? `<p><i>Take</i>${esc(r.take)}</p>` : ''}
              ${r.avoid ? `<p class="avoid"><i>Avoid</i>${esc(r.avoid)}</p>` : ''}
              ${r.fetch ? `<p><i>Fetch</i>${esc(r.fetch)}</p>` : ''}
              ${r.licence ? `<p><i>Licence</i>${esc(r.licence)}</p>` : ''}
              <div class="row">
                <span class="links">${[
                  r.url && `<a href="${esc(r.url)}" target="_blank" rel="noreferrer">open ${esc(host)}</a>`,
                  r.code && `<a href="${esc(r.code)}" target="_blank" rel="noreferrer">code</a>`,
                  r.download && `<a href="${esc(r.download)}" target="_blank" rel="noreferrer">skin file</a>`,
                  r.full && `<a href="${esc(`${g.key}/${r.full}`)}" target="_blank">full sheet</a>`,
                  r.source_page && r.source_page !== r.url && `<a href="${esc(r.source_page)}" target="_blank" rel="noreferrer">source</a>`,
                ].filter(Boolean).join(' · ')}</span>
                <button type="button" class="pick">Pick</button>
              </div>
            </figcaption>
          </figure>`;
          }).join('')}
        </div>
      </article>`).join('')}
  </section>`).join('');

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Chassis references</title>
<style>
  :root {
    --ground: #010806; --panel: #07271c; --panel-2: #0b3426; --mint: #e5f3f2;
    --mint-dim: rgb(229 243 242 / 0.62); --mint-faint: rgb(229 243 242 / 0.14);
    --yellow: #e4d87a; --orange: #ffa32b; --red: #ff4b3a;
    --edge-light: rgb(255 255 255 / 0.10); --edge-dark: #000;
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; background: var(--ground); color: var(--mint); font: 13px/1.45 "Geist", -apple-system, "Segoe UI", system-ui, sans-serif; }
  a { color: var(--yellow); }
  .layout { display: grid; grid-template-columns: 260px 1fr; min-height: 100vh; }
  nav { position: sticky; top: 0; height: 100vh; overflow: auto; padding: 18px 14px 60px; border-right: 1px solid var(--mint-faint); background: linear-gradient(180deg, #03110c, var(--ground)); }
  nav h1 { font-size: 11px; letter-spacing: .22em; text-transform: uppercase; color: var(--yellow); margin: 0 0 4px; }
  nav .sum { color: var(--mint-dim); font-size: 11px; margin: 0 0 14px; }
  .nav-group { margin-bottom: 14px; display: flex; flex-direction: column; }
  .nav-group a { color: var(--mint-dim); text-decoration: none; padding: 2px 6px; border-radius: 3px; font-size: 12px; }
  .nav-group a:hover { color: var(--mint); background: var(--mint-faint); }
  .nav-group .nav-title { color: var(--mint); font-weight: 600; font-size: 11px; letter-spacing: .12em; text-transform: uppercase; margin-bottom: 2px; }
  .n { float: right; color: var(--mint-dim); font-variant-numeric: tabular-nums; }
  main { padding: 26px 32px 140px; min-width: 0; }
  .intro { max-width: 820px; color: var(--mint-dim); margin: 0 0 28px; }
  .intro b { color: var(--mint); }
  .group { margin-bottom: 56px; }
  .group > h2 { font-size: 12px; letter-spacing: .24em; text-transform: uppercase; color: var(--mint); display: flex; align-items: center; gap: 12px; margin: 0 0 18px; }
  .group > h2::after { content: ""; flex: 1; height: 1px; background: var(--mint-faint); }
  .comp { margin: 0 0 34px; padding: 16px; border-radius: 4px; background: linear-gradient(180deg, var(--panel-2), var(--panel)); box-shadow: inset 1px 1px 0 var(--edge-light), inset -1px -1px 0 var(--edge-dark), 0 0 0 1px #000, 0 8px 24px rgb(0 0 0 / .5); }
  .comp header { display: grid; grid-template-columns: auto 1fr; column-gap: 10px; align-items: baseline; margin-bottom: 12px; }
  .comp .id { font: 600 11px/1 "Share Tech Mono", ui-monospace, Menlo, monospace; color: #06110a; background: var(--yellow); padding: 3px 6px; border-radius: 2px; }
  .comp h3 { margin: 0; font-size: 15px; }
  .comp .use, .comp .weak { grid-column: 2; margin: 4px 0 0; color: var(--mint-dim); }
  .comp .weak { color: var(--orange); }
  .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; }
  .card { margin: 0; display: flex; flex-direction: column; border-radius: 3px; overflow: hidden; background: var(--ground); box-shadow: inset 0 0 0 1px var(--mint-faint); }
  .card.picked { box-shadow: inset 0 0 0 2px var(--yellow), 0 0 14px rgb(228 216 122 / .25); }
  .card .img { display: grid; place-items: center; height: 200px; background: repeating-conic-gradient(#050b09 0 25%, #08110d 0 50%) 0 0 / 16px 16px; }
  .card img { max-width: 100%; max-height: 200px; object-fit: contain; display: block; }
  .card .plate { display: flex; flex-direction: column; align-items: center; gap: 6px; font: 600 15px/1 ui-monospace, Menlo, monospace; color: var(--yellow); text-decoration: none; }
  .card .plate small { font: 11px/1 -apple-system, sans-serif; color: var(--mint-dim); }
  .card .img { text-decoration: none; }
  .links { font-size: 11.5px; }
  figcaption { padding: 10px 12px 12px; display: flex; flex-direction: column; gap: 5px; flex: 1; }
  figcaption b { font-size: 12.5px; }
  figcaption p { margin: 0; color: var(--mint-dim); font-size: 12px; overflow-wrap: anywhere; }
  figcaption i { font-style: normal; font-size: 9.5px; letter-spacing: .14em; text-transform: uppercase; color: var(--yellow); margin-right: 6px; }
  figcaption .avoid i { color: var(--orange); }
  .row { margin-top: auto; padding-top: 6px; display: flex; align-items: center; justify-content: space-between; }
  .pick { font: inherit; font-size: 11px; color: var(--mint); background: linear-gradient(180deg, #16442f, #0a2a1d); border: 0; border-radius: 2px; padding: 4px 12px; box-shadow: inset 1px 1px 0 var(--edge-light), inset -1px -1px 0 var(--edge-dark), 0 0 0 1px #000; cursor: pointer; }
  .picked .pick { color: #06110a; background: var(--yellow); }
  .picks { position: fixed; right: 18px; bottom: 18px; width: 340px; max-height: 50vh; display: flex; flex-direction: column; gap: 8px; padding: 12px; border-radius: 4px; background: #03110c; box-shadow: 0 0 0 1px #000, inset 0 0 0 1px var(--mint-faint), 0 10px 30px rgb(0 0 0 / .6); }
  .picks b { font-size: 11px; letter-spacing: .14em; text-transform: uppercase; color: var(--yellow); }
  .picks textarea { flex: 1; min-height: 90px; resize: vertical; background: var(--ground); color: var(--mint); border: 1px solid var(--mint-faint); border-radius: 2px; font: 11px/1.4 ui-monospace, Menlo, monospace; padding: 6px; }
  @media (max-width: 800px) { .layout { grid-template-columns: 1fr; } nav { position: static; height: auto; } .picks { position: static; width: auto; margin: 16px; } }
</style>
</head>
<body>
<div class="layout">
  <nav>
    <h1>Trilorah · chassis references</h1>
    <p class="sum">${total} references across ${groups.reduce((n, g) => n + g.components.length, 0)} components</p>
    ${nav}
  </nav>
  <main>
    <p class="intro">Every component of the chassis redesign, with references that fit Trilorah's palette: <b>green-black ground, deep green panels, pale mint text, yellow for a catch</b>, and green, orange and red for listening, caught and live. Press <b>Pick</b> on the ones you want; your picks collect in the box at the bottom right, ready to copy back. Click an image to open it full size. These images belong to their makers and stay on this computer.</p>
    ${body}
  </main>
</div>
<div class="picks">
  <b>Your picks</b>
  <textarea id="picks" readonly placeholder="Nothing picked yet."></textarea>
</div>
<script>
  const KEY = 'chassis-ref-picks';
  let picks = [];
  try { picks = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch {}
  const out = document.getElementById('picks');
  function render() {
    document.querySelectorAll('.card').forEach(c => c.classList.toggle('picked', picks.includes(c.dataset.key)));
    out.value = picks.map(k => {
      const c = document.querySelector('.card[data-key="' + CSS.escape(k) + '"]');
      return c ? '- ' + c.dataset.label + ' (' + k + ')' : '- ' + k;
    }).join('\\n');
    try { localStorage.setItem(KEY, JSON.stringify(picks)); } catch {}
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('.pick');
    if (!b) return;
    const k = b.closest('.card').dataset.key;
    picks = picks.includes(k) ? picks.filter(x => x !== k) : [...picks, k];
    render();
  });
  out.addEventListener('focus', () => out.select());
  render();
</script>
</body>
</html>
`;

writeFileSync(join(ROOT, 'index.html'), html);
console.log(`${join(ROOT, 'index.html')} · ${total} references in ${groups.length} groups`);
