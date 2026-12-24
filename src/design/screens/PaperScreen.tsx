import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { ShapePair, Still, type PrintInks } from '../../../web/src/app/brand/generators/field/print';
import './PaperScreen.css';

// Light ink and the same two pigments on charcoal paper. Let the renderer
// recompute the halftone masks so fine lines can cross the lightest washes.
const night: PrintInks = {
  brand: true, paper: [18, 25, 24], ink: [151, 215, 193],
  body: [42, 139, 126], edge: [12, 74, 68],
  peak: [228, 216, 122], haze: [150, 129, 58],
  white: [247, 242, 224], black: [7, 39, 28],
};

// Keep the Field Studies “Fine” dot spacing when the rest of the print shuffles.
const finePitch = 5;
const choices = ['Light', 'Dark', 'System'] as const;
type Appearance = typeof choices[number];
const storageKey = 'trilorah.paper.appearance';

function preference(): Appearance {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === 'Dark' || saved === 'Light') return saved;
  } catch { /* Storage is optional in a file preview. */ }
  return 'System';
}

function useMedia(query: string) {
  const [media] = useState(() => matchMedia(query));
  const [matches, update] = useState(media.matches);
  useEffect(() => {
    const sync = () => update(media.matches);
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, [media]);
  return matches;
}

export function PaperScreen() {
  const art = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [renderers] = useState(() => ({
    light: Still.renderer(Still.canvas),
    dark: Still.renderer(Still.canvas, night),
  }));
  const [shuffle] = useState(() => ShapePair.randomizer());
  const [drawing, setDrawing] = useState(() => shuffle(Still.initial(), 'all'));
  const [busy, setBusy] = useState(true);
  const [choice, setChoice] = useState(preference);
  const systemDark = useMedia('(prefers-color-scheme: dark)');
  const landscape = useMedia('(min-aspect-ratio: 1/1)');
  const dark = choice === 'System' ? systemDark : choice === 'Dark';
  const tone = dark ? 'dark' : 'light';
  const [displayed, setDisplayed] = useState(tone);

  useEffect(() => {
    try { localStorage.setItem(storageKey, choice); } catch { /* Session only. */ }
    const shortcut = (event: KeyboardEvent) => {
      if (event.key === 'Escape') menu.current?.hidePopover();
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      if (event.key.toLowerCase() === 'd') {
        menu.current?.hidePopover();
        setChoice(dark ? 'Light' : 'Dark');
      }
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [choice, dark]);

  useEffect(() => {
    const host = art.current!;
    let cancelled = false;
    const frame = requestAnimationFrame(async () => {
      // The pigment and luminance maps sample every two units. Keep that
      // native resolution, with dots and geometry remaining vector sharp.
      const svg = renderers[tone]({
        ...drawing, pitch: finePitch, orientation: landscape ? 'landscape' : 'portrait', texture: 'clean',
      }, .5);
      const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      const print = new Image();
      print.alt = '';
      print.src = url;
      print.className = landscape ? 'wide' : 'tall';
      try {
        // Keep the previous sheet on screen until the replacement has decoded.
        await print.decode();
        if (cancelled) return;
        const sheet = document.createElement('div');
        sheet.dataset.paper = tone;
        sheet.append(print);
        const previous = host.lastElementChild;
        host.append(sheet);
        setDisplayed(tone);
        if (previous && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
          const fade = sheet.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
          fade.onfinish = () => previous.remove();
        } else {
          previous?.remove();
        }
      } finally {
        URL.revokeObjectURL(url);
        if (!cancelled) setBusy(false);
      }
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [drawing, landscape, renderers, tone]);

  function randomize() {
    if (busy) return;
    setBusy(true);
    setDrawing(shuffle(drawing, 'all'));
  }

  function openMenu(event: MouseEvent) {
    event.preventDefault();
    const panel = menu.current!;
    panel.showPopover();
    panel.style.left = Math.max(8, Math.min(event.clientX, innerWidth - panel.offsetWidth - 8)) + 'px';
    panel.style.top = Math.max(8, Math.min(event.clientY, innerHeight - panel.offsetHeight - 8)) + 'px';
    panel.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
  }

  return (
    <main className="field-paper" data-paper={displayed} onContextMenu={openMenu}>
      <div className="field-paper__art" ref={art} aria-hidden="true" />
      <button className="field-paper__roll" type="button" onClick={randomize} aria-busy={busy}>
        <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 5h1c6 0 7 10 13 10h2m-3-3 3 3-3 3M2 15h1c2.4 0 3.8-1.5 5-3m4-4c1.2-1.6 2.5-3 4-3h2m-3-3 3 3-3 3" />
        </svg>
        Randomize
      </button>
      {/* macOS opens the context menu on mouse-down. Auto popovers dismiss
          on the very same mouse-up, so close on focus leaving or Escape. */}
      <div ref={menu} className="field-paper__menu" popover="manual" role="group" aria-label="Appearance"
        onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.hidePopover();
        }}>
        {choices.map(item => (
          <button key={item} type="button" aria-pressed={choice === item}
            onClick={() => { setChoice(item); menu.current?.hidePopover(); }}>
            {item}
          </button>
        ))}
      </div>
    </main>
  );
}
