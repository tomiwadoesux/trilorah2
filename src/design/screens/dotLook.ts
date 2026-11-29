import { ORIGINAL_BURST, type BurstSettings } from './ditherInteraction';

/**
 * Every knob of the dot patches (DitheredPatches) in one place.
 *
 * The desktop app draws DOT_LOOK, which is the original look. The website has
 * its own look (web/src/components/dots/website-dot-look.ts), tuned in the web
 * dots lab at /lab/dots, whose Save button rewrites that file. The two are
 * kept apart on purpose: the owner's tuning is for the website, not the app.
 *
 * The single-click ripples are not here; they live in ditherInteraction.ts.
 */
export type DotMotion = 'morph' | 'breathe' | 'drift';

export interface DotLook {
  /** How bright the resting dots are on each kind of surface (0–1). */
  emptyStrength: number;
  backdropStrength: number;
  panelStrength: number;
  /** Dot diameter in CSS pixels. */
  dotSize: number;
  /** The smallest gap between dot centres. Big cards spread wider to stay under dotLimit. */
  spacing: number;
  /** The most dots one card may draw. Keeps big surfaces cheap. */
  dotLimit: number;
  /** Colour of the resting dots, #rrggbb. */
  color: string;
  /** Multiplier on how big the clouds of dots are. */
  patchSize: number;
  /** How much fine, ragged detail breaks up the cloud edges (0–1). */
  roughness: number;
  /** How much of the card the clouds cover (0–1). */
  coverage: number;
  /** How sharply a cloud's edge goes from dots to no dots. */
  crispness: number;
  /** How far in from the card's edge the dots fade out, in pixels. */
  edgeFade: number;
  /** How many brightness steps a dot can take. */
  shades: number;
  /** How the clouds move. */
  motion: DotMotion;
  /** Multiplier on movement speed. 0 holds them still. */
  speed: number;
  /** Morph: how far the clouds change shape (0 = not at all, 1 = the original). */
  depth: number;
  /** Breathe: how much the clouds swell and shrink. */
  swell: number;
  /** Drift: which way the clouds slide, in degrees (0 = right, 90 = down). */
  direction: number;
  /** Drift: each surface picks its own direction when it appears, ignoring `direction`. */
  randomDirection: boolean;
  /** Frames per second for every dot surface on the page. */
  fps: number;
  /** The hidden heart and flower, and what the other dots do while one plays. */
  burst: BurstSettings;
}

/** The look the desktop app has always had. */
export const ORIGINAL_DOT_LOOK: DotLook = {
  emptyStrength: 0.13,
  backdropStrength: 0.2,
  panelStrength: 0.3,
  dotSize: 1.5,
  spacing: 7,
  dotLimit: 4800,
  color: '#e5ebf3',
  patchSize: 1,
  roughness: 0.22,
  coverage: 0.54,
  crispness: 4.8,
  edgeFade: 22,
  shades: 8,
  motion: 'morph',
  speed: 1,
  depth: 1,
  swell: 0.08,
  direction: 200,
  randomDirection: false,
  fps: 24,
  burst: ORIGINAL_BURST,
};

/** What the desktop app draws. */
export const DOT_LOOK: DotLook = ORIGINAL_DOT_LOOK;

type Ranges<T> = { [K in keyof T]?: readonly [number, number] };
const LOOK_RANGES: Ranges<DotLook> = {
  emptyStrength: [0, 1],
  backdropStrength: [0, 1],
  panelStrength: [0, 1],
  dotSize: [0.5, 6],
  spacing: [3, 30],
  dotLimit: [500, 20000],
  patchSize: [0.25, 4],
  roughness: [0, 1],
  coverage: [0, 1],
  crispness: [0.5, 20],
  edgeFade: [0, 120],
  shades: [1, 16],
  speed: [0, 10],
  depth: [0, 2],
  swell: [0, 0.4],
  direction: [0, 360],
  fps: [6, 60],
};
const BURST_RANGES: Ranges<BurstSettings> = {
  clicks: [2, 20],
  windowMs: [200, 5000],
  resetMs: [100, 3000],
  size: [20, 600],
  heartRings: [1, 16],
  flowerRings: [1, 16],
  ringGapMs: [0, 2000],
  ringMs: [100, 4000],
  lineWidth: [1, 40],
  brightness: [0, 1],
  dotsTint: [0, 1],
  dotsSpeed: [1, 8],
  rippleSize: [40, 600],
  rippleBrightness: [0, 1],
  rippleMs: [300, 6000],
  rippleClearMs: [0, 2000],
  rippleLine: [0.2, 3],
  rippleInner: [0, 1],
  rippleColor: [0.5, 4],
};
const WHOLE: readonly string[] = ['shades', 'dotLimit', 'clicks', 'heartRings', 'flowerRings'];
const MOTIONS: readonly DotMotion[] = ['morph', 'breathe', 'drift'];
const ORDERS: readonly BurstSettings['order'][] = ['alternate', 'heart', 'flower'];
const HEX = /^#[0-9a-f]{6}$/i;

function clampNumbers<T extends object>(target: T, source: Record<string, unknown>, ranges: Ranges<T>) {
  for (const [key, range] of Object.entries(ranges) as [string, readonly [number, number]][]) {
    const value = source[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      const clamped = Math.min(range[1], Math.max(range[0], value));
      (target as Record<string, number>)[key] = WHOLE.includes(key) ? Math.round(clamped) : clamped;
    }
  }
}

/** Keeps only known keys with in-range values; anything missing falls back to `base`. */
export function sanitizeDotLook(input: unknown, base: DotLook = ORIGINAL_DOT_LOOK): DotLook {
  const source = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const look: DotLook = { ...base, burst: { ...base.burst } };
  clampNumbers(look, source, LOOK_RANGES);
  if (typeof source.color === 'string' && HEX.test(source.color)) look.color = source.color.toLowerCase();
  if (typeof source.randomDirection === 'boolean') look.randomDirection = source.randomDirection;
  if (typeof source.motion === 'string' && (MOTIONS as readonly string[]).includes(source.motion)) look.motion = source.motion as DotMotion;
  const burst = (source.burst && typeof source.burst === 'object' ? source.burst : {}) as Record<string, unknown>;
  clampNumbers(look.burst, burst, BURST_RANGES);
  if (typeof burst.color === 'string' && HEX.test(burst.color)) look.burst.color = burst.color.toLowerCase();
  if (typeof burst.rippleSolo === 'boolean') look.burst.rippleSolo = burst.rippleSolo;
  for (const key of ['rippleGreen', 'rippleYellow'] as const) {
    const value = burst[key];
    if (value === '' || (typeof value === 'string' && HEX.test(value))) look.burst[key] = value.toLowerCase();
  }
  if (typeof burst.order === 'string' && (ORDERS as readonly string[]).includes(burst.order)) look.burst.order = burst.order as BurstSettings['order'];
  return look;
}

/** The file the dots lab's Save button writes. */
export function dotLookFile(look: DotLook) {
  return `// The website's dot look. Written by the Save button in the web dots lab (/lab/dots); edit there, or by hand.\n`
    + `// Keys and ranges are checked by sanitizeDotLook in src/design/screens/dotLook.ts.\n`
    + `export default ${JSON.stringify(look, null, 2)};\n`;
}

export function hexToRgb(hex: string): readonly [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
