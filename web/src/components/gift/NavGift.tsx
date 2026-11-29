'use client';

/*
 * The nav's little gift: the 3D cartoon gift at icon size, with the flat SVG
 * standing in until the first 3D frame is drawn.
 *
 * three.js (~130 KB compressed) and the model (~50–90 KB) only load once the
 * gift is actually on screen. Pages pay nothing for it up front, and a copy
 * that is hidden (the mobile menu on desktop, the desktop link on phones)
 * never starts at all.
 */

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { GiftRect } from './Gift3D';

const Gift3D = dynamic(() => import('./Gift3D').then(m => m.Gift3D), { ssr: false });

const centred: CSSProperties = { position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' };

function GiftSvg({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M11 8H4a1 1 0 0 0-1 1v3h8V8Zm2 0h7a1 1 0 0 1 1 1v3h-8V8ZM5 13h6v8H6a1 1 0 0 1-1-1v-7Zm8 0h6v7a1 1 0 0 1-1 1h-5v-8Z" />
      <path fillRule="evenodd" d="M7.5 2a3.5 3.5 0 0 0 0 7H12V7.5l-2.3-4A3.5 3.5 0 0 0 7.5 2Zm0 2a1.5 1.5 0 0 0 0 3h2.3L8.1 4.1a1.5 1.5 0 0 0-.6-.1ZM16.5 2a3.5 3.5 0 0 1 0 7H12V7.5l2.3-4A3.5 3.5 0 0 1 16.5 2Zm0 2a1.5 1.5 0 0 1 0 3h-2.3l1.7-2.9a1.5 1.5 0 0 1 .6-.1Z" />
    </svg>
  );
}

/**
 * Lays out like any icon: a `box`-sized square in the text flow. The 3D canvas
 * (`canvas` px, bigger, because it also holds the floor shadow) sits on top,
 * placed and scaled so the gift itself fills the box exactly; the shadow spills
 * outside it without taking layout space or catching clicks.
 *
 * @param box     the icon slot in CSS px (match the text's line height).
 * @param canvas  the 3D canvas in CSS px, gift plus shadow.
 */
export function NavGift({ box = 20, canvas = 34 }: { box?: number; canvas?: number }) {
  const slot = useRef<HTMLSpanElement>(null);
  const [wanted, setWanted] = useState(false);
  const [ready, setReady] = useState(false);
  const [rect, setRect] = useState<GiftRect>();
  const [ink, setInk] = useState<string>();
  const onReady = useCallback(() => setReady(true), []);

  // The cast shadow is drawn in the link's own text colour, so it shows on the
  // dark nav and the light one. Read on mount, and after the page's data-theme
  // flips (once the 180 ms colour fade is done). Not on hover: the shadow stays put.
  useLayoutEffect(() => {
    const el = slot.current;
    if (!el) return;
    const read = () => setInk(getComputedStyle(el).color);
    read();
    let timer = 0;
    const themed = el.closest('[data-theme]');
    const flips = new MutationObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(read, 250);
    });
    if (themed) flips.observe(themed, { attributes: true, attributeFilter: ['data-theme'] });
    return () => {
      window.clearTimeout(timer);
      flips.disconnect();
    };
  }, []);

  useEffect(() => {
    const el = slot.current;
    if (!el || wanted) return;
    const watcher = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setWanted(true);
        watcher.disconnect();
      }
    });
    watcher.observe(el);
    return () => watcher.disconnect();
  }, [wanted]);

  // Scale so the gift's larger side is exactly `box`, and centre it in the slot.
  let placed: CSSProperties | undefined;
  if (rect) {
    const scale = box / Math.max(rect.width, rect.height);
    const x = box / 2 - scale * (rect.left + rect.width / 2);
    const y = box / 2 - scale * (rect.top + rect.height / 2);
    placed = { transform: `translate(${x}px, ${y}px) scale(${scale})` };
  }
  const shown = ready && !!rect;

  return (
    <span
      ref={slot}
      aria-hidden="true"
      style={{ position: 'relative', display: 'inline-block', flexShrink: 0, width: box, height: box }}
    >
      {!shown && (
        <span style={centred}>
          <GiftSvg size={Math.round(box * 0.8)} />
        </span>
      )}
      {wanted && (
        <span
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: canvas,
            height: canvas,
            transformOrigin: '0 0',
            pointerEvents: 'none',
            opacity: shown ? 1 : 0,
            ...placed,
          }}
        >
          <Gift3D size={canvas} look="icon" shadowInk={ink} onLayout={setRect} onReady={onReady} />
        </span>
      )}
    </span>
  );
}
