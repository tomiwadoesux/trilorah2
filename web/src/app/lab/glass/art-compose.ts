/*
 * The glass-art composer: pure maths, no model.
 *
 * A seed (any text) becomes a number, the number drives a reproducible
 * random stream, and the stream places the shapes of one poster: long
 * bars, exactly one triangle, circles, a box or two, hairlines, sometimes a
 * striped panel. Several drafts are made per seed and a scorer keeps the
 * best balanced one. The result is a plain list of shapes, so it can be
 * copied as JSON and rendered again later even if this file changes.
 *
 * Coordinates: height is 1, width is the aspect ratio, y points up.
 */

export type Fill = 'glass' | 'ink' | 'stripes';

export type ArtShape =
  | { kind: 'rect'; x: number; y: number; w: number; h: number; rot: number; fill: Fill; color: string; tex: number; seed: number } // w, h are full sizes
  | { kind: 'circle'; x: number; y: number; r: number; fill: Fill; color: string; tex: number; seed: number }
  | { kind: 'ring'; x: number; y: number; r: number; t: number; color: string }
  | { kind: 'tri'; ax: number; ay: number; bx: number; by: number; cx: number; cy: number; fill: Fill; color: string; tex: number; seed: number }
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number; t: number; color: string };

export type ArtPalette = {
  name: string;
  paper: string;      // the pale glass everything sits on
  ink: string;        // hairlines, dots, lead
  cols: string[];
  w: number[];
  types: [number, number]; // common glass textures: 0 antique 1 seedy 2 cathedral 3 reamy 4 hammered
};

export const ART_PALETTES: Record<string, ArtPalette> = {
  bauhaus:    { name: 'Bauhaus', paper: '#ece3cf', ink: '#1a1a1a', cols: ['#c8402e', '#1f3f5b', '#e0a92b', '#1a1a1a'], w: [1.2, 1.2, 1.0, 0.9], types: [0, 0] },
  midcentury: { name: 'Mid-century', paper: '#efe9dc', ink: '#1f2a33', cols: ['#b85c38', '#3c5a66', '#6b6b2e', '#d9a441', '#dcb98b', '#1f2a33'], w: [1.2, 1.3, 1.0, 1.0, 0.8, 0.7], types: [0, 2] },
  studio:     { name: 'Studio paper', paper: '#e6dfd2', ink: '#1e1b18', cols: ['#1e1b18', '#9b8c7a', '#b8741f', '#8a4b2a', '#d8d0c3'], w: [1.2, 1.0, 1.0, 0.8, 0.9], types: [0, 0] },
  prairie:    { name: 'Prairie', paper: '#efe5cf', ink: '#3b2a16', cols: ['#d2a13e', '#7c7a3a', '#b0552f', '#e0c37a', '#ece5d2'], w: [1.3, 1.2, 0.8, 1.0, 0.9], types: [3, 0] },
  chartres:   { name: 'Chartres', paper: '#e8e3d0', ink: '#141416', cols: ['#22449a', '#3560b8', '#a3202f', '#c23b47', '#d9a441', '#2f6b45'], w: [1.5, 1.2, 1.2, 1.0, 1.0, 0.9], types: [0, 1] },
  vespers:    { name: 'Ember vespers', paper: '#e9dcc8', ink: '#1a1216', cols: ['#d4551f', '#9c1f30', '#5b3a78', '#2b2f6e', '#e0a63f'], w: [1.3, 1.2, 1.0, 1.0, 1.0], types: [1, 3] },
  trilorah:   { name: 'Trilorah', paper: '#e9e4d2', ink: '#07271c', cols: ['#0b3b2a', '#166b47', '#7fb59a', '#e4d87a', '#2a2f5e'], w: [1.4, 1.2, 1.0, 1.1, 0.7], types: [0, 2] },
};

export type ArtOptions = {
  seed: string;
  aspect: number;
  palette?: string;            // a key of ART_PALETTES, or 'auto'
  mirror?: 'auto' | 'on' | 'off';
  bars?: number;               // -1 = let the seed decide
  circles?: number;
  boxes?: number;
  lines?: number;
  drafts?: number;             // how many drafts the scorer compares
};

export type ArtPiece = {
  seed: string;
  aspect: number;
  palette: string;
  paper: string;
  ink: string;
  mirror: boolean;
  shapes: ArtShape[];
  score: number;
};

/* Text to a 32-bit number (cyrb53, folded). */
export function hashSeed(text: string): number {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h1 ^ h2) >>> 0;
}

