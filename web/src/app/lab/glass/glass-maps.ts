/*
 * The relief of one glass block, baked on the CPU into a small texture atlas:
 * four layers (prism grid, diamond, plain, wave), each one cell, RGB = normal,
 * A = height. The shader picks a layer per block. Mipmaps give the "sample the
 * normal map at mip 2" softening for free.
 *
 * Mirrors the Substance graph in the article: grout recess, bevelled border
 * plateau, a crevice around the inner mask, the design in the centre, and a
 * little noise because no glass is perfectly smooth.
 */

export const LAYER_COUNT = 4;
export const LAYER = { prism: 0, diamond: 1, plain: 2, wave: 3 } as const;

export type ReliefParams = {
  size: number;      // texels per cell edge
  grout: number;     // half grout width, cell units
  border: number;    // plain border width, cell units
  heightAmp: number; // relief depth as a fraction of the cell
  noise: number;
};

function fract(x: number) { return x - Math.floor(x); }
function clamp01(x: number) { return x < 0 ? 0 : x > 1 ? 1 : x; }
function smoothstep(a: number, b: number, x: number) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
function mix(a: number, b: number, t: number) { return a + (b - a) * t; }

function hash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function vnoise(x: number, y: number) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return mix(mix(a, b, ux), mix(c, d, ux), uy);
}

/* The four designs, on the inner square (0..1). Return 0..1. */
function design(layer: number, x: number, y: number): number {
  switch (layer) {
    case LAYER.prism: {
      const k = 5;
      const fx = fract(x * k) - 0.5, fy = fract(y * k) - 0.5;
      return clamp01(1 - 2 * Math.max(Math.abs(fx), Math.abs(fy)));
    }
    case LAYER.diamond: {
      const k = 3, s = Math.SQRT1_2;
      const qx = (x - y) * s * k, qy = (x + y) * s * k;
      const fx = fract(qx) - 0.5, fy = fract(qy) - 0.5;
      return clamp01(1 - 1.6 * (Math.abs(fx) + Math.abs(fy)));
    }
    case LAYER.wave: {
      const w = Math.cos(y * Math.PI * 2 * 5 + 0.6 * Math.sin(x * Math.PI * 2 * 1.5));
      return 0.5 + 0.5 * w;
    }
    default: {
      const dx = x - 0.5, dy = y - 0.5;
      return 0.3 + 0.5 * clamp01(1 - 1.6 * (dx * dx + dy * dy));
    }
  }
}

function cellHeight(layer: number, px: number, py: number, p: ReliefParams): number {
  const e = Math.min(px, 1 - px, py, 1 - py);
  const g = p.grout;
  const bevel = 0.07;
  const bw = g + p.border;
  const crevice = 0.04;

  // Grout floor, then the bevel up to the border plateau.
  const up = smoothstep(g, g + bevel, e);
  // Inner design, remapped onto the inner square.
  const ix = clamp01((px - bw) / (1 - 2 * bw));
  const iy = clamp01((py - bw) / (1 - 2 * bw));
  const designH = 0.7 + 0.22 * design(layer, ix, iy);
  const s = smoothstep(bw - crevice, bw + crevice, e);
  let h = mix(0.86, designH, s);
  // A soft crevice between border and design.
  const dc = (e - bw) / crevice;
  h -= 0.03 * Math.exp(-dc * dc);
  h = mix(0.04, h, up);
  // Imperfections: broad waviness plus fine grain.
  h += p.noise * (0.035 * (vnoise(px * 6 + layer * 9, py * 6) - 0.5) + 0.012 * (vnoise(px * 40, py * 40 + layer * 3) - 0.5));
  return h;
}

export function buildReliefAtlas(p: ReliefParams): Uint8Array {
  const n = p.size;
  const out = new Uint8Array(n * n * 4 * LAYER_COUNT);
  const heights = new Float32Array(n * n);
  // Slope of a unit step in height, per texel, scaled by the physical relief depth.
  const slopeScale = p.heightAmp * n;

  for (let layer = 0; layer < LAYER_COUNT; layer++) {
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        heights[y * n + x] = cellHeight(layer, (x + 0.5) / n, (y + 0.5) / n, p);
      }
    }
    const base = layer * n * n * 4;
    for (let y = 0; y < n; y++) {
      const y0 = Math.max(0, y - 1), y1 = Math.min(n - 1, y + 1);
      for (let x = 0; x < n; x++) {
        const x0 = Math.max(0, x - 1), x1 = Math.min(n - 1, x + 1);
        const dhdx = (heights[y * n + x1] - heights[y * n + x0]) * 0.5 * slopeScale;
        const dhdy = (heights[y1 * n + x] - heights[y0 * n + x]) * 0.5 * slopeScale;
        const inv = 1 / Math.hypot(dhdx, dhdy, 1);
        const nx = -dhdx * inv, ny = -dhdy * inv, nz = inv;
        const i = base + (y * n + x) * 4;
        out[i] = Math.round((nx * 0.5 + 0.5) * 255);
        out[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        out[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
        out[i + 3] = Math.round(clamp01(heights[y * n + x]) * 255);
      }
    }
  }
  return out;
}
