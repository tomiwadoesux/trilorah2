import { useEffect, useRef } from 'react';
import { createDitherField, ditherNoise } from './ditherField';
import { colorOf, createDitherInteraction, dotLightOpacity, type DotColor, type DotPalette } from './ditherInteraction';
import { setDitherFps, subscribeDither } from './ditherClock';
import { DOT_LOOK, hexToRgb, type DotLook } from './dotLook';
import './dottedSurface.css';

setDitherFps(DOT_LOOK.fps);

/** Base pace of the cloud movement at speed 1: about 35 seconds per morph cycle. */
const RADIANS_PER_MS = .00018;
/** Drift at speed 1, in pixels per millisecond (6 px a second). */
const DRIFT_PX_PER_MS = .006;

/**
 * Decorative only: the containing surface keeps all its normal interactions.
 *
 * The surface says how bright its dots are with `--tri-dot-surface` (empty,
 * backdrop; anything else is a panel), and DOT_LOOK holds the strength for
 * each. A raw `--tri-dot-alpha` still wins when a surface sets one.
 */
export function DitheredPatches({ className = '', interactionParent = false, look = DOT_LOOK }: {
  className?: string;
  /** A backdrop is pointer-transparent; listen on the panel containing it. */
  interactionParent?: boolean;
  /** The dots lab passes a live look; the app always uses DOT_LOOK. */
  look?: DotLook;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const lookRef = useRef(look);
  const rebuildRef = useRef<(() => void) | undefined>(undefined);
  useEffect(() => {
    lookRef.current = look;
    setDitherFps(look.fps);
    rebuildRef.current?.();
  }, [look]);
  useEffect(() => {
    const canvas = ref.current;
    const surface = canvas?.parentElement;
    if (!canvas || !surface) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dots = document.createElement('canvas');
    const dotContext = dots.getContext('2d');
    const mask = document.createElement('canvas');
    const maskContext = mask.getContext('2d');
    if (!dotContext || !maskContext) return;
    const target = interactionParent ? surface.parentElement : surface;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const seed = Math.floor(Math.random() * 0x7fffffff);
    const phase = Math.random() * Math.PI * 2;
    // Used instead of look.direction when the look asks for a random drift.
    const randomAngle = Math.random() * Math.PI * 2;
    let field = createDitherField(0, 0, seed, lookRef.current);
    let width = 0, height = 0;
    let surfaceKind: 'empty' | 'backdrop' | 'panel' = 'panel';
    let alphaOverride: number | undefined;
    let palette: DotPalette = { green: [143, 211, 192], yellow: [228, 216, 122] };
    let pixels: ImageData | undefined;
    let visible = false;
    let unsubscribe: (() => void) | undefined;
    // Movement runs on its own clock so a speed change never jumps the clouds.
    let motionMs = 0;
    let lastPaint: number | undefined;
    const interaction = createDitherInteraction(() => lookRef.current.burst);
    const paint = (time: number) => {
      if (!width || !height || !pixels) return;
      const look = lookRef.current;
      // While a heart or flower plays, the rest of the dots can take its colour
      // and speed up, easing back as it finishes (the look's burst.dotsTint
      // and burst.dotsSpeed; the app leaves both off).
      const energy = interaction.burstEnergy(time);
      const pace = look.speed * (1 + (look.burst.dotsSpeed - 1) * energy);
      if (lastPaint !== undefined && !reduced.matches) motionMs += Math.min(200, Math.max(0, time - lastPaint)) * pace;
      lastPaint = time;
      const t = motionMs * RADIANS_PER_MS + phase;
      const ambientOpacity = alphaOverride ?? (surfaceKind === 'empty' ? look.emptyStrength
        : surfaceKind === 'backdrop' ? look.backdropStrength : look.panelStrength);
      const base = hexToRgb(look.color), tint = colorOf(look.burst.color), mixed = energy * look.burst.dotsTint;
      const dotRed = base[0] + (tint[0] - base[0]) * mixed;
      const dotGreen = base[1] + (tint[1] - base[1]) * mixed;
      const dotBlue = base[2] + (tint[2] - base[2]) * mixed;
      const shades = Math.max(1, Math.round(look.shades));
      let threshold0 = 1 - look.coverage;
      // Morph blends three cloud layouts; depth 1 is the original movement.
      const a = .5 + Math.sin(t) * .5 * look.depth;
      const b = (Math.cos(t * .73) + 1) * .5 * look.depth;
      if (look.motion === 'breathe') threshold0 -= look.swell * Math.sin(t);
      const angle = look.randomDirection ? randomAngle : look.direction * Math.PI / 180;
      const travel = motionMs * DRIFT_PX_PER_MS;
      const driftX = Math.cos(angle) * travel, driftY = Math.sin(angle) * travel;
      ctx.clearRect(0, 0, width, height);
      // Keep the growing red silhouettes visible over the green/yellow waves.
      const lights = interaction.sample(time).sort((a, b) =>
        Number(a.shape === 'heart' || a.shape === 'flower')
        - Number(b.shape === 'heart' || b.shape === 'flower'));
      const { values, cols, rows, step } = field;
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const offset = (row * cols + col) * 4;
          const x = (col + .5) * step, y = (row + .5) * step;
          let value: number;
          if (look.motion === 'drift') {
            value = ditherNoise(x - driftX, y - driftY, field.scale, field.seed, look.roughness);
          } else if (look.motion === 'breathe') {
            value = values[offset];
          } else {
            value = values[offset] * (1 - a) + values[offset + 1] * a;
            value = value * (1 - b * .45) + values[offset + 2] * b * .45;
          }
          const strength = Math.max(0, Math.min(1, (value - threshold0) * look.crispness)) * values[offset + 3];
          // Ordered dithering along the soft contours, with no random flicker.
          const threshold = ((col % 2) * 2 + ((row + col) % 2)) / 4;
          const bucket = Math.min(shades - 1, Math.floor(strength * shades - threshold));
          let alpha = bucket < 0 ? 0 : (bucket + 1) * ambientOpacity / shades;
          let red = dotRed, green = dotGreen, blue = dotBlue;
          for (const light of lights) {
            const glow = dotLightOpacity(light, x, y) * Math.max(0, values[offset + 3]);
            if (glow <= 0) continue;
            // Light laid over the dot. `tint` above 1 lets a ripple's colour
            // win over a lit dot's white without making it any brighter.
            const next = alpha + glow * (1 - alpha);
            const share = Math.min(1, glow / next * (light.tint ?? 1));
            red += (light.color[0] - red) * share;
            green += (light.color[1] - green) * share;
            blue += (light.color[2] - blue) * share;
            alpha = next;
          }
          pixels.data[offset] = red;
          pixels.data[offset + 1] = green;
          pixels.data[offset + 2] = blue;
          pixels.data[offset + 3] = alpha * 255;
        }
      }
      // Only the tiny, one-pixel-per-dot color mask changes. Reuse the dot bitmap;
      // two image composites replace thousands of per-frame vector paths.
      maskContext.putImageData(pixels, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(mask, 0, 0, cols * step, rows * step);
      ctx.globalCompositeOperation = 'destination-in';
      ctx.drawImage(dots, 0, 0, width, height);
      ctx.globalCompositeOperation = 'source-over';
    };
    const sync = () => {
      const active = visible && !document.hidden && !reduced.matches && width > 0 && height > 0;
      if (active && !unsubscribe) unsubscribe = subscribeDither(paint);
      if (!active && unsubscribe) { unsubscribe(); unsubscribe = undefined; }
      if (!visible || document.hidden || reduced.matches) interaction.clear();
      if (visible && !document.hidden) paint(performance.now());
    };
    const resize = () => {
      const look = lookRef.current;
      const style = getComputedStyle(canvas);
      const kind = style.getPropertyValue('--tri-dot-surface').trim();
      surfaceKind = kind === 'empty' || kind === 'backdrop' ? kind : 'panel';
      const opacity = Number.parseFloat(style.getPropertyValue('--tri-dot-alpha'));
      alphaOverride = Number.isFinite(opacity) ? Math.max(0, Math.min(1, opacity)) : undefined;
      const color = (name: string, fallback: DotColor): DotColor => {
        const parts = style.getPropertyValue(name).trim().split(/\s+/).map(Number);
        return parts.length === 3 && parts.every(Number.isFinite) ? parts as [number, number, number] : fallback;
      };
      palette = { green: color('--tri-go-2', [143, 211, 192]), yellow: color('--tri-caution-2', [228, 216, 122]) };
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      // Cap raster memory too: one CSS pixel is enough for a faint texture.
      const scale = Math.min(1, Math.sqrt(360_000 / Math.max(1, width * height)));
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      field = createDitherField(width, height, seed, look);
      dots.width = canvas.width;
      dots.height = canvas.height;
      dotContext.setTransform(scale, 0, 0, scale, 0, 0);
      dotContext.fillStyle = '#ffffff';
      dotContext.beginPath();
      const radius = look.dotSize / 2;
      for (let row = 0; row < field.rows; row++) {
        for (let col = 0; col < field.cols; col++) {
          const x = (col + .5) * field.step, y = (row + .5) * field.step;
          dotContext.moveTo(x + radius, y);
          dotContext.arc(x, y, radius, 0, Math.PI * 2);
        }
      }
      dotContext.fill();
      mask.width = field.cols;
      mask.height = field.rows;
      pixels = field.cols && field.rows ? maskContext.createImageData(field.cols, field.rows) : undefined;
      sync();
    };
    rebuildRef.current = resize;
    const pointAt = (event: PointerEvent) => {
      if (!width || !height) return;
      const rect = canvas.getBoundingClientRect();
      const x = (event.clientX - rect.left) * width / rect.width;
      const y = (event.clientY - rect.top) * height / rect.height;
      if (x < 0 || y < 0 || x > width || y > height) return;
      return { x, y };
    };
    const press = (event: PointerEvent) => {
      if (event.button !== 0 || reduced.matches || !visible || document.hidden) return;
      const point = pointAt(event);
      if (point) interaction.press(point.x, point.y, performance.now(), palette);
    };
    const intersection = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); });
    const observer = new ResizeObserver(resize);
    intersection.observe(canvas);
    observer.observe(canvas);
    reduced.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    target?.addEventListener('pointerdown', press, { passive: true, capture: true });
    resize();
    return () => {
      rebuildRef.current = undefined;
      unsubscribe?.();
      observer.disconnect();
      intersection.disconnect();
      reduced.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
      target?.removeEventListener('pointerdown', press, true);
    };
  }, [interactionParent]);
  return <canvas ref={ref} aria-hidden="true" className={`tri-dither-patches ${className}`} />;
}
