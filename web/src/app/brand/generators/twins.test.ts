import { describe, expect, it } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { Layouts, ShapePair, Still } from './field/print';
import { printFile } from './printFile';

const draw = Still.renderer(() => { throw new Error('No canvas required for SVG lines'); });

describe('Matched prints', () => {
  it('defaults to portrait and preserves format through every shuffle and layer change', () => {
    expect(Still.clean({}).orientation).toBe('portrait');
    const recipe = { ...Still.initial(), orientation: 'landscape' as const };
    const next = ShapePair.randomizer(() => .34);
    for (const scope of ['pair', 'pattern', 'linework', 'all'] as const) {
      expect(next(recipe, scope).orientation).toBe('landscape');
    }
    for (const layer of ['all', 'pigment', 'dots', 'geometry'] as const) {
      expect(Still.isolate(recipe, layer).orientation).toBe('landscape');
    }
  });

  it.each(Object.keys(Layouts))('keeps both %s SVGs independent on the same page', layout => {
    const recipe = Still.isolate({ ...Still.initial(), layout, brand: false, variant: 817, variation: 21 }, 'geometry');
    const portrait = draw(recipe);
    const landscape = draw({ ...recipe, orientation: 'landscape' });
    expect(portrait).toContain('viewBox="0 0 720 900" width="720" height="900"');
    expect(landscape).toContain('viewBox="0 0 900 720" width="900" height="720"');
    expect(landscape).toContain('M0 0H900V720H0Z');
    expect(landscape).toContain(JSON.stringify({ ...recipe, orientation: 'landscape' }));
    expect(landscape).not.toMatch(/NaN|undefined|Infinity|<image/);
    expect(draw(recipe)).toBe(portrait);
    const ids = Array.from((portrait + landscape).matchAll(/ id="([^"]+)"/g), m => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
    for (const svg of [portrait, landscape]) {
      for (const [, id] of svg.matchAll(/(?:url\(#|href="#)([a-z0-9-]+)/g)) {
        expect(svg).toContain(`id="${id}"`);
      }
    }
  });

  it('keeps a matched pair of circles level on the wide Poles drawing', () => {
    const recipe = { ...Still.initial(), layout: 'poles', path: 'B4', axis: 'C1', variation: 0 };
    const landscape = draw(Still.isolate({ ...recipe, orientation: 'landscape' }, 'geometry'));
    expect(landscape).toContain('data-motif="B4" transform="translate(456 360) rotate(-90)');
    expect(landscape).toContain('data-motif="C1" transform="translate(456 360) rotate(-90)');
    expect(landscape.match(/data-anchor="path"/g)).toHaveLength(2);
  });

  it('exports the selected sheet alone or both original SVGs in one ZIP', async () => {
    const recipe = Still.isolate(Still.initial(), 'geometry');
    const sources = { portrait: draw(recipe), landscape: draw({ ...recipe, orientation: 'landscape' }) };
    const pair = printFile(recipe, 'geometry', ['portrait', 'landscape'], sources);
    expect(pair.name).toMatch(/-pair\.zip$/);
    const files = unzipSync(new Uint8Array(await pair.blob.arrayBuffer()));
    expect(Object.keys(files)).toHaveLength(2);
    for (const side of ['portrait', 'landscape'] as const) {
      const single = printFile(recipe, 'geometry', [side], sources);
      expect(single.name.endsWith(`-${side}.svg`)).toBe(true);
      expect(await single.blob.text()).toBe(sources[side]);
      expect(strFromU8(files[single.name])).toBe(sources[side]);
    }
  });
});
