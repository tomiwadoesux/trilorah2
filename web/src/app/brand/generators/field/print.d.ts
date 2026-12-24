// Public interface of the original, framework-independent print renderer.
export type Orientation = 'portrait' | 'landscape';
export type Recipe = {
  orientation: Orientation;
  layout: string;
  seed: number;
  count: number;
  brand: boolean;
  variant: number;
  path: string;
  axis: string;
  variation: number;
  dots: string;
  pitch: number;
  dual: boolean;
  colour: boolean;
  texture: string;
};
export type Layer = 'all' | 'geometry' | 'pigment' | 'dots';
export type Motif = {
  id: string;
  name: string;
  box: [number, number, number, number];
  body: string;
  thumbnail: string;
  site: (end: boolean, station: number) => number[];
  layered?: boolean;
  quiet?: boolean;
  avoid?: string[];
};
export const Motifs: { family: (prefix: string) => Motif[]; byId: Record<string, Motif> };
export const Layouts: Record<string, { name: string }>;
export const ShapePair: {
  label: (variation: number) => string;
  randomizer: (random?: () => number) => (recipe: Recipe, scope?: 'pattern' | 'pair' | 'linework' | 'all') => Recipe;
};
export type PrintInks = Record<'paper' | 'ink' | 'body' | 'edge' | 'peak' | 'haze' | 'white' | 'black', number[]> & { brand?: boolean };
export const Field: {
  palette: (seed: number, brand?: boolean) => PrintInks;
  css: (rgb: number[]) => string;
};
export const Still: {
  initial: () => Recipe;
  clean: (recipe: Partial<Recipe>) => Recipe;
  canvas: (width: number, height: number) => HTMLCanvasElement;
  renderer: (makeCanvas: typeof Still.canvas, inks?: PrintInks) => (recipe: Recipe, scale?: number) => string;
  isolate: (recipe: Recipe, view: Layer) => Recipe;
};
