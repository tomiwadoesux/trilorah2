import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { parseReference } from '../../../../shared/parseReference';
import { BOOKS, CHAPTER_COUNTS, bookIdFromName } from '../../../lib/books';
import { loadScriptureChapter } from '../../../lib/loadScriptureChapter';

export interface VerseRow {
  bookId: number;
  book: string;
  chapter: number;
  verse: number;
  text: string;
  /** "Psalm 23:1" — the row's own label; the owner wants the whole reference
      in front of every verse, searched or browsed. */
  ref: string;
  version: string;
  /** A phrase search: the words that matched, for the row to say why. */
  snippet?: string;
}

export interface Chapter { bookId: number; chapter: number }

/*
 * The Verses library: one chapter at a time, or the rows a phrase found.
 *
 * Typing a reference ("ps 23", "John 3:16", "1 cor 13 4-7") turns the page
 * to that chapter and points at the verse; nothing is staged by typing
 * alone — Enter or a click does that. Any other words go to the Bible's
 * text search after a short pause.
 */
export function useVerses(version: string, initial: Chapter = { bookId: 18, chapter: 23 }) {
  const api = typeof window === 'undefined' ? undefined : window.api;
  const [chapter, setChapter] = useState<Chapter>(initial);
  const [query, setQueryText] = useState('');
  const [rows, setRows] = useState<VerseRow[]>([]);
  const [found, setFound] = useState<VerseRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** The verse the list should bring into view, when a reference named one. */
  const [locate, setLocate] = useState<{ verse: number; end: number } | null>(null);
  const searchTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    setError(null);
    void loadScriptureChapter(api, chapter.bookId, chapter.chapter, version).then((result) => {
      if (!alive) return;
      if (result.error) { setError(result.error); setRows([]); return; }
      const book = BOOKS[chapter.bookId];
      setRows(result.data.map((v) => ({ bookId: chapter.bookId, book, chapter: chapter.chapter, verse: v.id, text: v.text, ref: `${book} ${chapter.chapter}:${v.id}`, version: v.version || version })));
    });
    return () => { alive = false; };
  }, [api, chapter.bookId, chapter.chapter, version]);

  const browse = useCallback((bookId: number, ch: number, at?: { verse: number; end?: number }) => {
    const count = CHAPTER_COUNTS[bookId] ?? 1;
    const next = { bookId, chapter: Math.max(1, Math.min(ch, count)) };
    setChapter((cur) => (cur.bookId === next.bookId && cur.chapter === next.chapter ? cur : next));
    setFound(null);
    setLocate(at ? { verse: at.verse, end: at.end ?? at.verse } : null);
  }, []);

  const setQuery = useCallback((text: string) => {
    setQueryText(text);
    window.clearTimeout(searchTimer.current);
    const trimmed = text.trim();
    if (!trimmed) { setFound(null); setLocate(null); return; }
    const parsed = parseReference(trimmed);
    const book = parsed ? bookIdFromName(parsed.bookQuery) : null;
    if (parsed && book) {
      /* A reference turns the page as it is typed; a verse points at a row. */
      setFound(null);
      if (parsed.chapter) browse(book.id, parsed.chapter, parsed.verse ? { verse: parsed.verse, end: parsed.endVerse ?? undefined } : undefined);
      else browse(book.id, 1);
      return;
    }
    if (!api?.searchBibleText || trimmed.length < 3) return;
    searchTimer.current = window.setTimeout(() => {
      void api.searchBibleText?.(trimmed, { version, limit: 60 }).then((hits) => {
        setFound(hits.map((h) => ({ bookId: h.bookId, book: h.book, chapter: h.chapter, verse: h.verse, text: h.text, ref: `${h.book} ${h.chapter}:${h.verse}`, version: h.version, snippet: h.snippet })));
        setLocate(null);
      }).catch(() => undefined);
    }, 260);
  }, [api, browse, version]);

  const clear = useCallback(() => { setQueryText(''); setFound(null); setLocate(null); window.clearTimeout(searchTimer.current); }, []);

  const title = useMemo(() => `${BOOKS[chapter.bookId]} ${chapter.chapter}`, [chapter]);
  return { chapter, title, rows, found, error, query, setQuery, clear, browse, locate, list: found ?? rows, searching: found !== null };
}
