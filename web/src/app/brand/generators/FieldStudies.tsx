'use client';

import { useEffect, useRef, useState } from 'react';
import { Field, Layouts, Motifs, ShapePair, Still, type Layer, type Motif, type Orientation, type Recipe } from './field/print';
import { printFile } from './printFile';
import { Randomize, SaveSVG, Section, Toggle } from './Controls';

const formats = [['portrait', 'Portrait'], ['landscape', 'Landscape'], ['both', 'Both']] as const;
type Format = Orientation | 'both';
const sheets: Record<Format, Orientation[]> = { portrait: ['portrait'], landscape: ['landscape'], both: ['portrait', 'landscape'] };
const families = [['path', 'B', 'Path'], ['axis', 'C', 'Axis']] as const;
const layers = [['all', 'Full print'], ['geometry', 'SVGs only'], ['pigment', 'Gradient'], ['dots', 'Gradient + dots']] as const;

function thumbnail({ box: [x, y, w, h], thumbnail }: Motif) {
  const pad = Math.max(w, h) * .075;
  return <svg aria-hidden="true" viewBox={[x - pad, y - pad, w + pad * 2, h + pad * 2].join(' ')} dangerouslySetInnerHTML={{ __html: thumbnail }} />;
}
const icons = Object.fromEntries(families.flatMap(([, family]) => Motifs.family(family).map(m => [m.id, thumbnail(m)])));

