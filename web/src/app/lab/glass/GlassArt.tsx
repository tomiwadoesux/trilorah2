'use client';

/*
 * Glass art as a React component, for the lab and for blog covers:
 *
 *   <GlassArt seed={post.slug} aspect={16 / 9} palette="bauhaus" />
 *
 * The seed decides the whole picture, so the same slug always gives the
 * same cover. Pass a `piece` instead to render a saved composition exactly.
 * With a photoSeed and photoAmount, a seeded random photo (800px WebP from
 * picsum.photos; only the seed text leaves the browser) washes in behind
 * the shapes like a print under the glass.
 * Clouds drift only while on screen; reduced motion holds one frame.
 */

import { useEffect, useMemo, useRef } from 'react';
import { ArtRenderer } from './art-renderer';
import { composeArt, type ArtOptions, type ArtPiece } from './art-compose';
import { DEFAULT_ART_LOOK, type ArtLook } from './art-look';

export type GlassArtHandle = { toPng(): Promise<Blob | null>; piece: ArtPiece | null };

export function GlassArt({
  seed = 'trilorah',
  aspect = 16 / 9,
  palette,
  mirror,
  piece: givenPiece,
  look = DEFAULT_ART_LOOK,
  options,
  photoSeed,
  photoAmount = 0,
  className,
  handle,
}: {
  seed?: string;
  aspect?: number;
  palette?: string;
  mirror?: ArtOptions['mirror'];
  piece?: ArtPiece;
  look?: ArtLook;
  options?: Partial<ArtOptions>;
  /** Seed for the photo behind the art; picks one of ~1000 picsum photos. */
  photoSeed?: string;
  /** 0 = no photo; around 0.2 is a quiet wash behind the panes. */
  photoAmount?: number;
  className?: string;
  handle?: GlassArtHandle;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<ArtRenderer | null>(null);
  const requestRef = useRef<() => void>(() => {});
  const lookRef = useRef(look);
  lookRef.current = look;

  const piece = useMemo(
    () => givenPiece ?? composeArt({ seed, aspect, palette, mirror, ...options }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [givenPiece, seed, aspect, palette, mirror, JSON.stringify(options ?? {})],
  );
  const pieceRef = useRef(piece);
  pieceRef.current = piece;
  if (handle) handle.piece = piece;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let renderer: ArtRenderer;
    try {
      renderer = new ArtRenderer(canvas, pieceRef.current, lookRef.current);
    } catch (error) {
      console.warn('[glass-art] no WebGL2:', error);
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
      if (lookRef.current.animate && !reduced && visible) frame = requestAnimationFrame(tick);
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

    if (handle) {
      handle.toPng = () => new Promise(resolve => {
        renderer.look = lookRef.current;
        renderer.render((performance.now() - t0) / 1000);
        canvas.toBlob(resolve, 'image/png');
      });
    }

    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      io.disconnect();
      renderer.dispose();
      rendererRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    rendererRef.current?.setPiece(piece);
    requestRef.current();
  }, [piece]);

  // The photo behind the art: 800px WebP, cover-cropped to the format.
  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    renderer.photoAmt = photoAmount;
    if (!photoSeed || photoAmount <= 0) { requestRef.current(); return; }
    let live = true;
    const h = Math.round(800 / Math.max(piece.aspect, 0.1));
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!live || !rendererRef.current) return;
      rendererRef.current.setPhoto(img);
      requestRef.current();
    };
    img.onerror = () => console.warn('[glass-art] photo failed to load');
    img.src = `https://picsum.photos/seed/${encodeURIComponent(photoSeed)}/800/${h}.webp`;
    return () => { live = false; };
  }, [photoSeed, photoAmount, piece.aspect]);

  useEffect(() => { requestRef.current(); }, [look]);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