function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WORDS = ['amber', 'cobalt', 'vesper', 'lancet', 'psalm', 'ember', 'olive', 'rose', 'quiet', 'north', 'hymn', 'linen', 'copper', 'slate', 'dawn', 'harbour', 'cedar', 'ochre', 'tide', 'canticle'];
/* A readable random seed for the shuffle button. */
export function randomSeedText(): string {
  const w = () => WORDS[Math.floor(Math.random() * WORDS.length)];
  return `${w()}-${w()}-${Math.floor(Math.random() * 900 + 100)}`;
}

type Rng = () => number;
const range = (rng: Rng, a: number, b: number) => a + rng() * (b - a);
const pick = <T,>(rng: Rng, xs: readonly T[]) => xs[Math.floor(rng() * xs.length)];
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

function weightedColor(rng: Rng, pal: ArtPalette): string {
  const total = pal.w.reduce((s, x) => s + x, 0);
  let r = rng() * total;
  for (let i = 0; i < pal.cols.length; i++) { r -= pal.w[i]; if (r <= 0) return pal.cols[i]; }
  return pal.cols[0];
}

function draft(rng: Rng, o: Required<Pick<ArtOptions, 'aspect' | 'palette' | 'mirror' | 'bars' | 'circles' | 'boxes' | 'lines'>>): Omit<ArtPiece, 'seed' | 'score'> {
  const ar = o.aspect;
  const paletteKey = o.palette === 'auto' || !ART_PALETTES[o.palette] ? pick(rng, Object.keys(ART_PALETTES)) : o.palette;
  const pal = ART_PALETTES[paletteKey];
  const mirror = o.mirror === 'auto' ? rng() < 0.18 : o.mirror === 'on';
  const nBars = o.bars >= 0 ? o.bars : 2 + Math.floor(rng() * 3);
  const nCirc = o.circles >= 0 ? o.circles : 1 + Math.floor(rng() * 3);
  const nBox = o.boxes >= 0 ? o.boxes : rng() < 0.75 ? 1 : 2;
  const nLines = o.lines >= 0 ? o.lines : 1 + Math.floor(rng() * 3);
  const tex = () => pal.types[rng() < 0.65 ? 0 : 1];
  const seed = () => rng();
  const col = () => weightedColor(rng, pal);

  // Positions snap loosely to thirds, so things line up the way a poster does.
  const thirdX = () => clamp(ar * pick(rng, [0.18, 0.33, 0.5, 0.67, 0.82]) + (rng() - 0.5) * ar * 0.08, 0.04, ar - 0.04);
  const thirdY = () => clamp(pick(rng, [0.2, 0.33, 0.5, 0.67, 0.8]) + (rng() - 0.5) * 0.08, 0.04, 0.96);

  const back: ArtShape[] = [];
  const mid: ArtShape[] = [];
  const front: ArtShape[] = [];
  const over: ArtShape[] = [];

  // Long bars: most run off an edge, or right through from top to bottom.
  for (let i = 0; i < nBars; i++) {
    const w = range(rng, 0.035, 0.11);
    if (rng() < 0.74) {
      const x = mirror ? thirdX() : thirdX();
      const mode = rng();
      if (mode < 0.4) {
        back.push({ kind: 'rect', x, y: 0.5, w, h: 1.3, rot: 0, fill: 'glass', color: col(), tex: tex(), seed: seed() });
      } else {
        const len = range(rng, 0.4, 0.85);
        const fromTop = mode < 0.7;
        back.push({ kind: 'rect', x, y: fromTop ? 1 + 0.05 - len / 2 : -0.05 + len / 2, w, h: len, rot: 0, fill: 'glass', color: col(), tex: tex(), seed: seed() });
      }
    } else {
      const len = range(rng, 0.3, 0.6) * ar;
      const fromLeft = rng() < 0.5;
      back.push({ kind: 'rect', x: fromLeft ? -0.05 + len / 2 : ar + 0.05 - len / 2, y: thirdY(), w: len, h: w, rot: 0, fill: 'glass', color: col(), tex: tex(), seed: seed() });
    }
  }

  // Boxes: half of them sit flush against an edge.
  for (let i = 0; i < nBox; i++) {
    const h = range(rng, 0.16, 0.34);
    const w = h * range(rng, 0.8, 1.5);
    if (rng() < 0.5) {
      const side = pick(rng, ['left', 'right', 'bottom', 'top'] as const);
      const x = side === 'left' ? w / 2 - 0.02 : side === 'right' ? ar - w / 2 + 0.02 : thirdX();
      const y = side === 'bottom' ? h / 2 - 0.02 : side === 'top' ? 1 - h / 2 + 0.02 : thirdY();
      mid.push({ kind: 'rect', x, y, w, h, rot: 0, fill: 'glass', color: col(), tex: tex(), seed: seed() });
    } else {
      mid.push({ kind: 'rect', x: thirdX(), y: thirdY(), w, h, rot: rng() < 0.12 ? (rng() - 0.5) * 0.4 : 0, fill: 'glass', color: col(), tex: tex(), seed: seed() });
    }
  }

  // Exactly one triangle: in a corner with its right angle on the corner,
  // or an upright one standing on a third.
  {
    const s = range(rng, 0.3, 0.55);
    const color = col();
    let tri: ArtShape;
    if (!mirror && rng() < 0.5) {
      const left = rng() < 0.5, bottom = rng() < 0.5;
      const cx = left ? -0.03 : ar + 0.03, cy = bottom ? -0.03 : 1.03;
      const sx = left ? 1 : -1, sy = bottom ? 1 : -1;
      tri = { kind: 'tri', ax: cx, ay: cy, bx: cx + sx * s * 1.1, by: cy, cx, cy: cy + sy * s, fill: 'glass', color, tex: tex(), seed: seed() };
    } else {
      const cx = mirror ? ar / 2 : thirdX();
      const cy = thirdY();
      const up = rng() < 0.6;
      const dir = up ? 1 : -1;
      tri = { kind: 'tri', ax: cx - s / 2, ay: cy - dir * s * 0.29, bx: cx + s / 2, by: cy - dir * s * 0.29, cx, cy: cy + dir * s * 0.58, fill: 'glass', color, tex: tex(), seed: seed() };
    }
    (rng() < 0.4 ? front : mid).push(tri);
  }

  // Circles: one big, sometimes cut by an edge; small dots strung on a line.
  {
    const r = range(rng, 0.14, 0.26);
    let x = mirror ? ar / 2 : thirdX();
    let y = thirdY();
    if (!mirror && rng() < 0.35) {
      if (rng() < 0.5) x = rng() < 0.5 ? r * 0.55 : ar - r * 0.55;
      else y = rng() < 0.5 ? r * 0.55 : 1 - r * 0.55;
    }
    front.push({ kind: 'circle', x, y, r, fill: 'glass', color: col(), tex: tex(), seed: seed() });
    if (rng() < 0.3) over.push({ kind: 'ring', x: x + (rng() - 0.5) * r, y: y + (rng() - 0.5) * r, r: r * range(rng, 1.15, 1.5), t: 0.0025, color: pal.ink });
  }

  // Hairlines run edge to edge on the thirds; one may cut the corner.
  const lineXs: number[] = [];
  for (let i = 0; i < nLines; i++) {
    const roll = rng();
    const t = 0.0028;
    if (roll < 0.45) { const x = thirdX(); lineXs.push(x); over.push({ kind: 'line', x1: x, y1: -0.05, x2: x, y2: 1.05, t, color: pal.ink }); }
    else if (roll < 0.85) { const y = thirdY(); over.push({ kind: 'line', x1: -0.05, y1: y, x2: ar + 0.05, y2: y, t, color: pal.ink }); }
    else {
      const flip = rng() < 0.5;
      over.push({ kind: 'line', x1: flip ? ar * 0.15 : ar * 0.85, y1: -0.05, x2: flip ? ar * 0.6 : ar * 0.4, y2: 1.05, t, color: pal.ink });
    }
  }
  for (let i = 1; i < nCirc; i++) {
    const onLine = lineXs.length > 0 && rng() < 0.6;
    const x = onLine ? pick(rng, lineXs) : thirdX();
    const y = thirdY();
    const small = rng() < 0.7;
    front.push({ kind: 'circle', x, y, r: small ? range(rng, 0.018, 0.04) : range(rng, 0.06, 0.11), fill: small && rng() < 0.7 ? 'ink' : 'glass', color: col(), tex: tex(), seed: seed() });
  }

  // A striped panel, now and then, hugging a bar.
  if (rng() < 0.25) {
    mid.push({ kind: 'rect', x: thirdX(), y: thirdY(), w: range(rng, 0.08, 0.16), h: range(rng, 0.25, 0.5), rot: 0, fill: 'stripes', color: pal.ink, tex: 0, seed: seed() });
  }

  let shapes = [...back, ...mid, ...front, ...over];

  if (mirror) {
    const twins: ArtShape[] = [];
    for (const s of shapes) {
      const m = mirrorShape(s, ar);
      if (m) twins.push(m);
    }
    shapes = [...shapes, ...twins];
  }

  return { aspect: ar, palette: paletteKey, paper: pal.paper, ink: pal.ink, mirror, shapes };
}

