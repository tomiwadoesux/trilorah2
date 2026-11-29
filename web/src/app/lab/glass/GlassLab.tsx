'use client';

/*
 * Glass lab — a practice bench for the glass-block wall, after
 * docs/engineering/GLASS-BLOCK-STUDY.md. The stained-glass shader (same
 * study, second section) supplies the colour: a palette per block and the
 * lit window used as the scene behind the wall. The dev panel tunes every
 * knob and copies the look as JSON.
 */

import { useEffect, useRef, useState } from 'react';
import type GUI from 'lil-gui';
import { GlassBlock } from './GlassBlock';
import { CONTROLS, DEFAULT_LOOK, type GlassLook } from './glass-look';
import { SCENES, type SceneId } from './glass-scenes';
import { StainedGlass } from './StainedGlass';
import { DEFAULT_STAINED, PALETTES, STAINED_CONTROLS, randomStained, type StainedLook } from './stained-look';
import { GlassArt, type GlassArtHandle } from './GlassArt';
import { ART_PALETTES, randomSeedText, type ArtOptions } from './art-compose';
import { ART_LOOK_CONTROLS, ASPECTS, DEFAULT_ART_LOOK, type ArtLook } from './art-look';
import './glass-lab.css';

function useQuery() {
  const [query, setQuery] = useState<URLSearchParams | null>(null);
  useEffect(() => { setQuery(new URLSearchParams(window.location.search)); }, []);
  return query;
}

function BlockBench({ query, id, title, blurb, defaults, defaultScene, panelTitle }: {
  query: URLSearchParams;
  id?: string;
  title: string;
  blurb: string;
  defaults: GlassLook;
  defaultScene: SceneId;
  panelTitle: string;
}) {
  const [look, setLook] = useState<GlassLook>(defaults);
  const sceneParam = query.get('scene');
  const [scene, setScene] = useState<SceneId>(sceneParam && sceneParam in SCENES ? (sceneParam as SceneId) : defaultScene);
  const t = query.get('tilt')?.split(',').map(Number);
  const initialTilt = t && t.length === 2 && t.every(Number.isFinite) ? { x: t[0], y: t[1] } : undefined;
  const showPanel = query.get('panel') !== '0';
  const panelHost = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = panelHost.current;
    if (!host || !showPanel) return;
    let gui: GUI | null = null;
    let cancelled = false;
    import('lil-gui').then(({ default: GUIClass }) => {
      if (cancelled) return;
      const state: Record<string, unknown> = { ...defaults, scene };
      const g = new GUIClass({ title: panelTitle, container: host, width: 300 });
      gui = g;
      g.add(state, 'scene', Object.fromEntries(Object.entries(SCENES).map(([id, label]) => [label, id])))
        .name('Behind the glass')
        .onChange((id: SceneId) => setScene(id));
      const push = () => {
        const { scene: _s, ...rest } = state;
        void _s;
        setLook(rest as GlassLook);
      };
      for (const { title, fields } of Object.values(CONTROLS)) {
        const folder = g.addFolder(title);
        for (const f of fields) {
          const c = 'options' in f ? folder.add(state, f.key, f.options)
            : 'color' in f && f.color ? folder.addColor(state, f.key)
            : folder.add(state, f.key, f.min, f.max, f.step);
          c.onChange(push);
        }
      }
      g.add({ copy: () => { const { scene: _s, ...rest } = state; void _s; navigator.clipboard?.writeText(JSON.stringify(rest, null, 2)); } }, 'copy').name('Copy look as JSON');
      g.add({ reset: () => { Object.assign(state, defaults); g.controllersRecursive().forEach(c => c.updateDisplay()); push(); } }, 'reset').name('Reset');
    });
    return () => { cancelled = true; gui?.destroy(); };
    // The panel is built once and then owns the scene.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showPanel]);

  return (
    <section className="glass-bench" id={id}>
      <header className="glass-lab-head">
        <h2>{title}</h2>
        <p>{blurb}</p>
      </header>
      <div className="glass-stage">
        <GlassBlock look={look} scene={scene} initialTilt={initialTilt} className="glass-canvas" />
        <div ref={panelHost} className="glass-panel" />
      </div>
    </section>
  );
}

