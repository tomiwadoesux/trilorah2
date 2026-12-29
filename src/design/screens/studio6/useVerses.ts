import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { parseReference } from '../../../../shared/parseReference';
import { BOOKS, bookIdFromName } from '../../../lib/books';
import { loadScriptureChapter } from '../../../lib/loadScriptureChapter';
import { chapterBeside, clampChapter, GENESIS, sameChapter, type Chapter } from '../../../lib/chapterList';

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

/** One chapter in the list, or everything a phrase found. */
export interface Page { key: string; rows: VerseRow[] }

/** Where the list was last sent. A new object each time, even to the same place. */
export interface Place extends Chapter {
  /** The verses a reference named: brought into view, and what Enter prepares. */
  named: { verse: number; end: number } | null;
}

/** Where the operator has the list: the row at the top of the view and how far
    it is cut off (no verse while its chapter is still to be drawn). It belongs
    to one place; once the list is sent elsewhere it no longer counts. */
export interface Stand extends Chapter { place: Place; verse: number | null; offset: number }

interface Shelf { version: string; pages: Page[] }

const chapterOf = (page: Page): Chapter => page.rows[0];

/*
 * The Verses library: the whole Bible as one list, or the rows a phrase found.
 *
 * With nothing typed it opens at Genesis 1:1. Chapters join on at either end
 * as the operator scrolls to them (`extend`), never all at once: some Bibles
 * come from a service that counts what is asked of it.
 *
 * Typing a reference ("ps 23", "John 3:16", "1 cor 13 4-7") turns the list
 * to that chapter and points at the verse; nothing is staged by typing
 * alone — Enter or a click does that. Any other words go to the Bible's
 * text search after a short pause.
 */
