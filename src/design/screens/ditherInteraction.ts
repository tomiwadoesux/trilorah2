export type DotColor = readonly [number, number, number];
export type DotPalette = { green: DotColor; yellow: DotColor };
export type DotShape = 'triangle' | 'square' | 'circle' | 'organic' | 'heart' | 'flower';
type DotPulse = {
  x: number;
  y: number;
  at: number;
  color: DotColor;
  strength: number;
  radius: number;
  contour: Float32Array;
  shape: DotShape;
  /** When a heart or flower began, if this ripple is being cleared out of its way. */
  cutAt?: number;
};
export type DotLight = {
  x: number;
  y: number;
  color: DotColor;
  opacity: number;
  radius: number;
  width: number;
  contour: Float32Array;
  shape: DotShape;
  petalContours?: readonly Float32Array[];
  /** Ripples only: how strong the inner copies and soft fill are (1 = original, 0 = outline only). */
  inner?: number;
  /** How strongly this light's colour wins over a lit dot's own (1 = original). */
  tint?: number;
};

const CLICK_WINDOW_MS = 1_400;
const QUIET_MS = 650;
const MAX_PULSES = 8;
const CONTOUR_SAMPLES = 64;
const TAU = Math.PI * 2;

/**
 * The hidden heart and flower: enough fast clicks on a dot surface send out
 * red outlines. The app uses ORIGINAL_BURST; the website's look (tuned in the
 * web dots lab) passes its own.
 */
export interface BurstSettings {
  /** Fast clicks needed to set it off. */
  clicks: number;
  /** All of those clicks must land within this many milliseconds. */
  windowMs: number;
  /** A pause longer than this starts the count again. */
  resetMs: number;
  /** Heart then flower in turn, or always the same one. */
  order: 'alternate' | 'heart' | 'flower';
  /** Colour of the outlines, #rrggbb. */
  color: string;
  /** How far the outlines grow, in pixels. */
  size: number;
  heartRings: number;
  flowerRings: number;
  /** Time between one outline and the next. */
  ringGapMs: number;
  /** How long each outline lasts. */
  ringMs: number;
  /** Thickness of each outline, in pixels. */
  lineWidth: number;
  /** Peak brightness of each outline (0–1). */
  brightness: number;
  /** How far every other dot on the surface turns the outline's colour while it plays (0–1). */
  dotsTint: number;
  /** How many times faster every other dot moves at the height of it (1 = no change). */
  dotsSpeed: number;
  /** A single click's ripple: how far it reaches in pixels (it grows a little with fast clicks). */
  rippleSize: number;
  /** A single click's ripple: how bright it starts (0–1; fast clicks add a little). */
  rippleBrightness: number;
  /** A single click's ripple: how long it keeps growing before it is gone, in milliseconds. */
  rippleMs: number;
  /**
   * When a heart or flower starts, ripples already on screen fade out over this
   * many milliseconds, and clicks while it plays draw no new ones, so the shape
   * shows clearly. 0 leaves ripples alone (the original behaviour).
   */
  rippleClearMs: number;
  /** A single click's ripple: thickness of its outline (1 = original). */
  rippleLine: number;
  /** A single click's ripple: the smaller copies of the shape and the soft fill inside it (1 = original, 0 = outline only). */
  rippleInner: number;
  /** A new click fades the ripples already on screen, so each shape shows on its own. */
  rippleSolo: boolean;
  /** The ripples' two colours, #rrggbb; empty uses the surface's own green and yellow. */
  rippleGreen: string;
  rippleYellow: string;
  /** How strongly a ripple's colour shows on dots that are already lit (1 = original). */
  rippleColor: number;
}
export const ORIGINAL_BURST: BurstSettings = {
  clicks: 6,
  windowMs: 1_400,
  resetMs: 650,
  order: 'alternate',
  color: '#f45c6f',
  size: 168,
  heartRings: 6,
  flowerRings: 4,
  ringGapMs: 400,
  ringMs: 1_100,
  lineWidth: 6,
  brightness: .95,
  dotsTint: 0,
  dotsSpeed: 1,
  rippleSize: 112,
  rippleBrightness: .32,
  rippleMs: 1_200,
  rippleClearMs: 0,
  rippleLine: 1,
  rippleInner: 1,
  rippleSolo: false,
  rippleGreen: '',
  rippleYellow: '',
  rippleColor: 1,
};
const rgbCache = new Map<string, DotColor>();
/** #rrggbb to an RGB triple, cached because it is read every frame. */
export function colorOf(hex: string): DotColor {
  let rgb = rgbCache.get(hex);
  if (!rgb) {
    const n = Number.parseInt(hex.slice(1), 16);
    rgb = Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [244, 92, 111];
    rgbCache.set(hex, rgb);
  }
  return rgb;
}
type Burst = { x: number; y: number; at: number; shape: 'heart' | 'flower' };
const burstCount = (burst: Burst, s: BurstSettings) => Math.max(1, Math.round(burst.shape === 'heart' ? s.heartRings : s.flowerRings));
const burstDuration = (burst: Burst, s: BurstSettings) => (burstCount(burst, s) - 1) * s.ringGapMs + s.ringMs;

