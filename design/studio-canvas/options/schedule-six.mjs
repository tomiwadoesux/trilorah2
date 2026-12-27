#!/usr/bin/env node
/**
 * Six directions for the Schedule view, drawn for the owner to pick from
 * (asked 24 Dec 2026: "redesign and give me 6 options to choose from, go check
 * well on designs for this"). Each is grounded in a layout real tools use:
 *
 *   1 Deck      · ProPresenter: the order on the left, the chosen item's slides on the right
 *   2 Gallery   · Keynote / Apple TV: two cards across, the picture first
 *   3 Rundown   · broadcast rundown tools: a thread through the service, the live cue lit
 *   4 Ledger    · Notion / Linear: a quiet text list, pictures only inside the open item
 *   5 Up next   · Apple Music / Spotify queue: Now big, Next small, Shown folded away
 *   6 Bulletin  · the printed order of service: program typography with dot leaders
 *
 * Writes parts/options/schedule-N.html (one board each) and options.css.
 * They are drawings, not decisions: nothing here goes into decisions.css
 * until the owner picks.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as Nubo from '@nubo-icons/react';

const here = path.dirname(new URL(import.meta.url).pathname);
const root = path.join(here, '..');
const ic = (name, size = 15, cls = '') => renderToStaticMarkup(createElement(Nubo[name], { size, className: cls || undefined }));
const header = fs.readFileSync(path.join(root, 'parts/library-schedule.html'), 'utf8').match(/<header class="panel-head">[\s\S]*?<\/header>/)[0];

const KIND = { song: 'MusicNote', verse: 'BookOpen', slides: 'Monitor', media: 'Image' };
const ITEMS = [
  { name: 'Welcome', kind: 'slides', detail: 'Sunday Bulletin · 12 slides', state: 'done', plate: 'shift-dark', size: 150, text: 'Welcome' },
  { name: 'Scripture reading', kind: 'verse', detail: 'Psalm 23:1–6 · KJV', state: 'live', plate: 'flow-dark', size: 95, text: 'The LORD is my shepherd;\nI shall not want.' },
  { name: 'Morning Praise', kind: 'song', detail: 'Song · 6 slides', state: 'ready', plate: 'echo-dark', size: 85, text: 'Every voice and every heartbeat,\nall our praise belongs to You.' },
  { name: 'The Good Shepherd', kind: 'verse', detail: 'John 10:11 · KJV', state: '', plate: 'flow-dark', size: 110, text: 'I am the good shepherd' },
  { name: 'Reflection', kind: 'media', detail: 'Forest Waterfall · 0:42', state: '', plate: 'echo-dark', size: 70, text: '' },
  { name: 'It Is Well With My Soul', kind: 'song', detail: 'Song · 6 slides', state: '', plate: 'shift-dark', size: 85, text: 'When peace like a river\nattendeth my way' },
];
const SLIDES = [
  ['Morning breaks and\nwe lift our eyes', 'Verse 1'],
  ['Every voice and every heartbeat,\nall our praise belongs to You.', 'Chorus', true],
  ['You were faithful\nthrough the night', 'Verse 2'],
  ['Every voice and every heartbeat,\nall our praise belongs to You.', 'Chorus'],
  ['Holy, holy,\nall the earth will sing', 'Bridge'],
  ['Every voice and every heartbeat,\nall our praise belongs to You.', 'Chorus'],
];

const pic = (it, w, size = it.size) => `<span class="screen${it.text ? '' : ' noText'}" style="width: ${w}px; --size: ${size}; --veil: 0.5;"><span class="print"><img alt="" src="asset:${it.plate}"></span>${it.text ? `<span class="caption"><span>${it.text}</span></span>` : ''}</span>`;
const kind = (it) => ic(KIND[it.kind], 15, 'kind');
const mark = (it) => it.state === 'live' ? `<span class="live-mark">${ic('Wifi')}</span>` : it.state === 'ready' ? `<span class="ready-mark"><i></i>Ready</span>` : '';
const cls = (it, extra = '') => [extra, it.state].filter(Boolean).join(' ');
const tile = (w, [text, label, now], size = 70) => `<figure${now ? ' class="now"' : ''}>${pic({ text, plate: 'echo-dark' }, w, size)}<figcaption>${label}</figcaption></figure>`;
const heading = `<div class="plan-heading"><h3>Sunday service</h3><button>${ic('Download')}Import</button><button>${ic('Plus')}Add item</button></div>`;
const wrap = (n, title, body) => `<!-- board: ScheduleOpt${n} | ${title} | 608x717 | opt opt-${n} -->
<section class="library">
  ${header}
  <div class="viewbox">
    <section class="view" data-view="Schedule">
      <div class="cue-manager">
        ${heading}
        ${body}
      </div>
    </section>
  </div>
</section>
`;

const chosen = ITEMS[2];
const opts = [
  // 1 · Deck
  wrap(1, 'Schedule 1 · Deck (ProPresenter)', `<div class="deck">
  <div class="deck-order">${ITEMS.map((it) => `<button class="${cls(it, 'deck-item')}${it === chosen ? ' selected' : ''}">${kind(it)}<span>${it.name}</span>${mark(it)}</button>`).join('')}</div>
  <div class="deck-slides"><small>${chosen.name} · ${chosen.detail}</small><div class="deck-grid">${SLIDES.map((s) => tile(156, s, 80)).join('')}</div></div>
</div>`),
  // 2 · Gallery
  wrap(2, 'Schedule 2 · Gallery (Keynote, Apple TV)', `<div class="gallery">${ITEMS.map((it) => `<div class="${cls(it, 'card')}">${pic(it, 270)}<div class="card-cap">${kind(it)}<div><b>${it.name}</b><small>${it.detail}</small></div>${mark(it)}</div></div>`).join('')}</div>`),
  // 3 · Rundown
  wrap(3, 'Schedule 3 · Rundown (broadcast)', `<div class="run">${ITEMS.map((it) => `<div class="${cls(it, 'run-row')}"><i class="run-dot"></i>${pic(it, 80)}<div><b>${kind(it)}${it.name}</b><small>${it.detail}</small></div>${mark(it)}</div>`).join('')}</div>`),
  // 4 · Ledger
  wrap(4, 'Schedule 4 · Ledger (Notion, Linear)', `<div class="ledger">${ITEMS.map((it) => `<div class="${cls(it, 'led-row')}">${kind(it)}<b>${it.name}</b><small>${it.detail}</small>${mark(it) || '<span></span>'}<span class="fold">${ic(it === chosen ? 'ChevronDown' : 'ChevronRight')}</span></div>${it === chosen ? `<div class="led-strip">${SLIDES.map((s) => tile(96, s)).join('')}</div>` : ''}`).join('')}</div>`),
  // 5 · Up next
  wrap(5, 'Schedule 5 · Up next (Apple Music, Spotify)', `<div class="queue">
  <div class="q-label">Now</div>
  <div class="q-now">${pic(ITEMS[1], 200)}<div><b>${kind(ITEMS[1])}${ITEMS[1].name}</b><small>${ITEMS[1].detail}</small></div>${mark(ITEMS[1])}</div>
  <div class="q-label">Next</div>
  ${ITEMS.slice(2).map((it) => `<div class="${cls(it, 'q-row')}">${pic(it, 64)}<div><b>${kind(it)}${it.name}</b><small>${it.detail}</small></div>${mark(it)}</div>`).join('')}
  <div class="q-label">Already shown</div>
  <div class="q-done">${pic(ITEMS[0], 64)}<div><b>${kind(ITEMS[0])}${ITEMS[0].name}</b><small>${ITEMS[0].detail}</small></div><span class="fold">${ic('ChevronRight')}</span></div>
</div>`),
  // 6 · Bulletin
  wrap(6, 'Schedule 6 · Bulletin (the printed order)', `<div class="bulletin">${ITEMS.map((it) => `<div class="${cls(it, 'b-row')}">${kind(it)}<div class="b-text"><b>${it.name}</b><i></i><small>${it.detail}</small></div>${mark(it) || '<span></span>'}${pic(it, 64)}</div>`).join('')}</div>`),
];
opts.forEach((html, i) => fs.writeFileSync(path.join(root, 'parts/options', `schedule-${i + 1}.html`), html));

fs.writeFileSync(path.join(root, 'options.css'), `/* ---------------------------------------------------------------------------
 * Drawings the owner is choosing between. Not decisions: nothing here is part
 * of the screen until it is picked and moved into decisions.css.
 * Written by options/schedule-six.mjs; edit that, not this.
 * ------------------------------------------------------------------------- */
