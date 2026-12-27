#!/usr/bin/env node
/*
 * One-time seeding of the Studio screen canvas from the v6 handoff prototype.
 *
 *   node design/studio-canvas/seed.mjs
 *
 * Loads design/studio-v6/Trilorah-Studio-v6.html headless at 1600×920, and for
 * the Live view writes:
 *   parts/*.html   one file per region of the screen (toolbar, library, live
 *                  output, and the four dock cards), every icon re-rendered
 *                  from the Nubo pack (Line; Duo on the selected control)
 *   studio.css     the prototype's stylesheet, re-rooted on .s6
 *   assets/*.webp  the Field Studies plates the screen shows, rasterised
 *
 * After seeding, the parts are edited by hand as the owner redesigns each
 * component. Re-running this OVERWRITES them with the raw v6 look, so it is
 * only for seeding another view. build.mjs turns the parts into artboards.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { launchChrome, sleep } from '../../scripts/lib/headless-chrome.mjs';

const require = createRequire(import.meta.url);
const Line = require('@nubo-icons/react');
const Duo = require('@nubo-icons/react/duo');
const root = path.resolve(new URL('../..', import.meta.url).pathname);
const here = path.join(root, 'design/studio-canvas');
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-seed-'));
const only = process.argv.includes('--force') ? null : fs.existsSync(path.join(here, 'parts/toolbar.html'));
if (only) { console.error('parts/ already seeded. Pass --force to overwrite them with the raw v6 look.'); process.exit(1); }

/* Trilorah's semantic icon names → Nubo exports (shared/icons/nubo.ts). */
const SEM = Object.fromEntries([...fs.readFileSync(path.join(root, 'shared/icons/nubo.ts'), 'utf8').matchAll(/'([a-z-]+)':\s*'([A-Za-z]+)'/g)].map((m) => [m[1], m[2]]));

const nubo = (name, size, duo, keep) => {
  const exportName = name.startsWith('sem:') ? SEM[name.slice(4)] : name;
  const Comp = (duo ? Duo : Line)[exportName] || Line[exportName];
  if (!Comp) throw new Error('no Nubo icon for ' + name);
  /* The stylesheet sizes a few icons by their semantic name, so that name rides along. */
  const semantic = name.startsWith('sem:') ? { 'data-icon': name.slice(4) } : {};
  return renderToStaticMarkup(createElement(Comp, { size, className: keep || undefined, ...semantic }));
};

