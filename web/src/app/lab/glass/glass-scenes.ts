/*
 * What sits behind the glass. Each scene is a drawable the renderer uploads
 * once: a canvas we paint here, or an image from /public.
 */

import { StainedRenderer } from './stained-renderer';
import { DEFAULT_STAINED } from './stained-look';

export type SceneId = 'stained' | 'verse' | 'lights' | 'app';
export const SCENES: Record<SceneId, string> = {
  stained: 'Stained glass light',
  verse: 'A verse on the wall',
  lights: 'Soft lights',
  app: 'The app screenshot',
};

type Drawable = TexImageSource & { width: number; height: number };

function blob(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function paintVerse(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 1600; c.height = 900;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f1efe7';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.globalCompositeOperation = 'multiply';
  blob(ctx, 1250, 180, 700, 'rgba(255,196,120,0.85)');
  blob(ctx, 300, 760, 620, 'rgba(120,190,170,0.6)');
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#2b3a33';
  ctx.textBaseline = 'alphabetic';
  const family = 'Geist, "Geist Variable", ui-sans-serif, system-ui, sans-serif';
  ctx.font = `600 78px ${family}`;
  const lines = ['For God so loved the world', 'that he gave his one and only Son,', 'that whoever believes in him', 'shall not perish but have eternal life.'];
  lines.forEach((line, i) => ctx.fillText(line, 110, 320 + i * 110));
  ctx.font = `500 40px ${family}`;
  ctx.fillStyle = '#5a7266';
  ctx.fillText('John 3:16', 110, 800);
  return c;
}

function paintLights(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 1600; c.height = 900;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1a1c1a';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.globalCompositeOperation = 'lighter';
  blob(ctx, 1150, 260, 620, 'rgba(255,170,70,0.95)');
  blob(ctx, 420, 520, 540, 'rgba(70,170,130,0.8)');
  blob(ctx, 900, 760, 480, 'rgba(90,120,220,0.6)');
  blob(ctx, 200, 150, 300, 'rgba(255,255,255,0.35)');
  return c;
}

/*
 * Stained glass as the light behind the wall: the church-window shader with
 * the whole plane as glass, big pieces, a sunburst, rendered once.
 */
function paintStained(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 1600; c.height = 900;
  const r = new StainedRenderer(c, {
    ...DEFAULT_STAINED,
    form: 'fill', fit: 1, border: 0, pieces: 4, split: 0.1, warp: 0.15,
    motif: 'sunburst', motifSize: 0.9, lead: 0.7, texture: 0.3,
    hour: 13.5, cloud: 0.15, sun: 1.3, bloom: 0.4, animate: false,
  });
  r.resize(c.width, c.height);
  r.render(0);
  r.dispose();
  return c;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`could not load ${src}`));
    img.src = src;
  });
}

export async function loadScene(id: SceneId): Promise<Drawable> {
  if (id === 'app') return loadImage('/hero-preview/interface.webp');
  if (id === 'stained') return paintStained();
  try { await document.fonts.load('600 96px Geist'); } catch { /* system font then */ }
  return id === 'verse' ? paintVerse() : paintLights();
}