.opt .view[data-view=Schedule]{grid-template-columns:minmax(0,1fr)}
.opt .cue-manager{padding:10px 14px 12px;gap:10px}
.opt .plan-heading{gap:8px}
.opt .plan-heading h3{font-size:16px;font-weight:535;margin-right:auto}
.opt .screen{box-shadow:0 0 0 1px var(--rim);flex:none}
.opt .caption{width:86%;white-space:pre-line}
.opt .kind{width:15px!important;height:15px!important;flex:none;color:var(--muted)}
.opt b{display:flex;align-items:center;gap:8px;min-width:0}
.opt b,.opt small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.opt small{display:block;color:var(--muted);font:430 12.5px var(--font);margin-top:3px}
.opt .live-mark{display:inline-flex;color:var(--live)}
.opt .live-mark svg{width:15px!important;height:15px!important}
.opt .ready-mark{display:inline-flex;align-items:center;gap:6px;color:var(--ready);font:460 12.5px var(--font);white-space:nowrap}
.opt .ready-mark i{width:7px;height:7px;border-radius:50%;background:currentColor;display:inline-block}
.opt .live small{color:var(--live)}
.opt .done{opacity:.5}
.opt .done .screen{filter:saturate(.15)}
.opt .fold{display:inline-flex;color:var(--quiet)}
.opt .fold svg{width:15px!important;height:15px!important}
.opt figure{margin:0;display:flex;flex-direction:column;gap:5px;min-width:0}
.opt figcaption{font:450 11.5px var(--font);color:var(--quiet);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.opt figure.now .screen{box-shadow:0 0 0 1.5px var(--ready)}
.opt figure.now figcaption{color:var(--ready)}

/* 1 · Deck */
.opt-1 .deck{display:grid;grid-template-columns:240px minmax(0,1fr);gap:0 16px;flex:1;min-height:0}
.opt-1 .deck-order{display:flex;flex-direction:column;border-right:1px solid var(--line);padding-right:12px}
.opt-1 .deck-item{display:grid;grid-template-columns:15px minmax(0,1fr) auto;gap:10px;align-items:center;height:46px;padding:0 8px;text-align:left;background:none;box-shadow:none;color:var(--ink);font:500 14px var(--font);border-radius:0;justify-content:start}
.opt-1 .deck-item span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left}
.opt-1 .deck-item.selected{background:var(--band)}
.opt-1 .deck-slides{display:flex;flex-direction:column;gap:10px;min-width:0}
.opt-1 .deck-slides>small{margin:0;font-size:12.5px}
.opt-1 .deck-grid{display:grid;grid-template-columns:repeat(2,156px);gap:12px}