// A heart polygon is sampled into the same radial mask as the other dot shapes.
// Contours are cached and reused; flowers have offset layers of uneven petals.
const burstContours = new Map<string, Float32Array>();
function burstContour(shape: 'heart' | 'flower', variant = 0) {
  const key = shape === 'heart' ? shape : `${shape}:${variant}`;
  const cached = burstContours.get(key);
  if (cached) return cached;
  const points = shape === 'heart' ? Array.from({ length: 128 }, (_, i) => {
    const t = i / 128 * TAU;
    return { x: 16 * Math.sin(t) ** 3 / 17,
      y: -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17 };
  }) : [];
  const contour = Float32Array.from({ length: CONTOUR_SAMPLES }, (_, i) => {
    const angle = i / CONTOUR_SAMPLES * TAU;
    if (shape === 'flower') {
      const turn = angle - variant * .47;
      return .76 + .105 * Math.sin(3 * turn + .6)
        + .065 * Math.sin(7 * turn - variant * .31)
        + .035 * Math.cos(11 * turn + 1.1);
    }
    const x = Math.cos(angle), y = Math.sin(angle);
    let radius = 0;
    for (let j = 0; j < points.length; j++) {
      const a = points[j], b = points[(j + 1) % points.length];
      const dx = b.x - a.x, dy = b.y - a.y;
      const cross = x * dy - y * dx;
      if (Math.abs(cross) < 1e-8) continue;
      const distance = (a.x * dy - a.y * dx) / cross;
      const along = (a.x * y - a.y * x) / cross;
      if (distance >= 0 && along >= 0 && along <= 1) radius = Math.max(radius, distance);
    }
    return Math.min(1, radius);
  });
  burstContours.set(key, contour);
  return contour;
}

const ACCENT_SHAPES: readonly DotShape[] = ['triangle', 'square', 'circle', 'organic'];
function shapeForClick(index: number): DotShape {
  return ACCENT_SHAPES[(index - 1) % ACCENT_SHAPES.length];
}

// Rounded geometry with a gentle, stable irregularity, cached once per click.
function createContour(shape: DotShape, clickIndex: number) {
  const phase = clickIndex * .73;
  return Float32Array.from({ length: CONTOUR_SAMPLES }, (_, index) => {
    const angle = index / CONTOUR_SAMPLES * TAU;
    if (shape === 'organic') {
      return (1 + .18 * Math.sin(angle * 2 + phase)
        + .12 * Math.cos(angle * 3 - phase * .7)
        + .08 * Math.sin(angle * 5 + phase * 1.3)) / 1.38;
    }
    const wobble = .94 + .04 * Math.sin(angle * 2 + phase) + .02 * Math.sin(angle * 3 - phase);
    if (shape === 'circle') return wobble;
    const sides = shape === 'triangle' ? 3 : 4;
    const sector = TAU / sides;
    const normal = shape === 'triangle' ? Math.PI / 2 : 0;
    const offset = ((angle - normal + sector / 2) % sector + sector) % sector - sector / 2;
    return (.14 + .86 * Math.cos(Math.PI / sides) / Math.cos(offset)) * wobble;
  });
}