const capture = async ({ view }) => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const headButton = (re) => [...document.querySelectorAll('.library .panel-head button')].find((b) => re.test(b.textContent));
  headButton(view === 'verses' ? /Verses/ : /Schedule/).click();
  await wait(500);
  const app = document.getElementById('app');
  if (!document.getElementById('s6-nubo')) {
    const st = document.createElement('style');
    st.id = 's6-nubo';
    st.textContent = '[data-controls=classic] .glyph>svg:not(.px){display:block!important}';
    document.head.appendChild(st);
  }
  const report = [];
  const NS = 'http://www.w3.org/2000/svg';
  /* v6's pixel tiles, by what Nubo icon stands in when no vector sits beside one. */
  const PX = { clock: 'Clock', go: 'Play', plus: 'Plus', verse: 'BookOpen', calendar: 'Calendar', screen: 'Monitor', Live: 'Wifi', Songs: 'MusicNote', Slides: 'Monitor', Media: 'Image', Themes: 'SlidersHorizontal', Dashboard: 'SquaresFour', Mobile: 'DeviceMobile', settings: 'Gear', keys: 'Keyboard', folder: 'Folder' };
  for (const px of [...app.querySelectorAll('svg.px')]) {
    const name = px.classList[1].replace(/^px-/, '');
    const sib = [...px.parentElement.children].find((x) => x !== px && x.tagName.toLowerCase() === 'svg');
    if (!sib) {
      const ph = document.createElementNS(NS, 'svg');
      ph.setAttribute('data-nubo', PX[name] || 'Circle');
      ph.setAttribute('data-size', '16');
      px.before(ph);
      if (!PX[name]) report.push('pixel tile without a Nubo stand-in: ' + name);
    }
    px.remove();
  }
  /* The prototype's hand-drawn icons, recognised by their drawing, → Nubo. */
  const HAND = [["M12 2v2m0 16v2", "Sun"], ["M19.7 14.8", "Moon"], ["M9 4v16m7-11", "PanelLeft"], ["m6 9 6 6 6-6", "ChevronDown"], ["m7 10 5 5 5-5", "ChevronDown"], ["m14 6-6 6 6 6", "ChevronLeft"], ["m10 6 6 6-6 6", "ChevronRight"], ["M12 15V3m-4 4", "Download"], ["M3 4h14l4 4v12H3z", "Archive"], ["M12 4v16m-8-8h16", "Plus"], ["M12 6v6l4 2", "Clock"], ["M4 12h16m-6-6", "ArrowRight"], ["M12 17v4m-4 0h8", "Monitor"], ["<rect x=\"3.5\" y=\"4\" width=\"17\" height=\"13\"", "Monitor"], ["M3 9V3h6m6 0h6v6", "Maximize"], ["M3 3h7v7H3z", "SquaresFour"], ["<rect x=\"3\" y=\"3\" width=\"7\" height=\"7\"", "SquaresFour"], ["M20 5v10H4", "CornerDownLeft"], ["M2 11v2m4-5v8", "Sparkle"], ["M8.3 8.2a5.4", "Wifi"], ["M6 9h.1M10 9h.1", "Keyboard"], ["<circle cx=\"10.5\" cy=\"10.5\" r=\"6.7\"", "MagnifyingGlass"], ["<circle cx=\"12\" cy=\"12\" r=\"9\"></circle><ellipse", "Globe"], ["M4 16 16.5 3.5", "Pencil"], ["<rect x=\"4\" y=\"4\" width=\"16\" height=\"16\" rx=\"3\"", "Square"], ["M7 5h14M7 12h14M7 19h14", "List"], ["M6 3.8v16", "Play"], ["<rect x=\"2.5\" y=\"5\" width=\"13\" height=\"14\"", "VideoCamera"], ["M3 9h4l5-5v16l-5-5H3z M16 9l6 6", "SpeakerSlash"], ["M20 10V8a3 3 0 0 0-3-3H4", "ArrowsClockwise"], ["m17 3 4 4-4 4m4-4h-3.2", "ArrowsUpDown"]];
  for (const s of [...app.querySelectorAll('svg')]) {
    if (s.classList.contains('bs-mark') || s.classList.contains('rays') || s.hasAttribute('data-nubo')) continue;
    let name = null, size = 18;
    if (s.dataset.icon) { name = 'sem:' + s.dataset.icon; size = parseFloat(s.style.fontSize) || 18; }
    else {
      const d = [...s.querySelectorAll('path')].map((p) => p.getAttribute('d') || '').join(' ');
      const sig = s.innerHTML.replace(/\s+/g, ' ');
      const hit = HAND.find(([k]) => sig.includes(k));
      const circles = s.querySelectorAll('circle').length;
      if (hit) name = hit[1]; else if (!d && circles >= 6) name = 'GripVertical'; else if (!d && circles === 3) name = 'Ellipsis';
      size = parseFloat(s.getAttribute('width')) || 18;
      if (!name) { report.push('unmapped icon: ' + s.outerHTML.slice(0, 220)); continue; }
    }
    const host = s.closest('button,label');
    const duo = !!host && (host.classList.contains('current') || host.getAttribute('aria-pressed') === 'true' || (host.tagName === 'LABEL' && !!host.querySelector('input:checked')));
    s.setAttribute('data-nubo', name);
    s.setAttribute('data-size', String(size));
    if (duo) s.setAttribute('data-duo', '1');
    const keep = [...s.classList].filter((c) => !/^nubo-|^tri-icon$/.test(c)).join(' ');
    if (keep) s.setAttribute('data-keep', keep);
  }
  const clone = app.cloneNode(true);
  const pairs = [[app, clone]];
  while (pairs.length) {
    const [o, c] = pairs.pop();
    const oc = [...o.children], cc = [...c.children];
    for (let i = 0; i < oc.length; i++) {
      if (oc[i].hidden || getComputedStyle(oc[i]).display === 'none') cc[i].remove(); else pairs.push([oc[i], cc[i]]);
    }
  }
  const scripts = [...document.querySelectorAll('script[id^="data-"]')].map((s) => ({ name: s.id.slice(5).toLowerCase(), len: s.textContent.length }));
  const blobs = {};
  const nameFor = async (u) => {
    if (blobs[u]) return blobs[u].name;
    const text = await (await fetch(u)).text();
    const hit = scripts.find((s) => Math.abs(s.len - text.length) < 400);
    blobs[u] = { name: hit ? hit.name : 'plate-' + Object.keys(blobs).length, text };
    return blobs[u].name;
  };
  for (const img of clone.querySelectorAll('img')) {
    const u = img.getAttribute('src') || '';
    if (u.startsWith('blob:')) img.setAttribute('src', 'asset:' + (await nameFor(u)));
  }
  const strip = (app.querySelector('.toolbar').getAttribute('style') || '').match(/--strip:\s*url\("?(blob:[^")]+)/);
  const stripName = strip ? await nameFor(strip[1]) : null;
  clone.querySelector('.toolbar').removeAttribute('style');
  clone.removeAttribute('style');
  const q = (sel) => clone.querySelector(sel);
  const open = (el) => el.outerHTML.slice(0, el.outerHTML.indexOf('>') + 1);
  const vars = (id) => document.getElementById(id).getAttribute('style');
  return {
    parts: { toolbar: q('.toolbar').outerHTML, library: q('.library').outerHTML, 'live-output': q('.broadcast').outerHTML, ready: q('.dock .ready').outerHTML, matches: q('.dock .matched').outerHTML, schedule: q('.dock .service').outerHTML, listening: q('.dock .sound').outerHTML },
    shell: { app: open(clone), work: open(q('.work')), dock: open(q('.dock')), projected: vars('projected'), readySlide: vars('readySlide') },
    blobs: Object.values(blobs), stripName, report,
    css: [...document.querySelectorAll('style:not(#s6-nubo)')].map((s) => s.textContent).join('\n'),
  };
};