function mirrorShape(s: ArtShape, ar: number): ArtShape | null {
  const mx = (x: number) => ar - x;
  const onAxis = (x: number) => Math.abs(x - ar / 2) < 0.01;
  switch (s.kind) {
    case 'rect': return onAxis(s.x) ? null : { ...s, x: mx(s.x), rot: -s.rot };
    case 'circle': return onAxis(s.x) ? null : { ...s, x: mx(s.x) };
    case 'ring': return onAxis(s.x) ? null : { ...s, x: mx(s.x) };
    case 'tri': return null;
    case 'line': return onAxis(s.x1) && onAxis(s.x2) ? null : { ...s, x1: mx(s.x1), x2: mx(s.x2) };
  }
}

/* Point-in-shape tests for the scorer (glass shapes only). */
function inside(s: ArtShape, px: number, py: number): boolean {
  switch (s.kind) {
    case 'rect': {
      const c = Math.cos(-s.rot), sn = Math.sin(-s.rot);
      const dx = px - s.x, dy = py - s.y;
      const qx = c * dx - sn * dy, qy = sn * dx + c * dy;
      return Math.abs(qx) <= s.w / 2 && Math.abs(qy) <= s.h / 2;
    }
    case 'circle': return Math.hypot(px - s.x, py - s.y) <= s.r;
    case 'tri': {
      const d1 = (px - s.bx) * (s.ay - s.by) - (s.ax - s.bx) * (py - s.by);
      const d2 = (px - s.cx) * (s.by - s.cy) - (s.bx - s.cx) * (py - s.cy);
      const d3 = (px - s.ax) * (s.cy - s.ay) - (s.cx - s.ax) * (py - s.ay);
      const neg = d1 < 0 || d2 < 0 || d3 < 0, pos = d1 > 0 || d2 > 0 || d3 > 0;
      return !(neg && pos);
    }
    default: return false;
  }
}

