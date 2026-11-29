/* Knobs for the glass-art bench; the composition itself lives in art-compose. */

export type ArtLook = {
  lead: number;      // came around panes, 0 = none (the poster look)
  texture: number;
  edge: number;
  density: number;   // 1 = full-strength glass, lower = thinner panes and softer overlaps
  grain: number;
  vignette: number;
  hour: number;
  cloud: number;
  sun: number;
  animate: boolean;
};

export const DEFAULT_ART_LOOK: ArtLook = {
  lead: 0,
  texture: 0.5,
  edge: 0.18,
  density: 0.8,
  grain: 0.6,
  vignette: 0.08,
  hour: 12.5,
  cloud: 0.25,
  sun: 0.5,
  animate: true,
};

export const ART_LOOK_CONTROLS: { key: keyof ArtLook; min?: number; max?: number; step?: number; bool?: true }[] = [
  { key: 'lead', min: 0, max: 3, step: 0.1 },
  { key: 'texture', min: 0, max: 1, step: 0.05 },
  { key: 'edge', min: 0, max: 0.6, step: 0.02 },
  { key: 'density', min: 0.4, max: 1.2, step: 0.05 },
  { key: 'grain', min: 0, max: 2, step: 0.1 },
  { key: 'vignette', min: 0, max: 0.4, step: 0.02 },
  { key: 'hour', min: 5, max: 21, step: 0.1 },
  { key: 'cloud', min: 0, max: 1, step: 0.05 },
  { key: 'sun', min: 0, max: 2, step: 0.05 },
  { key: 'animate', bool: true },
];

export const ASPECTS: Record<string, number> = {
  '3:2 landscape': 3 / 2,
  '2:3 portrait': 2 / 3,
};
