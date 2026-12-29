import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { Kbd } from '@/components/ui/kbd';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { sameChapter } from '../../../lib/chapterList';
import { MagnifyingGlass, Wifi } from './icons';
import { FOREIGN } from './ui';
import type { Page, Place, Stand, VerseRow } from './useVerses';

export interface Span { book: string; chapter: number; first: number; last: number }

const covers = (span: Span | null, row: VerseRow) =>
  !!span && span.book === row.book && span.chapter === row.chapter && row.verse >= span.first && row.verse <= span.last;

export interface VersesProps {
  pages: Page[];
  place: Place;
  searching: boolean;
  query: string;
  setQuery: (text: string) => void;
  inputRef: RefObject<HTMLInputElement | null>;
  versions: string[];
  version: string;
  setVersion: (v: string) => void;
  /** The highlighted row, by its reference, and where it is in the list. */
  cursor: string | null;
  cursorIndex: number;
  live: Span | null;
  ready: Span | null;
  pick: (row: VerseRow, extend: boolean) => void;
  extend: (step: -1 | 1) => void;
  inView: RefObject<(() => { first: number; last: number } | null) | null>;
  stand: RefObject<Stand | null>;
  error: string | null;
  ending: string | null;
}

/*
 * The line under each verse lags behind the words while the list scrolls and
 * settles back under its verse once the scrolling stops (owner, 29 Dec 2026:
 * "as the texts are scrolling down, the horizontal lines are scrolling up …
 * with mathematics that makes the line go back to where it is meant to be").
 * One number on the list, --rule-drift, moves every line; the words never
 * move. A scroll of d pixels adds a third of d, never past 28px either way,
 * and every frame keeps 82% of what is left, so a line is home again within
 * half a second. Off when the computer asks for less motion.
 */
const DRIFT_PER_PX = 0.35, DRIFT_MAX = 28, SETTLE = 0.82;
function useRuleDrift(list: RefObject<HTMLDivElement | null>) {
  const drift = useRef(0), frame = useRef(0);
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tick = useCallback(() => {
    const node = list.current;
    frame.current = 0;
    if (!node) return;
    drift.current *= SETTLE;
    if (Math.abs(drift.current) < 0.15) { drift.current = 0; node.style.removeProperty('--rule-drift'); return; }
    node.style.setProperty('--rule-drift', `${drift.current.toFixed(2)}px`);
    frame.current = requestAnimationFrame(tick);
  }, [list]);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  return useCallback((delta: number) => {
    if (still || !delta) return;
    drift.current = Math.max(-DRIFT_MAX, Math.min(DRIFT_MAX, drift.current + delta * DRIFT_PER_PX));
    if (!frame.current) frame.current = requestAnimationFrame(tick);
  }, [still, tick]);
}

/*
 * One chapter, or a phrase's results. Drawn while it is near the view; far
 * from it, an empty box of the height it last had at this width, so a long
 * scroll does not leave the whole Bible in the page.
 */
const Chapter = memo(function Chapter({ page, near, width, live, ready, cursor, pick }: { page: Page; near: boolean; width: number } & Pick<VersesProps, 'live' | 'ready' | 'cursor' | 'pick'>) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: -1, height: 0 });
  const drawn = near || size.width !== width;
  useLayoutEffect(() => {
    const height = drawn ? box.current!.offsetHeight : 0;
    if (height) setSize((s) => (s.width === width && s.height === height ? s : { width, height }));
  });
  /* The last verse is a chapter's widest reference; every row leaves room for
     it, so the words of a chapter start on one line. */
  const widest = page.key === 'found' ? undefined : page.rows[page.rows.length - 1].ref;
  return (
    <div ref={box} role="presentation" className="ad-page" style={drawn ? undefined : { height: size.height }}>
      {drawn && page.rows.map((row) => {
        const status = covers(live, row) ? 'Live' : covers(ready, row) ? 'Ready' : '';
        return (
          <div key={row.ref + row.version} role="listitem" className="ad-row" data-status={status} data-current={cursor === row.ref}>
            <button className="ad-pick" data-verse={row.ref} title={`Prepare ${row.ref} ${row.version}`} onClick={(e) => pick(row, e.shiftKey)}>
              <span className="ad-number" data-widest={widest}>{row.ref}</span>
              <span className="ad-body"><span className="sk-row-text">{row.text}</span></span>
              {status === 'Live' && <b className="ad-live"><i /><Wifi /><span>Live</span></b>}
            </button>
            <i className="ad-rule" aria-hidden="true" />
          </div>
        );
      })}
    </div>
  );
});