export function useVerses(version: string) {
  const api = typeof window === 'undefined' ? undefined : window.api;
  const [place, setPlace] = useState<Place>({ ...GENESIS, named: null });
  const [shelf, setShelf] = useState<Shelf>({ version, pages: [] });
  const [query, setQueryText] = useState('');
  const [found, setFound] = useState<VerseRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Why the list ends where it does, when that is not Revelation 22. */
  const [ending, setEnding] = useState<string | null>(null);
  const searchTimer = useRef<number | undefined>(undefined);
  /** The rows in view, first and last, as the list itself measures them. */
  const inView = useRef<(() => { first: number; last: number } | null) | null>(null);
  /** Kept here so the list is where it was after a look at the Schedule. */
  const stand = useRef<Stand | null>(null);

  /* The shelf as it is now, for answers that come back between two renders. */
  const current = useRef(shelf);
  const put = useCallback((next: Shelf) => { current.current = next; setShelf(next); }, []);
  /* Every turn of the page has its number; an answer to an older one is dropped. */
  const turn = useRef(0);
  const asking = useRef({ [-1]: false, [1]: false });

  const load = useCallback(async (at: Chapter): Promise<{ page: Page } | { error: string }> => {
    const result = await loadScriptureChapter(api, at.bookId, at.chapter, version);
    if (result.error !== null) return { error: result.error };
    const book = BOOKS[at.bookId];
    if (!result.data.length) return { error: `${book} ${at.chapter} is not in this Bible.` };
    return {
      page: {
        key: `${version}:${at.bookId}:${at.chapter}`,
        rows: result.data.map((v) => ({ bookId: at.bookId, book, chapter: at.chapter, verse: v.id, text: v.text, ref: `${book} ${at.chapter}:${v.id}`, version: v.version || version })),
      },
    };
  }, [api, version]);

  const shownVersion = useRef(version);
  useEffect(() => {
    /* Another Bible opens where the operator has scrolled to in this one. */
    let at: Chapter = place;
    if (shownVersion.current !== version) {
      shownVersion.current = version;
      if (stand.current?.place === place) at = stand.current;
    }
    const mine = ++turn.current;
    asking.current = { [-1]: false, [1]: false };
    setError(null);
    setEnding(null);
    const here = current.current;
    if (here.version === version && here.pages.some((p) => sameChapter(chapterOf(p), at))) return;
    void load(at).then((result) => {
      if (mine !== turn.current) return;
      if ('error' in result) { setError(result.error); put({ version, pages: [] }); return; }
      put({ version, pages: [result.page] });
    });
  }, [load, place, put, version]);
  useEffect(() => () => { turn.current += 1; window.clearTimeout(searchTimer.current); }, []);

  /** Join the chapter before or after onto the list. */
  const extend = useCallback((step: -1 | 1) => {
    const { pages } = current.current;
    const edge = step > 0 ? pages[pages.length - 1] : pages[0];
    const next = edge && chapterBeside(chapterOf(edge), step);
    if (!next || asking.current[step]) return;
    const mine = turn.current;
    asking.current[step] = true;
    void load(next).then((result) => {
      if (mine !== turn.current) return;
      asking.current[step] = false;
      if ('error' in result) { if (step > 0) setEnding(result.error); return; }
      if (step > 0) setEnding(null);
      const now = current.current;
      put({ ...now, pages: step > 0 ? [...now.pages, result.page] : [result.page, ...now.pages] });
    });
  }, [load, put]);

  /** The verse before or after this one, whether or not the list has reached it. */
  const beside = useCallback(async (at: Chapter & { verse: number }, step: -1 | 1): Promise<VerseRow | null> => {
    const here = await load(at);
    if ('error' in here) return null;
    const i = here.page.rows.findIndex((r) => r.verse === at.verse);
    if (i < 0) return null;
    if (here.page.rows[i + step]) return here.page.rows[i + step];
    const next = chapterBeside(at, step);
    const there = next ? await load(next) : null;
    if (!there || 'error' in there) return null;
    return there.page.rows[step > 0 ? 0 : there.page.rows.length - 1];
  }, [load]);

  const browse = useCallback((bookId: number, chapter: number, at?: { verse: number; end?: number }) => {
    setFound(null);
    setPlace({ ...clampChapter({ bookId, chapter }), named: at ? { verse: at.verse, end: at.end ?? at.verse } : null });
  }, []);

  const setQuery = useCallback((text: string) => {
    setQueryText(text);
    window.clearTimeout(searchTimer.current);
    const trimmed = text.trim();
    if (!trimmed) { browse(GENESIS.bookId, GENESIS.chapter); return; }
    const parsed = parseReference(trimmed);
    const book = parsed ? bookIdFromName(parsed.bookQuery) : null;
    if (parsed && book) {
      /* A reference turns the list as it is typed; a verse points at a row. */
      browse(book.id, parsed.chapter || 1, parsed.chapter && parsed.verse ? { verse: parsed.verse, end: parsed.endVerse ?? undefined } : undefined);
      return;
    }
    if (!api?.searchBibleText || trimmed.length < 3) return;
    searchTimer.current = window.setTimeout(() => {
      void api.searchBibleText?.(trimmed, { version, limit: 60 }).then((hits) => {
        setFound(hits.map((h) => ({ bookId: h.bookId, book: h.book, chapter: h.chapter, verse: h.verse, text: h.text, ref: `${h.book} ${h.chapter}:${h.verse}`, version: h.version, snippet: h.snippet })));
      }).catch(() => undefined);
    }, 260);
  }, [api, browse, version]);

  /** The operator emptied the search: back to the start of the Bible. */
  const clear = useCallback(() => setQuery(''), [setQuery]);
  /** The system is done with the search: it empties, and the list stays on the
      passage it was turned to, which is where the preacher still is. */
  const settle = useCallback(() => { setQueryText(''); setFound(null); window.clearTimeout(searchTimer.current); }, []);

  /** Never an empty page: a phrase nothing matched is no pages at all. */
  const pages = useMemo<Page[]>(() => (found ? (found.length ? [{ key: 'found', rows: found }] : []) : shelf.pages), [found, shelf.pages]);
  const list = useMemo(() => pages.flatMap((p) => p.rows), [pages]);
  return { place, pages, list, found, error, ending, query, setQuery, clear, settle, browse, extend, beside, inView, stand, searching: found !== null };
}
