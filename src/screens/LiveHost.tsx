import { useEffect, useRef, useState } from 'react';
import { LiveScreen } from '../design/screens/Live';
import { Studio6Screen } from '../design/screens/studio6/Studio6Screen';
import { ArtboardProvider, type ArtboardSize } from '../design/screens/artboard';
import { tierForWidth } from '../ui/density';
import { isScreenChord, switchScreen, wantsClassic } from './screenChoice';

/*
 * The Trilorah LIVE screen, running as the app.
 *
 * In the sandbox the screen is drawn on an artboard — a fixed size picked
 * from a toolbar. Here the artboard IS the window: this measures the region
 * the app gives the LIVE tab and hands that to the screen through the same
 * context, so the screen cannot tell the difference and nothing in it had to
 * change to ship.
 *
 * `full` because the app owns the whole region — no rounded window corner,
 * no drop shadow; those exist to say "this is a window on a canvas".
 *
 * The Studio v6 screen is the app now. The old LIVE screen stays reachable
 * until the new one has every view, then it goes: Ctrl+Shift+Alt+L (⌘ on a
 * Mac) swaps between the two from either screen, and the new screen's Keys
 * dialog has a button for it. It is the only way to Songs, Slides, Media and
 * Themes in a build where the new screen does not have them yet.
 */
export function LiveHost() {
  const [classic] = useState(wantsClassic);
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<ArtboardSize | null>({ id: 'window', label: 'window', w: 1440, h: 900, tier: tierForWidth(1440), note: 'the app window', full: true });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (isScreenChord(e)) { e.preventDefault(); switchScreen(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const w = Math.round(el.clientWidth);
      const h = Math.round(el.clientHeight);
      if (!w || !h) return;
      setSize((prev) =>
        prev && prev.w === w && prev.h === h
          ? prev
          : { id: 'window', label: 'window', w, h, tier: tierForWidth(w), note: 'the app window', full: true },
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={ref} className="h-full w-full min-w-0 overflow-hidden">
      {!classic && <Studio6Screen />}
      {classic && size && (
        <ArtboardProvider value={size}>
          <LiveScreen />
        </ArtboardProvider>
      )}
    </div>
  );
}
