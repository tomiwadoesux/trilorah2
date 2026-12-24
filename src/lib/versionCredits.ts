import { setVersionCredits, type BibleVersionRow } from '../../shared/bibleVersions';

/**
 * Keep this window's copyright lines (shared/bibleVersions versionCredit)
 * in step with main's translations: read once at start, then on every
 * 'on-bible-versions-changed' (a key that starts working, a listing that
 * changes). Each window that slices scripture calls it once — the app and
 * every output — so the line on the operator's preview is the line on the
 * wall. Returns the unsubscribe.
 */
export function watchVersionCredits(api: Window['api'] | undefined = typeof window === 'undefined' ? undefined : window.api, onChange?: () => void): () => void {
  if (!api?.getBibleVersions) return () => undefined;
  let initial = true;
  const take = (list: unknown) => {
    initial = false;
    const rows = (list as { versions?: BibleVersionRow[] } | null | undefined)?.versions;
    if (Array.isArray(rows)) {
      setVersionCredits(rows.filter((row) => row?.available));
      onChange?.();
    }
  };
  void api.getBibleVersions().then(list => { if (initial) take(list); }).catch(() => undefined);
  const off = api.onEngineEvent?.('on-bible-versions-changed', take);
  return () => { initial = false; off?.(); };
}