/** How long a ripple takes to fade once it is cleared away (by a heart, or by the next click). */
function cutFadeMs(s: BurstSettings) {
  return Math.max(1, s.rippleClearMs || 400);
}

/** Each press launches an independent outward wave; storage and spread stay bounded. */
export function createDitherInteraction(settings: () => BurstSettings = () => ORIGINAL_BURST) {
  let pulses: DotPulse[] = [];
  let recent: number[] = [];
  let nextGreen = true;
  let lastPress = -Infinity;
  let shapeIndex = 0;
  let burst: Burst | undefined;
  let nextBurst: Burst['shape'] = 'heart';
  let burstClicks: number[] = [];

  return {
    press(x: number, y: number, time: number, palette: DotPalette) {
      const s = settings();
      if (time - lastPress > QUIET_MS) recent = [];
      if (time - lastPress > s.resetMs) burstClicks = [];
      lastPress = time;
      recent = [...recent.filter(at => time - at <= CLICK_WINDOW_MS), time].slice(-12);
      const buildup = recent.length - 1;
      const clearing = s.rippleClearMs > 0;
      if (burst && time - burst.at >= burstDuration(burst, s)) burst = undefined;
      // While a heart or flower plays, a clearing look keeps clicks from drawing over it.
      if (!(clearing && burst)) {
        const shape = shapeForClick(++shapeIndex);
        if (s.rippleSolo) pulses = pulses.map(pulse => pulse.cutAt === undefined ? { ...pulse, cutAt: time } : pulse);
        pulses = [...pulses.filter(pulse => time - pulse.at < s.rippleMs).slice(-(MAX_PULSES - 1)), {
          x, y, at: time,
          color: nextGreen
            ? s.rippleGreen ? colorOf(s.rippleGreen) : palette.green
            : s.rippleYellow ? colorOf(s.rippleYellow) : palette.yellow,
          strength: s.rippleBrightness + buildup * .025,
          radius: s.rippleSize * (1 + buildup * 6 / 112),
          shape,
          contour: createContour(shape, shapeIndex),
        }];
        nextGreen = !nextGreen;
      }
      if (!burst) {
        burstClicks = [...burstClicks.filter(at => time - at <= s.windowMs), time];
        if (burstClicks.length >= Math.max(1, Math.round(s.clicks))) {
          const shape = s.order === 'alternate' ? nextBurst : s.order;
          burst = { x, y, at: time, shape };
          nextBurst = shape === 'heart' ? 'flower' : 'heart';
          burstClicks = [];
          if (clearing) pulses = pulses.map(pulse => pulse.cutAt === undefined ? { ...pulse, cutAt: time } : pulse);
        }
      }
    },
    /**
     * How strongly a heart or rose is playing right now, 0–1. The rest of the
     * surface follows it: the dots turn red and move faster as it starts, and
     * ease back as it finishes.
     */
    burstEnergy(time: number): number {
      if (!burst) return 0;
      const progress = (time - burst.at) / burstDuration(burst, settings());
      if (progress <= 0 || progress >= 1) return 0;
      const ease = (n: number) => n * n * (3 - 2 * n);
      const rise = ease(Math.min(1, progress / .12));
      const fall = 1 - ease(Math.max(0, (progress - .55) / .45));
      return rise * fall;
    },
    sample(time: number): DotLight[] {
      const s = settings();
      const fadeMs = cutFadeMs(s);
      pulses = pulses.filter(pulse => time - pulse.at < s.rippleMs
        && (pulse.cutAt === undefined || time - pulse.cutAt < fadeMs));
      if (burst && time - burst.at >= burstDuration(burst, s)) burst = undefined;
      const accents: DotLight[] = [];
      if (burst) {
        for (let i = 0; i < burstCount(burst, s); i++) {
          const elapsed = time - burst.at - i * s.ringGapMs;
          if (elapsed < 0 || elapsed >= s.ringMs) continue;
          const age = elapsed / s.ringMs;
          accents.push({
            x: burst.x, y: burst.y,
            color: colorOf(s.color), shape: burst.shape, contour: burstContour(burst.shape, i),
            petalContours: burst.shape === 'flower'
              ? [burstContour('flower', i + 4), burstContour('flower', i + 8)] : undefined,
            radius: s.size * age, width: s.lineWidth,
            opacity: s.brightness * (1 - age),
          });
        }
      }
      return [...accents, ...pulses.slice(-(MAX_PULSES - accents.length)).map(pulse => {
        const age = (time - pulse.at) / s.rippleMs;
        // A cleared ripple holds on briefly, then eases out rather than blinking off.
        const cut = pulse.cutAt === undefined ? 0 : Math.min(1, (time - pulse.cutAt) / fadeMs);
        const left = 1 - cut * cut * (3 - 2 * cut);
        return {
          x: pulse.x, y: pulse.y, color: pulse.color,
          // Reach is capped at 1.5x the base size, the thickness follows the size.
          radius: Math.min(s.rippleSize * 1.5, pulse.radius) * age,
          width: (18 + age * 6) * s.rippleSize / 112 * s.rippleLine,
          contour: pulse.contour,
          shape: pulse.shape,
          opacity: pulse.strength * (1 - age) * left,
          inner: s.rippleInner,
          tint: s.rippleColor,
        };
      })];
    },
    clear() {
      pulses = [];
      recent = [];
      lastPress = -Infinity;
      nextGreen = true;
      burst = undefined;
      burstClicks = [];
      nextBurst = 'heart';
    },
  };
}

