'use client';

/*
 * The glass-block wall as a React component. Fills its parent, redraws only
 * while the view is still settling after a pointer move or scroll, and
 * renders once and stays still under prefers-reduced-motion.
 */

import { useEffect, useRef } from 'react';
import { GlassRenderer } from './glass-renderer';
import { DEFAULT_LOOK, type GlassLook } from './glass-look';
import { loadScene, type SceneId } from './glass-scenes';

export type GlassHandle = { renderer: GlassRenderer | null };

export function GlassBlock({
  look = DEFAULT_LOOK,
  scene = 'verse',
  handle,
  className,
  initialTilt,
}: {
  look?: GlassLook;
  scene?: SceneId;
  handle?: GlassHandle;
  className?: string;
  /** A fixed starting view, in pointer units (-1..1); used by screenshots. */
  initialTilt?: { x: number; y: number };
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<GlassRenderer | null>(null);
  const lookRef = useRef(look);
  lookRef.current = look;
  const requestRef = useRef<() => void>(() => {});

  // Context, size and the tilt loop live for the component's whole life.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let renderer: GlassRenderer;
    try {
      renderer = new GlassRenderer(canvas, lookRef.current);
    } catch (error) {
      console.warn('[glass] no WebGL2:', error);
      return;
    }
    rendererRef.current = renderer;
    if (handle) handle.renderer = renderer;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const dpr = Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2);

    const target = { x: 0, y: 0 };
    const pointer = { x: initialTilt?.x ?? 0, y: initialTilt?.y ?? 0 };
    renderer.tilt = { x: pointer.x * lookRef.current.tiltMax, y: pointer.y * lookRef.current.tiltMax };
    let frame = 0;
    let dirty = true;

    const tick = () => {
      frame = 0;
      const L = lookRef.current;
      const scroll = reduced ? 0 : -(window.scrollY / 1000) * L.scrollTilt;
      target.x = pointer.x * L.tiltMax;
      target.y = pointer.y * L.tiltMax + scroll;
      const t = renderer.tilt;
      const dx = target.x - t.x, dy = target.y - t.y;
      t.x += dx * 0.12;
      t.y += dy * 0.12;
      renderer.render();
      const settled = Math.abs(dx) < 2e-4 && Math.abs(dy) < 2e-4;
      if (settled) { t.x = target.x; t.y = target.y; }
      if (!settled || dirty) { dirty = false; frame = requestAnimationFrame(tick); }
    };
    const request = () => { dirty = true; if (!frame) frame = requestAnimationFrame(tick); };
    requestRef.current = request;

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      renderer.resize(r.width * dpr, r.height * dpr);
      request();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    const onMove = (event: PointerEvent) => {
      pointer.x = (event.clientX / window.innerWidth - 0.5) * 2;
      pointer.y = -(event.clientY / window.innerHeight - 0.5) * 2;
      request();
    };
    const onLeave = () => { pointer.x = 0; pointer.y = 0; request(); };
    if (!reduced) {
      window.addEventListener('pointermove', onMove, { passive: true });
      document.addEventListener('pointerleave', onLeave);
      window.addEventListener('scroll', request, { passive: true });
    }

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('scroll', request);
      renderer.dispose();
      rendererRef.current = null;
      if (handle) handle.renderer = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    rendererRef.current?.setLook(look);
    requestRef.current();
  }, [look]);

  useEffect(() => {
    let live = true;
    loadScene(scene).then(drawable => {
      if (!live || !rendererRef.current) return;
      rendererRef.current.setScene(drawable);
      requestRef.current();
    }).catch(error => console.warn('[glass] scene failed:', error));
    return () => { live = false; };
  }, [scene]);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
