/*
 * Which operator screen the app shows: the Studio v6 screen (the default) or
 * the classic LIVE screen, which keeps Songs, Slides, Media and Themes until
 * the new screen has them. One chord, Ctrl+Shift+Alt+L (⌘ on a Mac), swaps
 * between the two from either screen; the new screen's Keys dialog has a
 * button for it. The choice is kept in localStorage and read once at start.
 */
const SCREEN_KEY = 'tri.screen';

export function wantsClassic(): boolean {
  try { return window.localStorage.getItem(SCREEN_KEY) === 'classic'; } catch { return false; }
}

/** Swap to the other screen (or the named one) and reload into it. */
export function switchScreen(to: 'classic' | 'studio6' = wantsClassic() ? 'studio6' : 'classic'): void {
  try {
    if (to === 'classic') window.localStorage.setItem(SCREEN_KEY, 'classic');
    else window.localStorage.removeItem(SCREEN_KEY);
  } catch { /* no storage: nothing to swap */ }
  window.location.reload();
}

export function isScreenChord(e: KeyboardEvent): boolean {
  return (e.ctrlKey || e.metaKey) && e.shiftKey && e.altKey && e.code === 'KeyL';
}
