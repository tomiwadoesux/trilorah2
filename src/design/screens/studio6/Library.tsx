import { Fragment, useLayoutEffect, useRef, type RefObject } from 'react';
import type { RunSegment, QueueItem } from '../run';
import { segmentIcon } from '../run/segmentTypes';
import { Calendar, ChevronDown, ChevronUp, Ellipsis, MagnifyingGlass, PanelLeft, Wifi } from './icons';
import type { VerseRow } from './useVerses';

export type LibraryView = 'Verses' | 'Schedule';

export interface Span { book: string; chapter: number; first: number; last: number }

const covers = (span: Span | null, row: VerseRow) =>
  !!span && span.book === row.book && span.chapter === row.chapter && row.verse >= span.first && row.verse <= span.last;

interface VersesProps {
  rows: VerseRow[];
  searching: boolean;
  title: string;
  query: string;
  setQuery: (text: string) => void;
  inputRef: RefObject<HTMLInputElement | null>;
  versions: string[];
  version: string;
  setVersion: (v: string) => void;
  cursor: number;
  locate: { verse: number; end: number } | null;
  live: Span | null;
  ready: Span | null;
  pick: (row: VerseRow, extend: boolean) => void;
  error: string | null;
}

/*
 * The Verses library as the owner settled it (decisions log, "Library,
 * Verses"): one search line with the Bible beside it and nothing else above
 * the rows; every row carries its whole reference; a row that is up reads
 * in the live colour with the Live mark at its right; one line per verse and
 * an ellipsis, never a second line.
 */
function Verses({ rows, searching, title, query, setQuery, inputRef, versions, version, setVersion, cursor, locate, live, ready, pick, error }: VersesProps) {
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = list.current;
    if (!node) return;
    const index = cursor >= 0 ? cursor : locate && !searching ? rows.findIndex((r) => r.verse === locate.verse) : -1;
    if (index < 0) { if (!searching) node.scrollTop = 0; return; }
    const row = node.children[index] as HTMLElement | undefined;
    if (!row) return;
    const offset = row.offsetTop - node.scrollTop;
    if (index === 0) node.scrollTop = 0;
    else if (offset < 0 || offset + row.offsetHeight > node.clientHeight) node.scrollTop = row.offsetTop - (node.clientHeight - row.offsetHeight) / 2;
  }, [rows, cursor, locate, searching]);

  return (
    <div className="v2-verses">
      <div className="ad-search live-find" data-search="">
        <MagnifyingGlass />
        <input ref={inputRef} type="text" aria-label="Find a verse" placeholder="Search a reference, range or phrase" value={query} onChange={(e) => setQuery(e.target.value)} spellCheck={false} autoComplete="off" />
        <label className="sk-version">
          <select aria-label="Bible version" value={version} onChange={(e) => setVersion(e.target.value)}>
            {(versions.includes(version) ? versions : [version, ...versions]).map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
          <ChevronDown data-icon="chevron-down" />
        </label>
      </div>
      <div className="ad-rows" ref={list} role="list" aria-label={searching ? 'Results' : title}>
        {rows.map((row, index) => {
          const status = covers(live, row) ? 'Live' : covers(ready, row) ? 'Ready' : '';
          return (
            <div key={row.ref + row.version} role="listitem" className="ad-row" data-status={status} data-current={cursor === index}>
              <button className="ad-pick" data-verse={row.ref} title={`Prepare ${row.ref} ${row.version}`} onClick={(e) => pick(row, e.shiftKey)}>
                <span className="ad-number">{row.ref}</span>
                <span className="ad-body"><span className="sk-row-text">{row.text}</span></span>
                {status === 'Live' && <b className="ad-live"><i /><Wifi /><span>Live</span></b>}
              </button>
            </div>
          );
        })}
        {!rows.length && <div className="ad-no-rows" style={{ padding: '18px 16px', color: 'var(--quiet)', fontSize: 13 }}>{error ?? (searching ? 'No verse has those words. Try fewer of them, or a reference like John 3:16.' : 'Loading…')}</div>}
      </div>
      <div className="v2-vfooter"><div><kbd>Shift</kbd> + click to select a range</div><div><kbd>Enter</kbd> Prepare verse</div></div>
    </div>
  );
}

