import { describe, expect, it } from 'vitest';
import { Field, Layouts, Motifs, ShapePair, Still } from './print';

describe('Field Studies', () => {
  it('isolates layers without changing the original settings', () => {
    const original = Still.initial();
    const full = { ...original, texture: 'grain' };
    expect(Still.isolate(full, 'pigment')).toMatchObject({ colour: true, dots: 'none', path: 'none', axis: 'none' });
    expect(Still.isolate(full, 'dots')).toMatchObject({ dots: full.dots, path: 'none', axis: 'none' });
    expect(Still.isolate(full, 'geometry')).toMatchObject({ colour: false, dots: 'none', path: full.path });
    expect(Still.isolate(full, 'all')).toEqual({ ...original, texture: 'grain' });
  });

  it('attaches two distinct vector shapes to each path or standalone axis', () => {
    const draw = Still.renderer(() => { throw new Error('Geometry should not need a canvas'); });
    const initial = Still.initial();
    for (const { id } of [...Motifs.family('B'), ...Motifs.family('C')]) {
      const path = id.startsWith('B');
      const recipe = { ...initial, path: path ? id : 'none', axis: path ? 'none' : id };
      const svg = draw(Still.isolate(recipe, 'geometry'));
      const pair = Array.from(svg.matchAll(/data-shape="(\w+)"/g), match => match[1]);
      expect(new Set(pair).size, id).toBe(2);
      expect(pair, id).toHaveLength(2);
      expect(svg, id).not.toMatch(/<image|<animate|NaN|Infinity|undefined|focal-mark|id="light"/);
      expect(svg, id).toContain('data-motif="' + id + '"');
      expect(svg, id).toContain('clip-path="url(#mark-gaps)"');
      expect(svg, id).toContain('data-anchor="' + (path ? 'path' : 'axis') + '"');
    }
  });

  it('keeps both shape stations inside each drawing and clear of one another', () => {
    const library = [...Motifs.family('B'), ...Motifs.family('C')];
    expect(new Set(library.map(m => m.body)).size).toBe(library.length);
    for (const { id, site, box: [x, y, w, h], thumbnail } of library) {
      expect(thumbnail, id).not.toMatch(/NaN|Infinity|undefined/);
      for (let i = 0; i < 4; i++) {
        const a = site(false, i);
        const b = site(true, i);
        for (const [px, py] of [a, b]) {
          expect(px, id).toBeGreaterThan(x);
          expect(px, id).toBeLessThan(x + w);
          expect(py, id).toBeGreaterThan(y);
          expect(py, id).toBeLessThan(y + h);
        }
        expect(Math.hypot(a[0] - b[0], a[1] - b[1]), id).toBeGreaterThan(90);
      }
    }
  });

  it('shuffles only the path and axis, keeping detailed paths with quiet axes', () => {
    let seed = 17;
    const next = ShapePair.randomizer(() => (seed = (seed * 16807) % 2147483647) / 2147483647);
    let current = { ...Still.initial(), path: 'none', axis: 'none', brand: false, variant: 319 };
    const seen = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const changed = next(current, 'linework');
      expect(changed.path).not.toBe(current.path);
      expect(changed.axis).not.toBe(current.axis);
      expect(changed).toEqual({ ...current, path: changed.path, axis: changed.axis });
      const path = Motifs.byId[changed.path];
      const axis = Motifs.byId[changed.axis];
      if (path.layered) expect(axis.quiet).toBe(true);
      expect(path.avoid ?? []).not.toContain(axis.id);
      seen.add(path.id);
      seen.add(axis.id);
      current = changed;
    }
    expect(seen.size).toBe(Motifs.family('B').length + Motifs.family('C').length);
  });

  it('keeps pattern changes independent of colour, paths, brand pair and texture', () => {
    const next = ShapePair.randomizer(() => .37);
    for (const layout of Object.keys(Layouts)) {
      const original = { ...Still.initial(), layout };
      const changed = next(original, 'pattern');
      expect(changed.variant).not.toBe(original.variant);
      expect(changed).toEqual({ ...original, variant: changed.variant });
      expect(Still.clean(changed)).toEqual(changed);
    }
  });

  it('varies the pair and its scale while preserving other settings', () => {
    const next = ShapePair.randomizer(() => .37);
    let current = Still.initial();
    for (let index = 0; index < 60; index++) {
      const pair = next(current, 'pair');
      expect(pair.variation % 3).not.toBe(current.variation % 3);
      expect(Math.floor(pair.variation / 24)).not.toBe(Math.floor(current.variation / 24));
      expect(pair).toEqual({ ...current, variation: pair.variation });
      current = pair;
    }
  });

  it('preserves the brand palette on a whole-print shuffle, and can generate other colours', () => {
    const next = ShapePair.randomizer(() => .37);
    const original = Still.initial();
    const whole = next(original, 'all');
    expect(whole.layout).not.toBe(original.layout);
    expect(whole.brand).toBe(true);
    expect(Field.palette(whole.seed, true)).toMatchObject({ ink: [7, 39, 28], peak: [228, 216, 122] });
    const custom = next({ ...whole, brand: false }, 'all');
    expect(custom.seed).not.toBe(whole.seed);
    expect(Still.clean(custom)).toEqual(custom);
    expect(Motifs.family('A')).toHaveLength(0);
  });
});