/*
 * The scorer: a third to a half of the paper painted, a little overlap so
 * colours mix but no triple stacks, the picture reaching the edges rather
 * than huddling in the middle, and the triangle not buried.
 */
function score(p: Omit<ArtPiece, 'seed' | 'score'>): number {
  const ar = p.aspect;
  const glass = p.shapes.filter(s => (s.kind === 'rect' || s.kind === 'circle' || s.kind === 'tri') && s.fill === 'glass');
  const tri = glass.find(s => s.kind === 'tri');
  const nx = 48, ny = Math.max(12, Math.round(48 / ar));
  let painted = 0, overlap = 0, triple = 0, triPts = 0, triBuried = 0;
  let minX = ar, maxX = 0, minY = 1, maxY = 0;
  const edge = { l: 0, r: 0, b: 0, t: 0 };
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const px = ((i + 0.5) / nx) * ar, py = (j + 0.5) / ny;
      let n = 0;
      for (const s of glass) if (inside(s, px, py)) n++;
      if (n > 0) {
        painted++;
        minX = Math.min(minX, px); maxX = Math.max(maxX, px);
        minY = Math.min(minY, py); maxY = Math.max(maxY, py);
        if (i === 0) edge.l++; if (i === nx - 1) edge.r++; if (j === 0) edge.b++; if (j === ny - 1) edge.t++;
      }
      if (n > 1) overlap++;
      if (n > 2) triple++;
      if (tri && inside(tri, px, py)) { triPts++; if (n > 2) triBuried++; }
    }
  }
  const total = nx * ny;
  const cov = painted / total;
  const ov = overlap / total;
  const tr = triple / total;
  const spreadX = painted ? (maxX - minX) / ar : 0;
  const spreadY = painted ? maxY - minY : 0;
  const edgesTouched = [edge.l, edge.r, edge.b, edge.t].filter(e => e > 0).length;
  const buried = triPts ? triBuried / triPts : 1;
  return -(
    Math.abs(cov - 0.4) * 3 +
    Math.max(0, 0.03 - ov) * 6 +
    Math.max(0, ov - 0.14) * 5 +
    tr * 14 +
    Math.max(0, 0.9 - spreadX) * 3 +
    Math.max(0, 0.9 - spreadY) * 3 +
    Math.max(0, 3 - edgesTouched) * 0.5 +
    buried * 1.5
  );
}

export function composeArt(options: ArtOptions): ArtPiece {
  const o = {
    aspect: options.aspect,
    palette: options.palette ?? 'auto',
    mirror: options.mirror ?? 'auto',
    bars: options.bars ?? -1,
    circles: options.circles ?? -1,
    boxes: options.boxes ?? -1,
    lines: options.lines ?? -1,
  };
  const base = hashSeed(options.seed);
  const drafts = Math.max(1, options.drafts ?? 8);
  let best: Omit<ArtPiece, 'seed' | 'score'> | null = null;
  let bestScore = -Infinity;
  for (let k = 0; k < drafts; k++) {
    const rng = mulberry32((base + k * 7919) >>> 0);
    const d = draft(rng, o);
    const sc = score(d);
    if (sc > bestScore) { bestScore = sc; best = d; }
  }
  return { seed: options.seed, score: bestScore, ...best! };
}