/*
 * The Verses library as the owner settled it (decisions log, "Library,
 * Verses"): one search line with the Bible beside it and nothing else above
 * the rows; every row carries its whole reference and its whole verse, up to
 * three lines; a row that is up reads in the live colour with the Live mark
 * at its right. The list runs on from chapter to chapter.
 */
export function Verses({ pages, place, searching, query, setQuery, inputRef, versions, version, setVersion, cursor, cursorIndex, live, ready, pick, extend, inView, stand, error, ending }: VersesProps) {
  const list = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState({ from: 0, to: 0 });
  const [width, setWidth] = useState(0);
  const pageBox = (p: number) => list.current!.children[p] as HTMLElement;
  const rowBox = (p: number, r: number) => pageBox(p).children[r] as HTMLElement | undefined;
  const draw = useCallback((from: number, to: number) => setNear((n) => (n.from === from && n.to === to ? n : { from, to })), []);

  /** Write down the row at the top of the view, and how far it is cut off. */
  const remember = () => {
    const { top } = list.current!.getBoundingClientRect();
    for (let p = 0; p < pages.length; p += 1) {
      const box = pageBox(p).getBoundingClientRect();
      if (box.bottom <= top + 1) continue;
      const { bookId, chapter } = pages[p].rows[0];
      const rows = [...pageBox(p).children];
      const r = rows.findIndex((row) => row.getBoundingClientRect().bottom > top + 1);
      stand.current = { place, bookId, chapter, verse: r < 0 ? null : pages[p].rows[r].verse, offset: (r < 0 ? box : rows[r].getBoundingClientRect()).top - top };
      return;
    }
  };

  /** Draw what is near the view, and ask for the next chapter before the end. */
  const measure = () => {
    const node = list.current!;
    const view = node.getBoundingClientRect();
    if (!view.height || !pages.length) return;
    let from = -1, to = -1;
    pages.forEach((_, p) => {
      const box = pageBox(p).getBoundingClientRect();
      if (box.bottom < view.top - view.height || box.top > view.bottom + view.height) return;
      if (from < 0) from = p;
      to = p;
    });
    draw(from, to);
    if (!searching && node.scrollHeight < node.scrollTop + 2 * node.clientHeight) extend(1);
  };

  /* The chapter before is asked for only when the operator goes up to it. */
  const lastTop = useRef(0);
  const drift = useRuleDrift(list);
  const goingUp = () => { if (!searching && list.current!.scrollTop < list.current!.clientHeight) extend(-1); };
  const onScroll = () => {
    const { scrollTop } = list.current!;
    if (scrollTop < lastTop.current) goingUp();
    /* The list's own move was written down when it was made; only the
       operator's scrolling is left, and that is what the lines trail. */
    if (scrollTop !== lastTop.current) {
      drift(scrollTop - lastTop.current);
      if (!searching && stand.current?.place === place) remember();
    }
    lastTop.current = scrollTop;
    measure();
  };

  const results = useRef<Page[] | null>(null);
  useLayoutEffect(() => {
    const node = list.current!;
    if (!pages.length || !node.clientHeight) return;
    const view = node.getBoundingClientRect();
    if (searching) {
      if (results.current !== pages) node.scrollTop = 0;
      results.current = pages;
      measure();
      return;
    }
    results.current = null;
    const at = stand.current?.place === place ? stand.current : null;
    const p = pages.findIndex((page) => sameChapter(page.rows[0], at ?? place));
    if (p < 0) return;
    const wanted = at ? at.verse : place.named?.verse ?? null;
    const r = wanted === null ? -1 : pages[p].rows.findIndex((row) => row.verse === wanted);
    /* A row has no place until its chapter is drawn; then this runs again. */
    if (r >= 0 && !rowBox(p, r)) return draw(p, p);
    const start = pageBox(p).getBoundingClientRect();
    const box = r < 0 ? start : rowBox(p, r)!.getBoundingClientRect();
    let move: number;
    if (at) {
      /* A chapter joined on above, or the rows wrapped anew: what the operator
         is reading stays put. */
      move = box.top - view.top - at.offset;
    } else if (r < 0 || box.bottom - start.top <= view.height) move = start.top - view.top;
    else move = box.top - view.top - (view.height - box.height) / 2;
    const to = node.scrollTop + move;
    if (!at || Math.abs(move) >= 1) node.scrollTop = to;
    lastTop.current = node.scrollTop;
    /* Too little below to get there yet: hold the aim until the next chapter
       has joined on and this runs again. */
    if (to > node.scrollTop + 1) stand.current = { place, bookId: pages[p].rows[0].bookId, chapter: pages[p].rows[0].chapter, verse: r < 0 ? null : wanted, offset: box.top - view.top - move };
    else remember();
    measure();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages, place, near, width, searching]);

  const shown = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (cursor === shown.current) return;
    if (cursorIndex < 0) { shown.current = cursor; return; }
    let p = 0, r = cursorIndex;
    while (r >= pages[p].rows.length) { r -= pages[p].rows.length; p += 1; }
    const row = rowBox(p, r);
    if (!row) return draw(p, p);
    shown.current = cursor;
    const node = list.current!;
    const view = node.getBoundingClientRect();
    const box = row.getBoundingClientRect();
    if (box.top >= view.top - 1 && box.bottom <= view.bottom + 1) return;
    node.scrollTop += box.top - view.top - (view.height - box.height) / 2;
    lastTop.current = node.scrollTop;
    if (!searching) remember();
    measure();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cursor, near]);

  const resized = useRef(() => {});
  useLayoutEffect(() => { resized.current = () => { if (list.current!.clientWidth) setWidth(list.current!.clientWidth); measure(); }; });
  useEffect(() => {
    const watch = new ResizeObserver(() => resized.current());
    watch.observe(list.current!);
    return () => watch.disconnect();
  }, []);

  useLayoutEffect(() => {
    inView.current = () => {
      const view = list.current!.getBoundingClientRect();
      if (!view.height) return null;
      let index = 0, first = -1, last = -1;
      pages.forEach((page, p) => {
        [...pageBox(p).children].forEach((row, r) => {
          const box = row.getBoundingClientRect();
          if (box.top < view.top - 2 || box.bottom > view.bottom + 2) return;
          if (first < 0) first = index + r;
          last = index + r;
        });
        index += page.rows.length;
      });
      return first < 0 ? null : { first, last };
    };
    return () => { inView.current = null; };
  }, [inView, pages]);

  const spanIn = (span: Span | null, page: Page) => (span && (page.key === 'found' || (span.book === page.rows[0].book && span.chapter === page.rows[0].chapter)) ? span : null);
  let index = 0;
  return (
    <div className="v2-verses">
      {/* At the very top nothing is left to scroll, so the wheel itself asks for the chapter before. */}
      <div className="ad-rows" ref={list} role="list" aria-label={searching ? 'Results' : 'Verses'} onScroll={onScroll} onWheel={(e) => { if (e.deltaY < 0) goingUp(); }}>
        {pages.map((page, p) => {
          const first = index;
          index += page.rows.length;
          return <Chapter key={page.key} page={page} near={p >= near.from && p <= near.to} width={width} live={spanIn(live, page)} ready={spanIn(ready, page)} cursor={cursorIndex >= first && cursorIndex < index ? cursor : null} pick={pick} />;
        })}
        {!pages.length && (error || searching ? (
          <Empty className={`${FOREIGN} py-10`}>
            <EmptyHeader>
              <EmptyTitle>{error ?? 'No verse has those words'}</EmptyTitle>
              {!error && <EmptyDescription>Try fewer of them, or a reference like John 3:16.</EmptyDescription>}
            </EmptyHeader>
          </Empty>
        ) : (
          <div className={`${FOREIGN} space-y-4 px-5 py-4`} aria-label="Loading">{[88, 72, 80, 64].map((w, i) => <Skeleton key={i} className="h-4" style={{ width: `${w}%` }} />)}</div>
        ))}
        {!!pages.length && !searching && ending && <div className={`${FOREIGN} px-4 py-3 text-sm text-muted-foreground`} role="status">{ending}</div>}
      </div>
      {/* The search sits under the list (owner, 29 Dec 2026: "put the Bible verse search at the bottom instead of at the top"): shadcn's InputGroup, the Bible picker as its trailing addon. */}
      <InputGroup className={`${FOREIGN} h-10 shrink-0`} data-search="">
        <InputGroupAddon align="inline-start"><MagnifyingGlass /></InputGroupAddon>
        <InputGroupInput ref={inputRef} type="text" aria-label="Find a verse" placeholder="Search a reference, range or phrase" value={query} onChange={(e) => setQuery(e.target.value)} spellCheck={false} autoComplete="off" />
        <InputGroupAddon align="inline-end">
          <Select value={version} onValueChange={setVersion}>
            <SelectTrigger size="sm" aria-label="Bible version" className="h-7 border-0 bg-transparent px-1.5 font-semibold shadow-none"><SelectValue /></SelectTrigger>
            <SelectContent className="dark" align="end">
              {(versions.includes(version) ? versions : [version, ...versions]).map((v) => <SelectItem key={v} value={v}>{v}</SelectItem>)}
            </SelectContent>
          </Select>
        </InputGroupAddon>
      </InputGroup>
      <div className="v2-vfooter"><div><Kbd className={FOREIGN}>Shift</Kbd> + click to select a range</div><div><Kbd className={FOREIGN}>Enter</Kbd> Prepare verse</div></div>
    </div>
  );
}