function wave(distance: number, crest: number, width: number) {
  const falloff = Math.max(0, 1 - Math.abs(distance - crest) / width);
  return falloff * falloff * (3 - 2 * falloff);
}

/** A textured patch with three rolling fronts and a soft wash between them. */
export function dotLightOpacity(light: DotLight, x: number, y: number) {
  const dx = x - light.x, dy = y - light.y;
  const distanceSquared = dx * dx + dy * dy;
  const outer = light.radius + light.width;
  if (distanceSquared >= outer * outer) return 0;
  const angle = (Math.atan2(dy, dx) + TAU) % TAU / TAU * CONTOUR_SAMPLES;
  const index = Math.floor(angle);
  const fraction = angle - index;
  const shape = light.contour[index] * (1 - fraction)
    + light.contour[(index + 1) % CONTOUR_SAMPLES] * fraction;
  const distance = Math.sqrt(distanceSquared);
  const radius = light.radius * shape;
  if (light.shape === 'heart' || light.shape === 'flower') {
    const fill = Math.max(0, Math.min(1, (radius + light.width - distance) / (2 * light.width)));
    if (light.petalContours) {
      let coverage = Math.max(.18 * fill, .9 * wave(distance, radius, light.width * 1.2));
      for (let layer = 0; layer < light.petalContours.length; layer++) {
        const contour = light.petalContours[layer];
        const petal = contour[index] * (1 - fraction) + contour[(index + 1) % CONTOUR_SAMPLES] * fraction;
        const reach = light.radius * petal * (layer === 0 ? .66 : .34);
        coverage = Math.max(coverage, (layer === 0 ? .75 : .6) * wave(distance, reach, light.width));
      }
      return light.opacity * coverage;
    }
    return light.opacity * fill * fill * (3 - 2 * fill);
  }
  const inner = light.inner ?? 1;
  const wash = .2 * inner * Math.max(0, 1 - distance / Math.max(1, radius));
  const coverage = Math.max(
    wash,
    wave(distance, radius, light.width),
    .65 * inner * wave(distance, radius * .6, light.width * .7),
    .4 * inner * wave(distance, radius * .25, light.width * .7),
  );
  return light.opacity * coverage;
}
