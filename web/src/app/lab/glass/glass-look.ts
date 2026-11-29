/*
 * Every knob of the glass block, with the defaults the lab opens on.
 * The dev panel is built from CONTROLS, so a knob added here shows up there.
 */

export type GlassLook = {
  // The wall
  cols: number;           // blocks across; rows follow the stage's aspect
  grout: number;          // half the grout width, in cell units
  border: number;         // plain border inside each block, in cell units
  heightAmp: number;      // relief depth as a fraction of a cell (shapes the normals)
  plainShare: number;     // 0..1 share of blocks left plain (no pattern)
  seed: number;
  // Looking through it
  tiltMax: number;        // how far the pointer tilts the view (tan of the angle)
  scrollTilt: number;     // extra vertical tilt per 1000px of scroll
  persp: number;          // how much the view direction changes across the plane
  distortion: number;     // how strongly the relief bends the view
  parallax: number;       // bump-offset strength on the relief itself
  normalBlur: number;     // mip bias on the relief normals (softens plastic sharpness)
  blockDepth: number;     // depth of the hollow inside a block, in cell units
  roomDepth: number;      // how far behind the wall the scene sits, in cell units
  backDistortion: number; // second refraction on the scene, through the block's back face
  // Light
  wallTint: string;
  brightness: number;     // how strongly the blurred scene lights the inside walls
  lightThrough: number;   // 0 = plain walls, 1 = walls fully coloured by the scene
  envBlur: number;        // mip level of the blurred scene
  glassTint: string;
  tintAmount: number;
  groutColor: string;
  spec: number;
  shininess: number;
  fresnel: number;
  lightX: number;
  lightY: number;
  slant: number;          // per-block random tilt
  noise: number;          // surface imperfection
  colour: string;         // 'clear' or a stained-glass palette key
  colourAmount: number;   // how strongly each block takes its pane colour
};

export const DEFAULT_LOOK: GlassLook = {
  cols: 8,
  grout: 0.035,
  border: 0.16,
  heightAmp: 0.07,
  plainShare: 0.35,
  seed: 3,

  tiltMax: 0.16,
  scrollTilt: 0.12,
  persp: 0.22,
  distortion: 0.22,
  parallax: 0.05,
  normalBlur: 1.5,
  blockDepth: 0.7,
  roomDepth: 3.0,
  backDistortion: 0.07,

  wallTint: '#d9d6cc',
  brightness: 1.25,
  lightThrough: 0.75,
  envBlur: 6,
  glassTint: '#cfe3d8',
  tintAmount: 0.14,
  groutColor: '#b9b5a8',
  spec: 0.35,
  shininess: 60,
  fresnel: 0.06,
  lightX: -0.5,
  lightY: 0.8,
  slant: 0.03,
  noise: 0.6,
  colour: 'clear',
  colourAmount: 0.7,
};

type Num = { key: keyof GlassLook; min: number; max: number; step?: number; color?: false };
type Col = { key: keyof GlassLook; color: true };
type Opt = { key: keyof GlassLook; options: string[] };
export type LookControl = Num | Col | Opt;

export const CONTROLS: Record<string, { title: string; fields: LookControl[] }> = {
  wall: {
    title: 'The wall',
    fields: [
      { key: 'cols', min: 3, max: 16, step: 1 },
      { key: 'grout', min: 0, max: 0.08, step: 0.001 },
      { key: 'border', min: 0.05, max: 0.3, step: 0.005 },
      { key: 'heightAmp', min: 0, max: 0.2, step: 0.005 },
      { key: 'plainShare', min: 0, max: 1, step: 0.05 },
      { key: 'seed', min: 0, max: 40, step: 1 },
    ],
  },
  view: {
    title: 'Looking through',
    fields: [
      { key: 'tiltMax', min: 0, max: 0.5, step: 0.01 },
      { key: 'scrollTilt', min: 0, max: 0.5, step: 0.01 },
      { key: 'persp', min: 0, max: 0.6, step: 0.01 },
      { key: 'distortion', min: 0, max: 1, step: 0.01 },
      { key: 'parallax', min: 0, max: 0.15, step: 0.005 },
      { key: 'normalBlur', min: 0, max: 4, step: 0.25 },
      { key: 'blockDepth', min: 0.1, max: 2, step: 0.05 },
      { key: 'roomDepth', min: 0, max: 10, step: 0.1 },
      { key: 'backDistortion', min: 0, max: 0.5, step: 0.01 },
    ],
  },
  colour: {
    title: 'Coloured glass',
    fields: [
      { key: 'colour', options: ['clear', 'chartres', 'vespers', 'tiffany', 'grisaille', 'trilorah'] },
      { key: 'colourAmount', min: 0, max: 1, step: 0.05 },
    ],
  },
  light: {
    title: 'Light',
    fields: [
      { key: 'wallTint', color: true },
      { key: 'brightness', min: 0, max: 3, step: 0.05 },
      { key: 'lightThrough', min: 0, max: 1, step: 0.05 },
      { key: 'envBlur', min: 0, max: 9, step: 0.5 },
      { key: 'glassTint', color: true },
      { key: 'tintAmount', min: 0, max: 1, step: 0.01 },
      { key: 'groutColor', color: true },
      { key: 'spec', min: 0, max: 1.5, step: 0.05 },
      { key: 'shininess', min: 4, max: 200, step: 1 },
      { key: 'fresnel', min: 0, max: 0.4, step: 0.01 },
      { key: 'lightX', min: -1, max: 1, step: 0.05 },
      { key: 'lightY', min: -1, max: 1, step: 0.05 },
      { key: 'slant', min: 0, max: 0.15, step: 0.005 },
      { key: 'noise', min: 0, max: 2, step: 0.05 },
    ],
  },
};

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
