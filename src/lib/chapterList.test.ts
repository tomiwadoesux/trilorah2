import { describe, expect, it } from 'vitest';
import { BOOKS, CHAPTER_COUNTS } from './books';
import { chapterBeside, clampChapter, GENESIS, type Chapter } from './chapterList';

const at = (book: string, chapter: number): Chapter => ({ bookId: BOOKS.indexOf(book), chapter });

describe('the Bible as one list of chapters', () => {
  it('goes on to the next chapter, then the next book', () => {
    expect(chapterBeside(GENESIS, 1)).toEqual(at('Genesis', 2));
    expect(chapterBeside(at('Genesis', 50), 1)).toEqual(at('Exodus', 1));
    expect(chapterBeside(at('Malachi', 4), 1)).toEqual(at('Matthew', 1));
  });

  it('goes back the same way', () => {
    expect(chapterBeside(at('John', 3), -1)).toEqual(at('John', 2));
    expect(chapterBeside(at('Exodus', 1), -1)).toEqual(at('Genesis', 50));
  });

  it('stops at both covers', () => {
    expect(chapterBeside(GENESIS, -1)).toBeNull();
    expect(chapterBeside(at('Revelation', 22), 1)).toBeNull();
  });

  it('reads every chapter once from Genesis to Revelation', () => {
    let chapter: Chapter | null = GENESIS;
    let count = 0;
    while (chapter) { count += 1; chapter = chapterBeside(chapter, 1); }
    expect(count).toBe(CHAPTER_COUNTS.reduce((n, c) => n + c, 0));
  });

  it('keeps a typed chapter inside its book', () => {
    expect(clampChapter(at('Jude', 7))).toEqual(at('Jude', 1));
    expect(clampChapter(at('John', 0))).toEqual(at('John', 1));
  });
});