function StainedBench({ query }: { query: URLSearchParams }) {
  const seedParam = Number(query.get('seed'));
  const [look, setLook] = useState<StainedLook>(() => {
    let fromJson: Partial<StainedLook> = {};
    try { fromJson = JSON.parse(query.get('stained') || '{}'); } catch { /* ignore a bad param */ }
    return {
      ...DEFAULT_STAINED,
      ...(Number.isFinite(seedParam) && query.get('seed') ? { seed: seedParam } : {}),
      ...(query.get('still') === '1' ? { animate: false } : {}),
      ...fromJson,
    };
  });
  const showPanel = query.get('panel') !== '0';
  const panelHost = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = panelHost.current;
    if (!host || !showPanel) return;
    let gui: GUI | null = null;
    let cancelled = false;
    import('lil-gui').then(({ default: GUIClass }) => {
      if (cancelled) return;
      const state: Record<string, unknown> = { ...look };
      const g = new GUIClass({ title: 'Stained glass (dev only)', container: host, width: 300 });
      gui = g;
      const push = () => setLook({ ...(state as StainedLook) });
      g.add({ randomize: () => { Object.assign(state, randomStained(state as StainedLook)); g.controllersRecursive().forEach(c => c.updateDisplay()); push(); } }, 'randomize').name('🎲 New window');
      for (const { title, fields } of Object.values(STAINED_CONTROLS)) {
        const folder = g.addFolder(title);
        for (const f of fields) {
          let c;
          if ('options' in f) {
            const opts = f.key === 'palette'
              ? Object.fromEntries(Object.entries(PALETTES).map(([id, p]) => [p.name, id]))
              : [...f.options];
            c = folder.add(state, f.key, opts);
          } else if ('bool' in f) {
            c = folder.add(state, f.key);
          } else {
            c = folder.add(state, f.key, f.min, f.max, f.step);
          }
          c.onChange(push);
        }
      }
      g.add({ copy: () => navigator.clipboard?.writeText(JSON.stringify(state, null, 2)) }, 'copy').name('Copy look as JSON');
      g.add({ reset: () => { Object.assign(state, DEFAULT_STAINED); g.controllersRecursive().forEach(c => c.updateDisplay()); push(); } }, 'reset').name('Reset');
    });
    return () => { cancelled = true; gui?.destroy(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showPanel]);

  return (
    <section className="glass-bench" id="stained">
      <header className="glass-lab-head">
        <h2>Stained glass</h2>
        <p>The church window on its own. Voronoi pieces inside a border band and around a medallion, colours from a weighted era palette, five hand-made glass textures, and behind it light: a sky by time of day with cloud drifting across.</p>
      </header>
      <div className="glass-stage glass-stage-stained">
        <StainedGlass look={look} className="glass-canvas" />
        <div ref={panelHost} className="glass-panel" />
      </div>
    </section>
  );
}


