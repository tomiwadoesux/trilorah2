/*
 * Every knob of the stained-glass window, with defaults. The dev panel is
 * built from these, so a knob added here shows up there.
 *
 * The approach follows arcade.pirillo.com/stained-glass: the pieces are a
 * Voronoi partition of random points (mirrored, warped), the colours come
 * from a weighted era palette picked per piece by hash, and what sits behind
 * the glass is light (a sky with drifting cloud), never a scene.
 */

export const FORMS = ['lancet', 'rose', 'rect', 'fill'] as const;
export const MOTIFS = ['none', 'sunburst', 'quatrefoil'] as const;
export const SYMMETRIES = ['mirror', 'free'] as const;
export type Form = (typeof FORMS)[number];
export type Motif = (typeof MOTIFS)[number];
export type Symmetry = (typeof SYMMETRIES)[number];

export type Palette = {
  name: string;
  cols: string[];   // sRGB hex; index 0 is the "clear" glass, last is the accent gold
  w: number[];      // weights
  types: [number, number]; // the two common glass textures: 0 antique, 1 seedy, 2 cathedral, 3 reamy, 4 hammered
  clearBias: number;
};

export const PALETTES: Record<string, Palette> = {
  chartres: {
    name: 'Chartres medieval',
    cols: ['#1a3fa8', '#2456c8', '#a3122a', '#c0243d', '#d9a441', '#1f7a3d', '#e8e3d0'],
    w: [3.0, 2.6, 1.6, 1.2, 1.0, 0.9, 0.7], types: [0, 1], clearBias: 0.0,
  },
  vespers: {
    name: 'Ember vespers',
    cols: ['#d4551f', '#9c1f30', '#5b3a78', '#2b2f6e', '#6b6570', '#e0a63f'],
    w: [1.5, 1.4, 1.2, 1.2, 0.8, 1.1], types: [1, 3], clearBias: 0.0,
  },
  tiffany: {
    name: 'Tiffany opalescent',
    cols: ['#e9dfc8', '#7a8f5a', '#cf9440', '#c98d96', '#5f8f8a', '#9db6c4'],
    w: [1.6, 1.5, 1.4, 1.1, 1.2, 1.0], types: [3, 2], clearBias: 0.0,
  },
  grisaille: {
    name: 'Grisaille silver',
    cols: ['#e6e2d2', '#c3bda6', '#8f8b76', '#4a4636', '#d8cfae'],
    w: [3.2, 1.6, 1.0, 0.7, 1.3], types: [0, 1], clearBias: 0.55,
  },
  trilorah: {
    name: 'Trilorah green and gold',
    cols: ['#e9e4d2', '#0b3b2a', '#166b47', '#7fb59a', '#2a2f5e', '#e4d87a'],
    w: [1.6, 2.2, 1.6, 1.0, 0.8, 1.1], types: [0, 2], clearBias: 0.25,
  },
};

export type StainedLook = {
  form: Form;
  seed: number;
  pieces: number;      // cells across the window
  symmetry: Symmetry;
  motif: Motif;
  motifSize: number;   // multiplier on the form's medallion radius
  border: number;      // border band width, window units (0 = none)
  lead: number;        // came thickness multiplier
  warp: number;        // organic warp of the partition
  split: number;       // share of field pieces cut again into smaller ones
  palette: keyof typeof PALETTES;
  texture: number;     // glass texture amount
  hour: number;        // time of day behind the window
  cloud: number;
  sun: number;
  bloom: number;       // glow around the bright glass
  animate: boolean;    // clouds drift
  fit: number;         // window height as a share of the stage
};

export const DEFAULT_STAINED: StainedLook = {
  form: 'lancet',
  seed: 1187,
  pieces: 12,
  symmetry: 'mirror',
  motif: 'sunburst',
  motifSize: 1.0,
  border: 0.09,
  lead: 1.0,
  warp: 0.12,
  split: 0.25,
  palette: 'chartres',
  texture: 0.6,
  hour: 16.6,
  cloud: 0.35,
  sun: 1.0,
  bloom: 0.85,
  animate: true,
  fit: 0.9,
};

export const STAINED_CONTROLS = {
  window: {
    title: 'The window',
    fields: [
      { key: 'form', options: FORMS },
      { key: 'seed', min: 0, max: 9999, step: 1 },
      { key: 'pieces', min: 5, max: 30, step: 1 },
      { key: 'symmetry', options: SYMMETRIES },
      { key: 'motif', options: MOTIFS },
      { key: 'motifSize', min: 0.5, max: 1.6, step: 0.05 },
      { key: 'border', min: 0, max: 0.16, step: 0.005 },
      { key: 'lead', min: 0.4, max: 2.5, step: 0.05 },
      { key: 'warp', min: 0, max: 0.5, step: 0.01 },
      { key: 'split', min: 0, max: 1, step: 0.05 },
      { key: 'fit', min: 0.5, max: 1, step: 0.01 },
    ],
  },
  glass: {
    title: 'The glass',
    fields: [
      { key: 'palette', options: Object.keys(PALETTES) },
      { key: 'texture', min: 0, max: 1, step: 0.05 },
    ],
  },
  light: {
    title: 'The light behind',
    fields: [
      { key: 'hour', min: 5, max: 21, step: 0.1 },
      { key: 'cloud', min: 0, max: 1, step: 0.05 },
      { key: 'sun', min: 0, max: 2, step: 0.05 },
      { key: 'bloom', min: 0, max: 2, step: 0.05 },
      { key: 'animate', bool: true },
    ],
  },
} as const;

/* A fresh window: the same kind of roll the reference does on "Randomize". */
export function randomStained(prev: StainedLook): StainedLook {
  const r = Math.random;
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)];
  const palettes = Object.keys(PALETTES) as (keyof typeof PALETTES)[];
  return {
    ...prev,
    seed: Math.floor(r() * 10000),
    form: pick(FORMS),
    symmetry: r() < 0.7 ? 'mirror' : 'free',
    motif: pick(MOTIFS),
    motifSize: 0.8 + Math.round(r() * 8) * 0.05,
    pieces: 8 + Math.round(r() * 14),
    border: r() < 0.15 ? 0 : 0.06 + Math.round(r() * 8) * 0.01,
    lead: 0.7 + Math.round(r() * 18) * 0.05,
    warp: Math.round(r() * 30) * 0.01,
    split: Math.round(r() * 12) * 0.05,
    palette: pick(palettes),
    texture: 0.35 + Math.round(r() * 10) * 0.05,
  };
}
