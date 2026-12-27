#!/usr/bin/env node
/*
 * Builds the Studio screen canvas from parts/.
 *
 *   node design/studio-canvas/build.mjs               → project/*.dc.html + project/studio.css
 *   node design/studio-canvas/build.mjs --preview DIR → plain pages in DIR for a local look
 *
 * Each region of the Live screen is one part. A part is published twice: on
 * its own board, where the owner redesigns it, and inside the assembled
 * "Live screen" board, so the two can never drift. Decisions the owner makes
 * are logged in docs/engineering/STUDIO-V6-DECISIONS.md; the app screen is
 * built from that log and these parts.
 *
 * assets.json maps an asset name to the canvas url its upload returned.
 */
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const part = (name) => fs.readFileSync(path.join(here, 'parts', name + '.html'), 'utf8').trim();
const shell = JSON.parse(fs.readFileSync(path.join(here, 'parts/_shell.json'), 'utf8'));
const assets = JSON.parse(fs.readFileSync(path.join(here, 'assets.json'), 'utf8'));
const previewAt = process.argv.indexOf('--preview');
const previewDir = previewAt > -1 ? path.resolve(process.argv[previewAt + 1]) : null;
const local = { 'paper-grain': 'paper-grain.png', 'approved-screen': 'approved-screen.webp', 'waterfall': 'waterfall.jpg' };
const asset = (name) => {
  if (previewDir) return 'file://' + path.join(here, 'assets', local[name] || name + '.webp');
  if (!assets[name]) throw new Error(`assets.json has no url for "${name}"`);
  return assets[name];
};

const one = 'grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr)';
const app = (inner, rows = 'minmax(0, 1fr)') => `<main id="app" style="width: 100%; height: 100%; grid-template-rows: ${rows}">\n${inner}\n</main>`;
const work = (inner) => `<section class="work" style="${one}">\n${inner}\n</section>`;
const dock = (inner) => work(`<section class="dock" style="grid-template-columns: minmax(0, 1fr)">\n${inner}\n</section>`);

/* The toolbar sits over the library only (owner, 24 Dec 2026): inside .work, in the left column. */
const screenOf = (toolbar, live) => `${shell.app.replace('>', ' style="width: 100%; height: 100%">')}
${shell.work.replace('class="work"', 'class="work whole"')}
${toolbar}
${part('library-verses')}
${live}
${shell.dock}
${part('ready')}
${part('schedule')}
${part('listening')}
</section>
</section>
</main>`;
const screen = screenOf(part('toolbar'), part('live-output'));

/* Option boards: parts/options/*.html, each opening with
   <!-- board: File | Title | WxH | root classes -->. Drawings the owner picks from. */
const optionsDir = path.join(here, 'parts/options');
const OPTIONS = fs.existsSync(optionsDir) ? fs.readdirSync(optionsDir).filter((f) => f.endsWith('.html')).sort().map((f) => {
  const src = fs.readFileSync(path.join(optionsDir, f), 'utf8');
  const m = src.match(/^<!-- board: ([^|]+)\|([^|]+)\|\s*(\d+)x(\d+)\s*\|?\s*([^>]*?)\s*-->/);
  if (!m) throw new Error(`${f}: first line must be <!-- board: File | Title | WxH | classes -->`);
  const classes = (m[5] || '').split(/\s+/).filter(Boolean);
  const raw = classes.includes('raw'); // a whole-screen drawing: used as it is, not wrapped as a work panel
  const cls = classes.filter((c) => c !== 'raw').join(' ') || undefined;
  const inner = src.slice(m[0].length).trim();
  return { file: m[1].trim(), title: m[2].trim(), w: +m[3], h: +m[4], cls, body: raw ? inner : app(work(inner)) };
}) : [];
const optionSheets = fs.existsSync(optionsDir) ? fs.readdirSync(optionsDir).filter((f) => f.endsWith('.css')).sort().map((f) => fs.readFileSync(path.join(optionsDir, f), 'utf8')) : [];

/* Two states of the Verses library once the engine fills the search bar from
   inside (owner, 24 Dec 2026): a bare book heard, and a full reference heard,
   searched and staged. Derived from the one verses part, so they cannot drift. */