export default function FieldStudies() {
  const [recipe, setRecipe] = useState(Still.initial);
  const [format, setFormat] = useState<Format>('portrait');
  const [view, setView] = useState<Layer>('all');
  const [scope, setScope] = useState<'pattern' | 'pair' | 'linework' | 'all'>('pattern');
  const [render] = useState(() => Still.renderer(Still.canvas));
  const [shuffle] = useState(() => ShapePair.randomizer());
  const hasMarks = families.some(([key]) => recipe[key] !== 'none');
  const showPair = hasMarks && (view === 'all' || view === 'geometry');
  const empty = !hasMarks && view === 'geometry';
  const drawings = useRef<Record<Orientation, HTMLDivElement | null>>({ portrait: null, landscape: null });
  const sources = useRef<Record<Orientation, string>>({ portrait: '', landscape: '' });

  useEffect(() => {
    if (empty) return;
    const visible = Still.isolate(recipe, view);
    for (const orientation of sheets[format]) {
      const drawing = drawings.current[orientation];
      if (!drawing) continue;
      // One recipe drives both canvases. A single view only paints its own sheet.
      const svg = render({ ...visible, orientation });
      sources.current[orientation] = svg;
      drawing.innerHTML = svg;
    }
  }, [recipe, render, view, format, empty]);

  function save() {
    const file = printFile(recipe, view, sheets[format], sources.current);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file.blob);
    link.download = file.name;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }

  function update(change: Partial<Recipe>) {
    setRecipe({ ...recipe, ...change });
    if ('path' in change || 'axis' in change) {
      if (view !== 'geometry') setView('all');
    } else if ('dots' in change || 'pitch' in change) {
      if (view === 'geometry' || view === 'pigment') setView('dots');
    } else if (view === 'geometry' || (view === 'pigment' && 'dual' in change)) {
      setView('all');
    }
  }

  function randomize() {
    const next = shuffle(recipe, scope);
    if (scope === 'pattern') {
      update({ variant: next.variant });
      return;
    }
    setRecipe(next);
    if (scope === 'all' || view !== 'geometry') setView('all');
  }

  const palette = Field.palette(recipe.seed, recipe.brand);

  return <>
    <SaveSVG onSave={save} disabled={empty} both={format === 'both'} />
    <div className="gs-stage">
      <div className="gs-toolbar">
        <div className="gs-formats">
          <Toggle name="Print format" options={formats} value={format} onSelect={setFormat} />
        </div>
        <Toggle name="Visible layers" options={layers} value={view} onSelect={setView} />
      </div>
      <div className="gs-prints" data-format={format}>
        {sheets[format].map(orientation => (
          <div key={orientation + (empty ? '-empty' : '')} data-orientation={orientation}
            className={empty ? 'gs-print gs-empty' : 'gs-print'}
            ref={element => { drawings.current[orientation] = element; }}>
            {empty && <span role="status">Select a path or axis to preview its SVG.</span>}
          </div>
        ))}
      </div>
      <p className="gs-caption" aria-live="polite">
        {Layouts[recipe.layout].name}{recipe.variant > 0 ? ' ' + recipe.variant : ''}
        {showPair && <span>{ShapePair.label(recipe.variation)}</span>}
        <span>{recipe.brand ? 'Trilorah' : 'Seed ' + recipe.seed}</span>
      </p>
    </div>
    <aside aria-label="Field Studies controls">
      <Randomize onRoll={randomize}>
        <select aria-label="What to randomize" value={scope} onChange={e => setScope(e.target.value as typeof scope)}>
          <option value="pattern">Drawing pattern</option>
          <option value="linework">Path + axis</option>
          <option value="pair">Shape pair</option>
          <option value="all">Whole print</option>
        </select>
      </Randomize>
      <Section name="SVG library" number="01">
        {families.map(([key, family, name]) => (
          <div className="gs-family" key={key}>
            <div className="gs-label">{name}<span>{Motifs.byId[recipe[key]]?.name ?? 'Off'}</span></div>
            <div className="gs-motifs" role="group" aria-label={name}>
              {Motifs.family(family).map(({ id, name }) =>
                <button key={id} title={id + ' · ' + name} aria-label={name} aria-pressed={recipe[key] === id}
                  onClick={() => update({ [key]: recipe[key] === id ? 'none' : id })}>
                  {icons[id]}
                </button>
              )}
            </div>
          </div>
        ))}
        <p className="gs-hint">Select a motif again to hide it.</p>
      </Section>
      <Section name="Gradient" number="02">
        <div className="gs-row">
          <label>Drawing pattern
            <select value={recipe.layout} onChange={e => update({ layout: e.target.value, variant: 0 })}>
              {Object.entries(Layouts).map(([id, layout]) => <option key={id} value={id}>{layout.name}</option>)}
            </select>
          </label>
          <label>Gradient layers
            <select value={recipe.count} onChange={e => update({ count: +e.target.value })}>
              <option value="2">Two</option><option value="3">Three</option>
            </select>
          </label>
        </div>
        <div className="gs-seed">
          <label>Palette
            <select value={recipe.brand ? 'brand' : 'generated'} onChange={e => update({ brand: e.target.value === 'brand' })}>
              <option value="brand">Trilorah</option>
              <option value="generated">Generated</option>
            </select>
          </label>
          <div className="gs-swatches" aria-hidden="true">
            {[palette.ink, palette.body, palette.edge, palette.peak].map((colour, i) => <i key={i} style={{ background: Field.css(colour) }} />)}
          </div>
          <button onClick={() => update({ brand: false, seed: 1 + (recipe.seed + Math.floor(Math.random() * 999998)) % 999999 })}>New colours</button>
        </div>
        <div className="gs-row gs-values">
          <label>Pattern variation
            <input type="number" min={0} max={9999} required key={recipe.layout + '-' + recipe.variant} defaultValue={recipe.variant}
              onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
              onBlur={e => {
                if (e.target.validity.valid && +e.target.value !== recipe.variant) update({ variant: +e.target.value });
                e.target.value = String(recipe.variant);
              }} />
          </label>
          {recipe.brand
            ? <button disabled={!recipe.variant} onClick={() => update({ variant: 0 })}>Reset pattern</button>
            : <label>Colour seed
                <input type="number" min={1} max={999999} required key={recipe.seed} defaultValue={recipe.seed}
                  onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                  onBlur={e => {
                    if (e.target.validity.valid && +e.target.value !== recipe.seed) update({ seed: +e.target.value });
                    e.target.value = String(recipe.seed);
                  }} />
              </label>}
        </div>
      </Section>
      <Section name="Halftone and grain" number="03">
        <div className="gs-row">
          <label>Dot pattern
            <select value={recipe.dots} onChange={e => update({ dots: e.target.value })}>
              <option value="round">Round</option><option value="staggered">Staggered</option>
              <option value="diamonds">Diamonds</option><option value="none">None</option>
            </select>
          </label>
          <label>Dot spacing
            <select disabled={recipe.dots === 'none'} value={recipe.pitch} onChange={e => update({ pitch: +e.target.value })}>
              <option value="5">Fine</option><option value="6.6">Medium</option><option value="8.6">Wide</option>
            </select>
          </label>
          <label>Texture
            <select value={recipe.texture} onChange={e => update({ texture: e.target.value })}>
              <option value="clean">Smooth</option><option value="paper">Paper</option><option value="grain">Heavy grain</option>
            </select>
          </label>
          <label className="gs-check">
            <input type="checkbox" checked={recipe.dual} onChange={e => update({ dual: e.target.checked })} />
            Dual-tone ink
          </label>
        </div>
      </Section>
    </aside>
  </>;
}
