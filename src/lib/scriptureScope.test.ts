import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BrowseScripture } from '../design/screens/ScriptureScope';
import { scopeLabel, type ScriptureScope } from '../../shared/scriptureScope';
import { useScriptureFindStore } from '../stores/scriptureFindStore';
import { BOOKS, CHAPTER_COUNTS } from './books';

const bookScope = (book: string): ScriptureScope => ({ scope: 'book', book, title: 'Search result', evidence: [] });

describe('operator-only scope hints', () => {
  it('offers all chapters and no live control for every book', () => {
    let total = 0;
    BOOKS.forEach((book, i) => {
      const scope = bookScope(book);
      expect(scopeLabel(scope)).toBe(book);
      const html = renderToStaticMarkup(createElement(BrowseScripture, { scope }));
      const count = (html.match(/<button /g) ?? []).length;
      expect(count).toBe(CHAPTER_COUNTS[i]);
      expect(html).toContain('Browse ' + book + ' ' + count);
      expect(html).not.toMatch(/go live|projector|:\d/);
      total += count;
    });
    expect(BOOKS).toHaveLength(66);
    expect(total).toBe(1189);
  });

  it('keeps a chapter suggestion separate from verse cards and never invents verse one', () => {
    const scope: ScriptureScope = { scope: 'chapter', book: '1 John', chapter: 3, title: 'Love', evidence: ['love'] };
    const store = useScriptureFindStore;
    const { setHint, open, browse, consumed } = store.getState();
    const html = renderToStaticMarkup(createElement(BrowseScripture, { scope }));
    expect(html).toContain('1 John 3');
    expect(html).toContain('browse verses');
    expect(html).not.toMatch(/go live|projector|3:1/);
    setHint(scope);
    open('a chapter', [{ reference: 'James 1:1', version: 'KJV', kind: 'meaning', text: '', title: '', evidence: [] }], 'typed', undefined, scope);
    expect(store.getState().found).toMatchObject({ scope, matches: [] });
    expect(store.getState().browsing).toBeNull();
    for (const n of [0, 6, 3.1]) browse(scope.book, n);
    browse('No such book', 1);
    expect(store.getState().browsing).toBeNull();
    browse(scope.book, scope.chapter);
    expect(store.getState().browsing).toEqual({ book: scope.book, chapter: scope.chapter });
    expect(store.getState().found).toBeNull();
    expect(store.getState().hint).toBeNull();
    consumed();
    expect(store.getState().browsing).toBeNull();
  });
});
