'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createInsideOut, type Fold } from './inside-out-renderer';
import './inside-out.css';

const PICTURES = [
  { name: 'Test card', src: '/lab/inside-out/card.svg' },
  { name: 'Valley', src: '/lab/inside-out/valley.jpg' },
  { name: 'Bay', src: '/lab/inside-out/bay.jpg' },
  { name: 'Waterfall', src: '/lab/inside-out/waterfall.jpg' },
  { name: 'Mountains', src: '/lab/inside-out/mountains.jpg' },
  { name: 'Sunset', src: '/lab/inside-out/sunset.jpg' },
  { name: 'Cabin, day', src: '/hero-landscape/light.webp' },
  { name: 'Cabin, night', src: '/hero-landscape/dark.webp' },
  { name: 'Orbit', src: '/lab/inside-out/orbit.jpg' },
];

const WAYS: { name: string; fold: Fold; onTop?: boolean }[] = [
  { name: 'From the centre', fold: 'centre' },
  { name: 'Round', fold: 'round' },
  { name: 'Four corners', fold: 'corners' },
  { name: 'Behind the picture', fold: 'centre', onTop: true },
];

/** Share of the frame the picture on top covers. */
const ON_TOP = 0.68;
const TURN_MS = 1600;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function InsideOutLab() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<ReturnType<typeof createInsideOut>>(null);
  const frameRef = useRef(0);
  const [src, setSrc] = useState(PICTURES[1].src);
  const [turn, setTurn] = useState(1);
  const [fold, setFold] = useState<Fold>('centre');
  const [onTop, setOnTop] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const look = { turn, fold, hole: onTop ? ON_TOP : 0 };
  const lookRef = useRef(look);
  lookRef.current = look;

  useEffect(() => {
    const canvas = canvasRef.current!;
    rendererRef.current = createInsideOut(canvas);
    if (!rendererRef.current) setProblem('This browser has no WebGL 2, which the page needs.');
    const watcher = new ResizeObserver(() => rendererRef.current?.draw(lookRef.current));
    watcher.observe(canvas);
    return () => {
      watcher.disconnect();
      cancelAnimationFrame(frameRef.current);
    };
  }, []);

  useEffect(() => {
    let current = true;
    const image = new Image();
    image.onload = () => {
      if (!current || !rendererRef.current) return;
      rendererRef.current.setPicture(image);
      rendererRef.current.draw(lookRef.current);
      setProblem(null);
    };
    image.onerror = () => current && setProblem('That file could not be opened as a picture.');
    image.src = src;
    return () => {
      current = false;
      if (src.startsWith('blob:')) URL.revokeObjectURL(src);
    };
  }, [src]);

  useEffect(() => {
    rendererRef.current?.draw(lookRef.current);
  }, [turn, fold, onTop]);

  const play = useCallback(() => {
    cancelAnimationFrame(frameRef.current);
    const from = lookRef.current.turn;
    const to = from > 0.5 ? 0 : 1;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return setTurn(to);
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / TURN_MS);
      setTurn(from + (to - from) * ease(t));
      if (t < 1) frameRef.current = requestAnimationFrame(step);
    };
    frameRef.current = requestAnimationFrame(step);
  }, []);

  return (
    <main className="io-lab">
      <div className="io-pair">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="io-stage" src={src} alt="The original picture" />
      <div className="io-stage">
        <canvas ref={canvasRef} aria-label="The picture turned inside out" role="img" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {onTop && <img src={src} alt="" style={{ width: `${ON_TOP * 100}%`, height: `${ON_TOP * 100}%` }} />}
      </div>
      </div>

      {problem && <p className="io-problem" role="alert">{problem}</p>}

      <div className="io-controls">
        <label className="io-turn">
          <span>Turn</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.001}
            value={turn}
            onChange={(e) => {
              cancelAnimationFrame(frameRef.current);
              setTurn(Number(e.target.value));
            }}
          />
        </label>
        <div className="io-group">
          <button type="button" onClick={play}>{turn > 0.5 ? 'Turn it back' : 'Turn it inside out'}</button>
        </div>
        <div className="io-group" role="group" aria-label="How it turns">
          <button type="button" aria-pressed={fold === 'centre'} onClick={() => setFold('centre')}>From the centre</button>
          <button type="button" aria-pressed={fold === 'round'} onClick={() => { setFold('round'); setOnTop(false); }}>Round</button>
          <button type="button" aria-pressed={fold === 'corners'} onClick={() => { setFold('corners'); setOnTop(false); }}>Four corners</button>
        </div>
        <div className="io-group">
          <button type="button" aria-pressed={onTop} onClick={() => { setFold('centre'); setOnTop(!onTop); }}>Picture on top</button>
        </div>
        <div className="io-group" role="group" aria-label="Picture">
          <label className="io-file" data-on={src.startsWith('blob:') || undefined}>
            Your own…
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) setSrc(URL.createObjectURL(file));
                e.target.value = '';
              }}
            />
          </label>
        </div>
      </div>

      <Examples
        onPick={(picked, way) => {
          setSrc(picked);
          setFold(way.fold);
          setOnTop(Boolean(way.onTop));
          setTurn(1);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />
    </main>
  );
}

/** Every picture beside every way of turning it. One WebGL canvas draws them
    all and each result is copied out, since a page may only hold a few. */
function Examples({ onPick }: { onPick: (src: string, way: (typeof WAYS)[number]) => void }) {
  const cells = useRef(new Map<string, HTMLCanvasElement>());

  useEffect(() => {
    let current = true;
    const shared = document.createElement('canvas');
    const renderer = createInsideOut(shared);
    if (!renderer) return;
    const size = { width: 960, height: 540 };
    for (const picture of PICTURES) {
      const image = new Image();
      image.onload = () => {
        if (!current) return;
        renderer.setPicture(image);
        for (const way of WAYS) {
          const cell = cells.current.get(picture.src + way.name);
          if (!cell) continue;
          cell.width = size.width;
          cell.height = size.height;
          renderer.draw({ turn: 1, fold: way.fold, hole: way.onTop ? ON_TOP : 0 }, size);
          cell.getContext('2d')?.drawImage(shared, 0, 0);
        }
      };
      image.src = picture.src;
    }
    return () => {
      current = false;
    };
  }, []);

  return (
    <section className="io-examples" aria-label="Examples">
      <div className="io-row io-heads">
        <span>Original</span>
        {WAYS.map((way) => <span key={way.name}>{way.name}</span>)}
      </div>
      {PICTURES.map((picture) => (
        <div key={picture.src} className="io-row">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="io-stage" src={picture.src} alt={picture.name} />
          {WAYS.map((way) => (
            <button key={way.name} type="button" className="io-stage" aria-label={`${picture.name}, ${way.name}`} onClick={() => onPick(picture.src, way)}>
              <canvas
                ref={(el) => {
                  if (el) cells.current.set(picture.src + way.name, el);
                }}
              />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {way.onTop && <img src={picture.src} alt="" style={{ width: `${ON_TOP * 100}%`, height: `${ON_TOP * 100}%` }} />}
            </button>
          ))}
        </div>
      ))}
    </section>
  );
}