/* 2 · Gallery */
.opt-2 .gallery{display:grid;grid-template-columns:270px 270px;justify-content:center;column-gap:28px;row-gap:10px;flex:1;min-height:0;align-content:start}
.opt-2 .card{display:flex;flex-direction:column;gap:7px;min-width:0}
.opt-2 .card-cap{display:grid;grid-template-columns:15px minmax(0,1fr) auto;gap:8px;align-items:center}
.opt-2 .card b{font-size:14px}
.opt-2 .card small{font-size:12px;margin-top:2px}

/* 3 · Rundown */
.opt-3 .run{position:relative;display:flex;flex-direction:column;flex:1;min-height:0}
.opt-3 .run:before{content:'';position:absolute;left:13px;top:14px;bottom:14px;width:1px;background:var(--rule)}
.opt-3 .run-row{display:grid;grid-template-columns:28px 80px minmax(0,1fr) auto;gap:12px;align-items:center;height:74px}
.opt-3 .run-dot{width:9px;height:9px;border-radius:50%;background:var(--rule);margin-left:9px;box-shadow:0 0 0 4px var(--base);display:block}
.opt-3 .live .run-dot{background:var(--live);width:11px;height:11px;margin-left:8px}
.opt-3 .ready .run-dot{background:var(--ready)}
.opt-3 .done .run-dot{background:none;box-shadow:inset 0 0 0 1px var(--rule),0 0 0 4px var(--base)}
.opt-3 .run-row b{font:500 14.5px var(--font)}
.opt-3 .done{opacity:1}
.opt-3 .done>*:not(.run-dot){opacity:.5}