function download(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type ArtState = {
  seed: string;
  aspect: string;
  palette: string;
  mirror: 'auto' | 'on' | 'off';
  bars: number;
  circles: number;
  boxes: number;
  lines: number;
  photoOn: boolean;
  photoSeed: string;
  photoAmt: number;
};

/*
 * The glass-art generator. Any text is a seed; shuffle rolls a new one.
 * The composition is maths (art-compose.ts), the material is the stained
 * glass shader. Copy the JSON to keep a piece, or download the PNG.
 */
function ArtBench({ query }: { query: URLSearchParams }) {
  const [art, setArt] = useState<ArtState>(() => ({
    seed: query.get('art') || 'trilorah',
    aspect: ASPECTS[query.get('aspect') || ''] ? (query.get('aspect') as string) : '3:2 landscape',
    palette: query.get('palette') || 'auto',
    mirror: 'auto',
    bars: -1, circles: -1, boxes: -1, lines: -1,
    photoOn: query.get('photo') !== '0',
    photoSeed: query.get('img') || query.get('art') || 'trilorah',
    photoAmt: 0.2,
  }));
  const [look, setLook] = useState<ArtLook>(() => ({ ...DEFAULT_ART_LOOK, ...(query.get('still') === '1' ? { animate: false } : {}) }));
  const showPanel = query.get('panel') !== '0';
  const panelHost = useRef<HTMLDivElement>(null);
  const handle = useRef<GlassArtHandle>({ toPng: async () => null, piece: null }).current;
  // Undo: the last four applied states, newest last.
  const historyRef = useRef<{ art: ArtState; look: ArtLook }[]>([]);

  const options: Partial<ArtOptions> = { mirror: art.mirror, bars: art.bars, circles: art.circles, boxes: art.boxes, lines: art.lines };
  const aspect = ASPECTS[art.aspect] ?? 16 / 9;

  useEffect(() => {
    const host = panelHost.current;
    if (!host || !showPanel) return;
    let gui: GUI | null = null;
    let cancelled = false;
    import('lil-gui').then(({ default: GUIClass }) => {
      if (cancelled) return;
      const state: Record<string, unknown> = { ...art, ...look };
      const g = new GUIClass({ title: 'Glass art (dev only)', container: host, width: 300 });
      gui = g;
      const artOf = (): ArtState => ({
        seed: String(state.seed), aspect: String(state.aspect), palette: String(state.palette),
        mirror: state.mirror as ArtState['mirror'], bars: Number(state.bars), circles: Number(state.circles), boxes: Number(state.boxes), lines: Number(state.lines),
        photoOn: Boolean(state.photoOn), photoSeed: String(state.photoSeed), photoAmt: Number(state.photoAmt),
      });
      const lookOf = (): ArtLook => ({
        lead: Number(state.lead), texture: Number(state.texture), edge: Number(state.edge), density: Number(state.density), grain: Number(state.grain), vignette: Number(state.vignette),
        hour: Number(state.hour), cloud: Number(state.cloud), sun: Number(state.sun), animate: Boolean(state.animate),
      });
      let applied = { art: artOf(), look: lookOf() };
      const remember = () => {
        historyRef.current.push(applied);
        if (historyRef.current.length > 4) historyRef.current.shift();
        applied = { art: artOf(), look: lookOf() };
      };
      const pushArt = () => { remember(); setArt(artOf()); };
      const pushLook = () => { remember(); setLook(lookOf()); };
      g.add({ shuffle: () => {
        state.seed = randomSeedText();
        if (state.photoOn) state.photoSeed = randomSeedText();
        g.controllersRecursive().forEach(c => c.updateDisplay());
        pushArt();
      } }, 'shuffle').name('🎲 Shuffle');
      g.add({ undo: () => {
        const prev = historyRef.current.pop();
        if (!prev) return;
        Object.assign(state, prev.art, prev.look);
        applied = prev;
        g.controllersRecursive().forEach(c => c.updateDisplay());
        setArt(prev.art);
        setLook(prev.look);
      } }, 'undo').name('⟲ Undo (last 4)');
      g.add(state, 'seed').name('Seed (type anything)').onFinishChange(pushArt);
      const comp = g.addFolder('Composition');
      comp.add(state, 'aspect', Object.keys(ASPECTS)).onChange(pushArt);
      comp.add(state, 'palette', { Auto: 'auto', ...Object.fromEntries(Object.entries(ART_PALETTES).map(([id, p]) => [p.name, id])) }).onChange(pushArt);
      comp.add(state, 'mirror', ['auto', 'on', 'off']).onChange(pushArt);
      comp.add(state, 'bars', -1, 10, 1).name('bars (-1 auto)').onChange(pushArt);
      comp.add(state, 'circles', -1, 6, 1).name('circles (-1 auto)').onChange(pushArt);
      comp.add(state, 'boxes', -1, 4, 1).name('boxes (-1 auto)').onChange(pushArt);
      comp.add(state, 'lines', -1, 8, 1).name('hairlines (-1 auto)').onChange(pushArt);
      const photo = g.addFolder('Image behind');
      photo.add(state, 'photoOn').name('show an image').onChange(pushArt);
      photo.add(state, 'photoAmt', 0, 0.5, 0.01).name('presence').onChange(pushArt);
      photo.add({ roll: () => { state.photoSeed = randomSeedText(); g.controllersRecursive().forEach(c => c.updateDisplay()); pushArt(); } }, 'roll').name('🖼 New image');
      const glass = g.addFolder('Glass and light');
      for (const f of ART_LOOK_CONTROLS) {
        const c = 'bool' in f ? glass.add(state, f.key) : glass.add(state, f.key, f.min, f.max, f.step);
        c.onChange(pushLook);
      }
      const payload = () => JSON.stringify({ seed: state.seed, aspect: state.aspect, palette: state.palette, photo: state.photoOn ? { seed: state.photoSeed, amount: state.photoAmt } : null, options: { mirror: state.mirror, bars: state.bars, circles: state.circles, boxes: state.boxes, lines: state.lines }, look: { lead: state.lead, texture: state.texture, edge: state.edge, density: state.density, grain: state.grain, vignette: state.vignette, hour: state.hour, cloud: state.cloud, sun: state.sun }, piece: handle.piece }, null, 2);
      g.add({ copy: () => navigator.clipboard?.writeText(payload()) }, 'copy').name('Copy JSON');
      g.add({ json: () => download(`glass-art-${state.seed}.json`, new Blob([payload()], { type: 'application/json' })) }, 'json').name('Download JSON');
      g.add({ png: async () => { const blob = await handle.toPng(); if (blob) download(`glass-art-${state.seed}.png`, blob); } }, 'png').name('Download PNG');
    });
    return () => { cancelled = true; gui?.destroy(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showPanel]);

  return (
    <section className="glass-bench" id="art">
      <header className="glass-lab-head">
        <h2>Glass art</h2>
        <p>A generator: type anything as a seed, or shuffle, and the maths lays out a poster of long bars, one triangle, circles, a box and hairlines, then renders it as panes of hand-made glass lit from behind. Overlaps mix like stacked glass. A random photo can wash in faintly behind the panes, in 3:2 or 2:3. Undo steps back through the last four. Copy the JSON to keep a piece, or download the PNG.</p>
      </header>
      <div
        className="glass-stage glass-stage-art"
        style={aspect >= 1
          ? { aspectRatio: String(aspect), width: 'min(100%, 1200px)', height: 'auto' }
          : { aspectRatio: String(aspect), width: 'auto', height: 'min(86vh, 900px)', maxWidth: '100%' }}
      >
        <GlassArt
          seed={art.seed}
          aspect={aspect}
          palette={art.palette}
          options={options}
          look={look}
          photoSeed={art.photoSeed}
          photoAmount={art.photoOn ? art.photoAmt : 0}
          handle={handle}
          className="glass-canvas"
        />
        <div ref={panelHost} className="glass-panel" />
      </div>
      <p className="glass-lab-note">Seed: {art.seed}</p>
    </section>
  );
}

export function GlassLab() {
  const query = useQuery();
  return (
    <main className="glass-lab">
      <header className="glass-lab-head">
        <h1>Glass lab</h1>
        <p>Three takes on glass, each in one WebGL2 shader: the block wall, the church window, and a poster generator in glass. Study: docs/engineering/GLASS-BLOCK-STUDY.md.</p>
      </header>
      {query && (
        <BlockBench
          query={query}
          title="Glass block"
          blurb="The wall after the Games Artist breakdown: a hollow box per block, the view bent by the relief, a room behind the wall, walls lit by a blurred copy of the scene. Move the pointer to look through it."
          defaults={DEFAULT_LOOK}
          defaultScene="verse"
          panelTitle="Glass block (dev only)"
        />
      )}
      {query && <StainedBench query={query} />}
      {query && <ArtBench query={query} />}
      <p className="glass-lab-note">Internal practice page. Study: docs/engineering/GLASS-BLOCK-STUDY.md.</p>
    </main>
  );
}