interface ScheduleProps {
  segments: RunSegment[];
  stateOf: (segment: RunSegment) => 'Live' | 'Ready' | 'Done' | '';
  isNow: (item: QueueItem) => boolean;
  isOpen: (key: string) => boolean;
  toggleOpen: (key: string) => void;
  stageItem: (item: QueueItem) => void;
  importProgramme: () => void;
  addItem: () => void;
}

const summary = (segment: RunSegment) => {
  const n = segment.items.length;
  if (!n) return 'Nothing queued';
  const kinds = new Set(segment.items.map((i) => i.source));
  const word = kinds.size === 1 ? { scripture: 'reading', song: 'song', media: 'picture', presentation: 'slide', note: 'note' }[segment.items[0].source] : 'item';
  return `${n} ${word}${n === 1 ? '' : 's'}`;
};

/*
 * The Schedule library: the order of service, one row per segment, its
 * contents in a tray under it when opened. The owner has not chosen between
 * the Ledger and Up next drawings yet (decisions log, "Library, Schedule"),
 * so this is the handoff's plan rows on the real run: no clock times, no
 * numbers, an icon per segment, and a row dims once everything in it has
 * been shown.
 */
function Schedule({ segments, stateOf, isNow, isOpen, toggleOpen, stageItem, importProgramme, addItem }: ScheduleProps) {
  return (
    <div className="cue-manager">
      <div className="plan-heading"><h3>Sunday service</h3><button onClick={importProgramme}>Import</button><button onClick={addItem}>Add item</button></div>
      <section className="plan-rows" aria-label="Order of service">
        {segments.map((segment) => {
          const open = isOpen(segment.key);
          const state = stateOf(segment);
          return (
            <Fragment key={segment.key}>
              <div className="plan-row" data-state={state} title={segment.label}>
                <span className="screen plan-thumb noText"><span className="print" /></span>
                <div><b>{segmentIcon(segment.type, 14)}{segment.label}</b><small>{summary(segment)}</small></div>
                <em>{state === 'Live' ? <Wifi /> : state === 'Ready' ? <><i />Ready</> : null}</em>
                <button aria-label={`More for ${segment.label}`} title="More"><Ellipsis /></button>
                <button className="plan-fold" aria-expanded={open} aria-label={`${open ? 'Hide' : 'Show'} what is in ${segment.label}`} onClick={() => toggleOpen(segment.key)}>{open ? <ChevronUp /> : <ChevronDown />}</button>
              </div>
              {open && segment.items.length > 0 && (
                <div className="plan-peek" aria-label={`In ${segment.label}`}>
                  {segment.items.map((item) => (
                    <figure key={item.key} className={isNow(item) ? 'now' : ''} onClick={() => stageItem(item)} title={`Prepare ${item.label}`}>
                      <span className="screen plan-thumb"><span className="print">{item.preview && <img alt="" src={item.preview} />}</span><span className="caption"><span>{item.quote ?? item.lines?.[0] ?? item.label}</span></span></span>
                      <figcaption>{item.label}</figcaption>
                    </figure>
                  ))}
                </div>
              )}
            </Fragment>
          );
        })}
        {!segments.length && <div style={{ padding: '18px 16px', color: 'var(--quiet)', fontSize: 13 }}>No order of service yet. Import a programme or add an item.</div>}
      </section>
    </div>
  );
}

export interface LibraryProps {
  view: LibraryView;
  setView: (v: LibraryView) => void;
  wide: boolean;
  toggleWide: () => void;
  count: number;
  verses: VersesProps;
  schedule: ScheduleProps;
}

export function Library({ view, setView, wide, toggleWide, count, verses, schedule }: LibraryProps) {
  return (
    <section className="library">
      <header className="panel-head">
        <button data-open="Schedule" className={'plain' + (view === 'Schedule' ? ' current' : '')} aria-pressed={view === 'Schedule'} onClick={() => setView(view === 'Schedule' ? 'Verses' : 'Schedule')}>
          <span className="glyph"><Calendar /></span>Schedule <span className="count">{count}</span>
        </button>
        <i className="sep" />
        <button id="hideLib" className="plain" title={wide ? 'Show the library' : 'Collapse library'} aria-label={wide ? 'Show the library' : 'Collapse library'} onClick={toggleWide}><PanelLeft /></button>
      </header>
      <div className="viewbox">
        <section className="view" data-view={view === 'Schedule' ? 'Schedule' : 'Live'}>
          {view === 'Schedule' ? <Schedule {...schedule} /> : <Verses {...verses} />}
        </section>
      </div>
    </section>
  );
}