const FIT = fs.readFileSync(path.join(here, 'parts/_fit.svg'), 'utf8').trim();
const MIC = fs.readFileSync(path.join(here, 'parts/_mic.svg'), 'utf8').trim();
const heard = (ref, stage) => {
  let v = part('library-verses')
    .replace('class="ad-search live-find"', 'class="ad-search live-find heard"')
    .replace(/<svg[^>]*data-icon="search"[^>]*>[\s\S]*?<\/svg>/, MIC)
    .replace('value="Psalm 23"', `value="${ref}"`);
  if (stage) v = v.replace(new RegExp(`(class="ad-row" data-status=")("[^>]*><button class="ad-pick" data-verse="${stage}")`), '$1Ready$2');
  return v;
};

/* Live screen 2 (owner, 26 Dec 2026, on a call): a second screen to redo the live
   side on. The picture is the image alone over the whole right side, with no verse
   text and no outline; the lamp and "Live output" sit at its top; the output screen,
   the ratio and an audio input picker sit at its bottom, where the theme button was;
   the phone and the question mark join the left panel. Derived from the same parts
   as the Live screen, so the two cannot drift. Its look is the .live2 block in
   decisions.css. */
const PHOTO = '<img alt="" src="asset:waterfall">';
const live2 = (() => {
  const live = part('live-output');
  const cut = (re, what) => { const m = live.match(re); if (!m) throw new Error('live-output.html: no ' + what); return m; };
  const floaters = cut(/<div class="floaters">([\s\S]*?)<\/div>\s*(?=<div class="monitor">)/, 'floaters');
  const glass = cut(/<div class="glass">[\s\S]*?<div class="crop"[^>]*>(?:<i><\/i>)+<\/div>\s*<\/div>/, 'glass');
  const label = cut(/<h2>[\s\S]*?<\/h2><i class="sep"><\/i>/, 'label');
  const theme = cut(/<button class="small" id="edit"[\s\S]*?<\/button>/, 'theme button');
  const chevron = cut(/<svg[^>]*data-icon="chevron-down"[^>]*>[\s\S]*?<\/svg>/, 'chevron');
  const audio = `<button class="plain" id="audio" title="Audio input"><span class="glyph">${MIC.replace('data-icon="heard"', 'data-icon="microphone"')}</span>Main mic <span>Scarlett 2i2</span>${chevron[0]}</button>`;
  return {
    toolbar: part('toolbar').replace('</nav>', `</nav><i class="sep"></i><div class="utilities">${floaters[1]}</div>`),
    live: live
      .replace(floaters[0], '')
      .replace(label[0], '')
      .replace(theme[0], audio)
      .replace(/(<button class="plain" id="ratio">[\s\S]*?<\/button>)/, '$1<button id="fit" title="Double-click to go live" aria-label="Fit picture" aria-pressed="false">' + FIT + '</button>')
      .replace(glass[0], `<div class="stage-art" style="${shell.projected}"><span class="print"><img alt="" src="asset:flow-dark"></span></div>\n        <div class="halo" aria-hidden="true">${PHOTO}</div>\n        <div class="glass"><div id="projected" class="screen"><span class="print">${PHOTO}</span></div><span class="actual">actual size on display</span></div>\n        <div class="out-top">${label[0].replace('<i class="sep"></i>', '')}</div>`),
  };
})();

const BOARDS = [
  { file: 'Main', title: 'Live screen', w: 1600, h: 920, body: screen },
  { file: 'Main2', title: 'Live screen 2 · the live side redone (26 Dec)', w: 1600, h: 920, cls: 'live2', body: screenOf(live2.toolbar, live2.live) },
  { file: 'Toolbar', title: 'Toolbar (over the library)', w: 608, h: 58, body: app(part('toolbar'), '58px') },
  { file: 'LibraryVerses', title: 'Library, Verses', w: 608, h: 717, body: app(work(part('library-verses'))) },
  { file: 'LibraryVersesHeardBook', title: 'Library, Verses · heard a book (clears itself)', w: 608, h: 717, body: app(work(heard('Psalm'))) },
  { file: 'LibraryVersesHeardVerse', title: 'Library, Verses · heard a verse (searched from inside)', w: 608, h: 717, body: app(work(heard('Psalm 23:4', 'Psalm 23:4'))) },
  { file: 'LibrarySchedule', title: 'Library, Schedule', w: 608, h: 717, body: app(work(part('library-schedule'))) },
  { file: 'LiveOutput', title: 'Live output', w: 992, h: 775, body: app(work(part('live-output'))) },
  { file: 'Ready', title: 'Ready', w: 544, h: 145, body: app(dock(part('ready'))) },
  { file: 'Schedule', title: 'Schedule', w: 240, h: 145, body: app(dock(part('schedule'))) },
  { file: 'Listening', title: 'Listening (with the matches)', w: 816, h: 145, body: app(dock(part('listening'))) },
  ...OPTIONS,
];

