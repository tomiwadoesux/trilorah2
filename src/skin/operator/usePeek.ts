import { useEffect, useState } from 'react';

// Peek is momentary. Neither a held key nor a missed keyup may commit a draft.
export function usePeek(live: boolean) {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!live) return;
    const release = () => setHeld(false);
    function press(event: KeyboardEvent) {
      if (event.key === 'Escape') release();
      if (event.key.toLowerCase() !== 'p' || event.repeat || event.metaKey || event.altKey ||
          event.ctrlKey || event.isComposing || event.defaultPrevented) return;
      if (event.target instanceof HTMLElement &&
          (event.target.isContentEditable || event.target.closest('input, select, textarea'))) return;
      setHeld(true);
    }
    function lift(event: KeyboardEvent) {
      if (event.key.toLowerCase() === 'p') release();
    }
    const controller = new AbortController();
    const options = { signal: controller.signal };
    window.addEventListener('keydown', press, options);
    window.addEventListener('keyup', lift, options);
    window.addEventListener('blur', release, options);
    document.addEventListener('visibilitychange', release, options);
    return () => controller.abort();
  }, [live]);
  return { peeking: live && held, releasePeek: () => setHeld(false) };
}