/* 4 · Ledger */
.opt-4 .ledger{display:flex;flex-direction:column;flex:1;min-height:0;border-top:1px solid var(--line)}
.opt-4 .led-row{display:grid;grid-template-columns:15px minmax(0,1fr) auto auto 18px;gap:12px;align-items:center;height:46px;padding:0 6px;border-bottom:1px solid var(--line)}
.opt-4 .led-row b{font:500 15px var(--font)}
.opt-4 .led-row small{margin:0;font-size:13px}
.opt-4 .live b{font-weight:600}
.opt-4 .led-strip{display:flex;flex-wrap:wrap;gap:10px 8px;padding:10px 6px 12px 33px;border-bottom:1px solid var(--line)}
.opt-4 .led-strip figure{width:96px}

/* 5 · Up next */
.opt-5 .queue{display:flex;flex-direction:column;gap:6px;flex:1;min-height:0}
.opt-5 .q-label{font:450 12.5px var(--font);color:var(--quiet);margin:6px 0 2px}
.opt-5 .q-now{display:grid;grid-template-columns:200px minmax(0,1fr) auto;gap:16px;align-items:center}
.opt-5 .q-now b{font:600 17px var(--font);letter-spacing:-.02em;gap:9px}
.opt-5 .q-now small{margin-top:5px;font-size:13px}
.opt-5 .q-row{display:grid;grid-template-columns:64px minmax(0,1fr) auto;gap:12px;align-items:center;height:54px;border-bottom:1px solid var(--line)}
.opt-5 .q-row b{font:500 14.5px var(--font)}
.opt-5 .q-done{display:grid;grid-template-columns:64px minmax(0,1fr) 18px;gap:12px;align-items:center;height:48px;opacity:.5}
.opt-5 .q-done .screen{filter:saturate(.15)}
.opt-5 .q-done b{font:500 14.5px var(--font)}

/* 6 · Bulletin */
.opt-6 .plan-heading h3{font:400 24px Georgia,'Times New Roman',serif;letter-spacing:-.02em}
.opt-6 .bulletin{display:flex;flex-direction:column;flex:1;min-height:0;border-top:1px solid var(--rule)}
.opt-6 .b-row{display:grid;grid-template-columns:15px minmax(0,1fr) auto 64px;gap:12px;align-items:center;height:68px;border-bottom:1px solid var(--line)}
.opt-6 .b-text{display:flex;align-items:baseline;min-width:0}
.opt-6 .b-text b{display:inline;font:500 15.5px var(--font);flex:none}
.opt-6 .b-text i{flex:1;border-bottom:1px dotted var(--rule);margin:0 10px;min-width:16px;translate:0 -4px}
.opt-6 .b-text small{margin:0;font-size:13px;flex:none}
`);
console.log('wrote 6 option parts + options.css');
