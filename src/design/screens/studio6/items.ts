import { buildVerseSlides } from '../../../../shared/verseDisplay';
import { fitRules } from '../../../lib/slideRules';
import type { LiveItem } from '../projector';
import type { QueueItem } from '../run';

export interface VerseText { verse: number; text: string }

/** One reading, sliced the way the wall slices it, ready for the projector. */
export function verseItem(book: string, chapter: number, verses: VerseText[], version: string, origin: 'operator' | 'engine' = 'operator'): LiveItem {
  const first = verses[0].verse;
  const last = verses[verses.length - 1].verse;
  const reference = `${book} ${chapter}:${first}${last !== first ? `-${last}` : ''}`;
  return {
    source: 'scripture', id: reference, label: reference, reference, version, origin,
    text: verses.map((v) => v.text).join(' '),
    verses,
    slides: buildVerseSlides({ book, chapter, version }, verses, fitRules(verses)),
  };
}

/** A row of the run of service as something the projector can stage. */
export function queueItemToLive(item: QueueItem): LiveItem | null {
  if (item.source === 'scripture') return { source: 'scripture', id: item.label, label: item.label, reference: item.label, origin: 'operator' };
  if (item.source === 'song' && item.lines?.length) {
    return { source: 'song', id: item.key, label: item.label, title: item.title ?? item.label, section: item.section, lines: item.lines, origin: 'operator' };
  }
  if ((item.source === 'media' || item.source === 'presentation') && item.path) {
    return { source: item.source, id: item.key, label: item.label, path: item.path, mediaKind: item.mediaKind, origin: 'operator' };
  }
  return null;
}

/** The reference a live or staged item answers to, for marking rows. */
export function itemReference(item: LiveItem | null | undefined): string | null {
  if (!item || item.source !== 'scripture') return null;
  return item.reference ?? item.label;
}

/** "Psalm 23:1-6" → { book, chapter, first, last } — the wall's own spelling. */
export function splitReference(reference: string): { book: string; chapter: number; first: number; last: number } | null {
  const m = reference.match(/^(.+?) (\d+):(\d+)(?:[-–](\d+))?$/);
  if (!m) return null;
  return { book: m[1], chapter: Number(m[2]), first: Number(m[3]), last: Number(m[4] ?? m[3]) };
}
