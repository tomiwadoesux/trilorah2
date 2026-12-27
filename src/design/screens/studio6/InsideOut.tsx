import { useEffect, useRef } from 'react';

/*
 * TRIAL (owner, 2026-12-26): what sits behind the live picture is the picture
 * itself turned inside out, not a blurred enlargement of it. It starts at the
 * picture's own edge, so the two join, and runs outward to the picture's
 * middle at the edge of the panel.
 *
 * Drawn as nested rectangles, largest first: each one is a slightly bigger cut
 * of the picture laid in a slightly smaller frame, so only its rim stays
 * visible. Plain drawImage rather than a shader because it also works on
 * pictures the page may not read back (imported files, the packaged app), and
 * it is drawn once per picture and size — nothing runs while it is on screen.
 *
 * Parked on 26 Dec 2026 (owner: "remove it, it should be the screen enlarged
 * for now"): `localStorage.setItem('tri.backdrop', 'inside-out')` and reload
 * to see it.
 */
export function wantsInsideOut(): boolean {
  try { return window.localStorage.getItem('tri.backdrop') === 'inside-out'; } catch { return false; }
}

/** The slide scales a softened background up a touch (design/screens/slide.tsx);
 *  the same here, or the two would not meet. */
const SOFTENED_SCALE = 1.04;

export function InsideOut({ src, dimness, softened }: { src: string; dimness: number; softened: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const panel = canvas?.closest<HTMLElement>('.monitor');
    const picture = panel?.querySelector<HTMLElement>('.glass');
    if (!canvas || !panel || !picture) return;
    const image = new Image();
    let frame = 0;

    const draw = () => {
      frame = 0;
      const context = canvas.getContext('2d');
      const outer = panel.getBoundingClientRect();
      const inner = picture.getBoundingClientRect();
      if (!context || !image.naturalWidth || !outer.width || !inner.width) return;
      const ratio = window.devicePixelRatio || 1;
      const width = (canvas.width = Math.round(outer.width * ratio));
      const height = (canvas.height = Math.round(outer.height * ratio));

      /* The picture as its box shows it (object-fit: cover), at that size. */
      const w = Math.round(inner.width * ratio);
      const h = Math.round(inner.height * ratio);
      const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight) * (softened ? SOFTENED_SCALE : 1);
      const shown = document.createElement('canvas');
      shown.width = w;
      shown.height = h;
      const sw = image.naturalWidth * scale;
      const sh = image.naturalHeight * scale;
      shown.getContext('2d')?.drawImage(image, (w - sw) / 2, (h - sh) / 2, sw, sh);

      const left = (inner.left - outer.left) * ratio;
      const top = (inner.top - outer.top) * ratio;
      const right = width - left - w;
      const bottom = height - top - h;
      const steps = Math.ceil(Math.max(left, top, right, bottom));
      for (let i = steps; i >= 0; i--) {
        const out = i / steps;
        const cut = Math.max(1 - out, 1 / w);
        context.drawImage(
          shown,
          (w * (1 - cut)) / 2, (h * (1 - cut)) / 2, w * cut, h * cut,
          left * (1 - out), top * (1 - out), w + (left + right) * out, h + (top + bottom) * out,
        );
      }
      context.fillStyle = `rgb(0 0 0 / ${dimness / 100})`;
      context.fillRect(0, 0, width, height);
    };
    const ask = () => { if (!frame) frame = requestAnimationFrame(draw); };

    image.onload = ask;
    image.src = src;
    const watcher = new ResizeObserver(ask);
    watcher.observe(panel);
    watcher.observe(picture);
    return () => {
      image.onload = null;
      watcher.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [src, dimness, softened]);

  return <canvas ref={ref} className="inside-out" />;
}
