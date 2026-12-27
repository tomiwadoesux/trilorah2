import { useEffect, useRef, useState } from 'react';
import type { SlideTheme } from '../slide';
import { NO_BACKGROUND, liveThemeFromSettings, wallBackgroundMedia, wallUrlToMediaId } from '../../../lib/backgroundDrop';
import { addMedia, getMediaLibrary, mediaSrc } from '../mediaLibrary';

/* What the wall draws with before any theme is read: the LIVE screen's own
   defaults (design/screens/Live.tsx DEFAULT_THEME), background aside. */
const BASE: SlideTheme = {
  backgroundId: NO_BACKGROUND, videoSpeed: 1, videoBass: 0, videoSound: false,
  dimness: 60, blur: 2, shadow: 65, font: 'default', size: 0, weight: 600,
  verseSize: 0, refGap: 0.9, layout: 'center', safeMargin: 10, textAlign: 'auto',
};

/*
 * The wall's theme, as its own settings describe it — read at launch and
 * again whenever the engine says the theme changed. The Live picture and the
 * Ready thumbnail both draw with it, so what the operator sees is what the
 * room sees. (The Themes view, when it comes, stages a theme of its own and
 * writes it to the wall on Go live; until then there is one theme.)
 */
export function useWallTheme(): SlideTheme {
  const [theme, setTheme] = useState<SlideTheme>(BASE);
  const now = useRef(theme);
  now.current = theme;
  useEffect(() => {
    const api = typeof window === 'undefined' ? undefined : window.api;
    if (!api) return;
    let alive = true;
    const sync = async () => {
      const settings = (await api.getSettings().catch(() => null)) as unknown as Record<string, unknown> | null;
      if (!alive || !settings) return;
      const raw = typeof settings.defaultBackgroundUrl === 'string' ? settings.defaultBackgroundUrl : '';
      let id = wallUrlToMediaId(raw, getMediaLibrary(), mediaSrc, now.current.backgroundId);
      if (id === undefined) {
        const card = wallBackgroundMedia(raw);
        addMedia(card);
        id = card.id;
      }
      setTheme(liveThemeFromSettings(settings, now.current, id));
    };
    void sync();
    const offs = [api.onThemeChanged?.(() => void sync())];
    return () => { alive = false; offs.forEach((off) => off?.()); };
  }, []);
  return theme;
}
