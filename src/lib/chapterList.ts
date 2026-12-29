import { BOOKS, CHAPTER_COUNTS } from './books';

/** bookId is the 0-based index into BOOKS, as window.api.getChapter takes it. */
export interface Chapter { bookId: number; chapter: number }

/** Where the Bible opens when nothing is typed. */
export const GENESIS: Chapter = { bookId: 0, chapter: 1 };

export const sameChapter = (a: Chapter, b: Chapter) => a.bookId === b.bookId && a.chapter === b.chapter;

/** The nearest chapter the book really has. */
export function clampChapter({ bookId, chapter }: Chapter): Chapter {
  return { bookId, chapter: Math.max(1, Math.min(chapter, CHAPTER_COUNTS[bookId] ?? 1)) };
}

/** The chapter before or after, over the end of a book into its neighbour;
    null before Genesis 1 and after Revelation 22. */
export function chapterBeside({ bookId, chapter }: Chapter, step: -1 | 1): Chapter | null {
  const next = chapter + step;
  if (next >= 1 && next <= CHAPTER_COUNTS[bookId]) return { bookId, chapter: next };
  const book = bookId + step;
  if (book < 0 || book >= BOOKS.length) return null;
  return { bookId: book, chapter: step > 0 ? 1 : CHAPTER_COUNTS[book] };
}
