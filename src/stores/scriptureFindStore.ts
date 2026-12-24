import { create } from 'zustand';
import type { ScriptureScope } from '../../shared/scriptureScope';
import { BOOKS, CHAPTER_COUNTS } from '../lib/books';

export interface ScriptureMatch {
  reference: string;
  title: string;
  text: string;
  version: string;
  evidence: string[];
  kind: 'named' | 'story' | 'meaning';
}

// The button lives in the catches rail and its answer is drawn over the
// preview screen, two panels apart. Null means the overlay is not there at
// all, and the preview behaves exactly as it does without this feature.
/** Where the words came from: the room ("find scripture") or the operator's typing (the story field in the verses card). */
export type FindSource = 'heard' | 'typed' | 'hint';

export const useScriptureFindStore = create<{
  found: { heard: string; matches: ScriptureMatch[]; how: FindSource; original?: string; scope?: ScriptureScope } | null;
  page: number;
  open: (heard: string, matches: ScriptureMatch[], how?: FindSource, original?: string, scope?: ScriptureScope) => void;
  setPage: (page: number) => void;
  close: () => void;
  hint: ScriptureScope | null;
  setHint: (hint: ScriptureScope | null) => void;
  // A browse request only moves the operator's list. It is never a live item.
  browsing: { book: string; chapter: number } | null;
  browse: (book: string, chapter: number) => void;
  consumed: () => void;
}>((set) => ({
  found: null, hint: null, browsing: null,
  page: 0,
  open: (heard, matches, how = 'heard', original, scope) => set({ found: { heard, matches: scope ? [] : matches, how, original, scope }, page: 0 }),
  setPage: (page) => set({ page }),
  close: () => set({ found: null, page: 0 }),
  setHint: hint => set({ hint }),
  browse: (book, chapter) => {
    const index = BOOKS.indexOf(book);
    if (index < 0 || !Number.isInteger(chapter) || chapter < 1 || chapter > CHAPTER_COUNTS[index]) return;
    set({ browsing: { book, chapter }, hint: null, found: null, page: 0 });
  },
  consumed: () => set({ browsing: null }),
}));