const finish = (html) => html
  .replace(/<svg\b([^>]*\bdata-nubo="[^"]*"[^>]*)>[\s\S]*?<\/svg>/g, (_, attrs) => {
    const a = (k) => (attrs.match(new RegExp(k + '="([^"]*)"')) || [])[1];
    return nubo(a('data-nubo'), Number(a('data-size')) || 18, a('data-duo') === '1', a('data-keep'));
  })
  .replace(/\s(?:draggable|focusable|tabindex)="[^"]*"/g, '')
  /* A picture set inline from a page-made blob: build.mjs gives it its uploaded url instead. */
  .replace(/\sstyle="background-image: url\(&quot;blob:[^"]*"/g, '');

const chrome = await launchChrome();
try {
  const page = await chrome.newPage({ width: 1600, height: 920, dpr: 1 });
  await page.goto('file://' + path.join(root, 'design/studio-v6/Trilorah-Studio-v6.html'), { idleMs: 900 });
  await sleep(800);
  const verses = await page.evaluate(capture, { view: 'verses' });
  const schedule = await page.evaluate(capture, { view: 'schedule' });
  for (const line of new Set([...verses.report, ...schedule.report])) console.log('!', line);

  const write = (name, html) => { fs.writeFileSync(path.join(here, 'parts', name + '.html'), finish(html) + '\n'); console.log('part', name, finish(html).length); };
  for (const [name, html] of Object.entries(verses.parts)) write(name === 'library' ? 'library-verses' : name, html);
  write('library-schedule', schedule.parts.library);
  fs.writeFileSync(path.join(here, 'parts/_shell.json'), JSON.stringify({ ...verses.shell, strip: verses.stripName }, null, 2) + '\n');

  let css = verses.css;
  css = css.replace(/@font-face\s*\{[^}]*\}/g, '');
  css = css.replace(/--grain:\s*url\((["']?)data:[^)]*\)\s*;?/g, '');
  css = css.replace(/html\s*,\s*body\s*\{[^}]*\}/, '');
  css = css.replace(/(^|\})\s*body\s*\{[^}]*\}/, '$1\n.s6{background:var(--base);font:450 14px/1.4 var(--font);color:var(--ink);letter-spacing:-.012em;-webkit-font-smoothing:antialiased}');
  css = css.replace(/:root/g, '.s6');
  css = css.replace(/\[data-controls=classic\] \.glyph>svg:not\(\.px\)\{display:none!important\}/g, '');
  fs.writeFileSync(path.join(here, 'studio.css'), '/* Seeded from the v6 handoff stylesheet by seed.mjs, re-rooted on .s6. Edited by hand from here on. */\n' + css.trim() + '\n\n/* Nubo icons stand where the pixel tiles were (owner, 24 Dec 2026). */\n.clock>svg{margin-right:7px;flex:none}\n');
  console.log('studio.css', css.length, '| url() left:', [...css.matchAll(/url\(([^)]{0,40})/g)].map((m) => m[1]).join(' , ') || 'none', '| html/body selectors left:', (css.match(/(^|[},])\s*(html|body)\b[^{]*\{/g) || []).length);

  const plates = new Map([...verses.blobs, ...schedule.blobs].map((b) => [b.name, b.text]));
  for (const [name, text] of plates) {
    fs.writeFileSync(path.join(scratch, name + '.svg'), text);
    fs.writeFileSync(path.join(scratch, name + '.html'), `<!doctype html><body style="margin:0;overflow:hidden;background:#121918"><img src="${name}.svg" style="display:block;width:100vw;height:100vh;object-fit:cover"></body>`);
    const big = name === 'flow-dark';
    const p = await chrome.newPage({ width: big ? 1920 : 1280, height: big ? 1080 : 720, dpr: 1 });
    await p.goto('file://' + path.join(scratch, name + '.html'), { idleMs: 500 });
    await sleep(500);
    const out = path.join(here, 'assets', name + '.webp');
    await p.screenshot({ out });
    console.log('plate', name, (text.match(/viewBox="([^"]+)"/) || [])[1], fs.statSync(out).size);
  }
  fs.copyFileSync(path.join(root, 'src/design/screens/field-paper.png'), path.join(here, 'assets/paper-grain.png'));
} finally {
  await chrome.close();
  fs.rmSync(scratch, { recursive: true, force: true });
}
