/**
 * Away: this window has not had focus for a few seconds — the operator is in
 * EasyWorship, a browser, Zoom. Trilorah's windows never throttle (clocks,
 * the phone remote and sound must keep going), so anything decorative that
 * moves would otherwise go on repainting into a window nobody is looking
 * at. On the owner's PC that was most of a CPU core and most of the GPU's,
 * felt as lag in the app the operator WAS using (2026-12-04).
 *
 * This sets `data-away="true"` on <html> after AWAY_AFTER_MS without focus
 * and clears it on focus. index.css pauses the known decorative loops under
 * it (the empty-state art, the bell, the listening pulse, the caret blink);
 * one-shot entrance animations are left alone so nothing stalls half-drawn.
 * The orb (design/orb/SvgOrbsPill.tsx) has its own, finer version of the
 * same idea. Nothing about the engine, the sound or the clocks changes.
 */
export const AWAY_AFTER_MS = 5000;

let installed = false;
let timer: ReturnType<typeof setTimeout> | null = null;

export function installAwayState(): () => void {
  if (installed || typeof window === 'undefined') return () => undefined;
  installed = true;
  const root = document.documentElement;
  const onBlur = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { timer = null; root.dataset.away = 'true'; }, AWAY_AFTER_MS);
  };
  const onFocus = () => {
    if (timer) { clearTimeout(timer); timer = null; }
    delete root.dataset.away;
  };
  window.addEventListener('blur', onBlur);
  window.addEventListener('focus', onFocus);
  if (typeof document.hasFocus === 'function' && !document.hasFocus()) onBlur();
  return () => {
    window.removeEventListener('blur', onBlur);
    window.removeEventListener('focus', onFocus);
    if (timer) { clearTimeout(timer); timer = null; }
    delete root.dataset.away;
    installed = false;
  };
}

/** Whether the window is away right now (for code that wants to skip a pretty but needless redraw). */
export const isAway = (): boolean => typeof document !== 'undefined' && document.documentElement.dataset.away === 'true';
