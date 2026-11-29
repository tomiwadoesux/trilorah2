'use client';

/*
 * The stained-glass window as a React component. Fills its parent. Clouds
 * drift only while the canvas is on screen and the look asks for it; reduced
 * motion holds one frame.
 */

import { useEffect, useRef } from 'react';
import { StainedRenderer } from './stained-renderer';
import { DEFAULT_STAINED, type StainedLook } from './stained-look';

export function StainedGlass({ look = DEFAULT_STAINED, className }: { look?: StainedLook; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<StainedRenderer | null>(null);
  const lookRef = useRef(look);
  lookRef.current = look;
  const requestRef = useRef<() => void>(() => {});

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let renderer: StainedRenderer;
    try {
      renderer = new StainedRenderer(canvas, lookRef.current);
    } catch (error) {
      console.warn('[stained] no WebGL2:', error);
      return;
    }
    rendererRef.current = renderer;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const dpr = Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2);

    let frame = 0;
    let visible = true;
    const t0 = performance.now();
    const tick = () => {
      frame = 0;
      renderer.look = lookRef.current;
      renderer.render((performance.now() - t0) / 1000);
      const drifting = lookRef.current.animate && !reduced && visible;
      if (drifting) frame = requestAnimationFrame(tick);
    };
    const request = () => { if (!frame) frame = requestAnimationFrame(tick); };
    requestRef.current = request;

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      renderer.resize(r.width * dpr, r.height * dpr);
      request();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();
    const io = new IntersectionObserver(entries => {
      visible = entries.some(e => e.isIntersecting);
      if (visible) request();
    });
    io.observe(canvas);

    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      io.disconnect();
      renderer.dispose();
      rendererRef.current = null;
    };
  }, []);

  useEffect(() => { requestRef.current(); }, [look]);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