/* The seeded v6 sheet, then everything the owner has changed since. */
const optionsCss = path.join(here, 'options.css');
const css = ['studio.css', 'decisions.css'].map((f) => fs.readFileSync(path.join(here, f), 'utf8')).join('\n') + (fs.existsSync(optionsCss) ? '\n' + fs.readFileSync(optionsCss, 'utf8') : '') + optionSheets.map((s) => '\n' + s).join('');
const fonts = '<link href="https://fonts.googleapis.com/css2?family=Geist:wght@100..900&amp;family=Geist+Mono:wght@100..900&amp;display=swap" rel="stylesheet">';
const rules = (body) => [
  'body{margin:0}',
  `.s6{--grain:url(${asset('paper-grain')})}`,
  body.includes('class="toolbar"') && `.s6 .toolbar{--strip:url(${asset(shell.strip)})}`,
  body.includes('id="edit"') && `#edit .chip{background-image:url(${asset('flow-dark')})}`,
  body.includes('id="projected"') && `#projected{${shell.projected}}`,
  body.includes('id="readySlide"') && `#readySlide{${shell.readySlide}}`,
].filter(Boolean).join('\n');
const fill = (body) => body.replace(/asset:([a-z0-9-]+)/g, (_, name) => asset(name));
const root = (b) => `<div class="s6${b.cls ? ' ' + b.cls : ''}" data-tone="Dark" data-controls="classic" style="width: ${b.w}px; height: ${b.h}px; overflow: hidden">\n${fill(b.body)}\n</div>`;

const artboard = (b) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${b.title}</title>
<script src="./support.js"></script>
<link rel="stylesheet" href="./studio.css">
</head>
<body>
<x-dc>
<helmet>
${fonts}
<style>
${rules(b.body)}
</style>
</helmet>
${root(b)}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":${b.w},"height":${b.h}}}'>
class Component extends DCLogic {
renderVals() {
return {};
}
}
</script>
</body>
</html>
`;

const reference = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Approved screen</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<style>
body{margin:0}
</style>
</helmet>
<div style="width: 1600px; height: 920px; background: #0c1211">
<img src="${asset('approved-screen')}" alt="The Live screen the owner approved for layout on 24 December 2026" style="display: block; width: 1600px; height: 920px">
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":1600,"height":920}}'>
class Component extends DCLogic {
renderVals() {
return {};
}
}
</script>
</body>
</html>
`;

if (previewDir) {
  fs.mkdirSync(previewDir, { recursive: true });
  fs.writeFileSync(path.join(previewDir, 'studio.css'), css);
  for (const b of BOARDS) {
    fs.writeFileSync(path.join(previewDir, b.file + '.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${b.title}</title>${fonts}<link rel="stylesheet" href="studio.css"><style>${rules(b.body)}</style></head><body>${root(b)}</body></html>`);
  }
  console.log('preview →', previewDir);
} else {
  const out = path.join(here, 'project');
  fs.mkdirSync(out, { recursive: true });
  for (const b of BOARDS) fs.writeFileSync(path.join(out, b.file + '.dc.html'), artboard(b));
  fs.writeFileSync(path.join(out, 'Reference.dc.html'), reference);
  fs.writeFileSync(path.join(out, 'studio.css'), css);
  for (const b of BOARDS) console.log(b.file.padEnd(16), `${b.w}×${b.h}`, fs.statSync(path.join(out, b.file + '.dc.html')).size);
}
