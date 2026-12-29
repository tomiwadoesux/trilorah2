import { Fragment } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Toggle } from '@/components/ui/toggle';
import type { RunSegment, QueueItem } from '../run';
import { segmentIcon } from '../run/segmentTypes';
import { Calendar, ChevronDown, ChevronUp, Ellipsis, PanelLeft, Wifi } from './icons';
import { FOREIGN, Tip } from './ui';
import { Verses, type VersesProps } from './Verses';

export type LibraryView = 'Verses' | 'Schedule';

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
 * been shown. The row's buttons and the heading's are shadcn's.
 */
function Schedule({ segments, stateOf, isNow, isOpen, toggleOpen, stageItem, importProgramme, addItem }: ScheduleProps) {
  return (
    <div className="cue-manager">
      <div className="plan-heading">
        <h3>Sunday service</h3>
        <Button className={FOREIGN} variant="outline" size="xs" onClick={importProgramme}>Import</Button>
        <Button className={FOREIGN} variant="outline" size="xs" onClick={addItem}>Add item</Button>
      </div>
      <section className="plan-rows" aria-label="Order of service">
        {segments.map((segment) => {
          const open = isOpen(segment.key);
          const state = stateOf(segment);
          return (
            <Fragment key={segment.key}>
              <div className="plan-row group" data-state={state} title={segment.label}>
                <span className="screen plan-thumb noText"><span className="print" /></span>
                <div><b>{segmentIcon(segment.type, 14)}{segment.label}</b><small>{summary(segment)}</small></div>
                <em>{state === 'Live' ? <Wifi /> : state === 'Ready' ? <><i />Ready</> : null}</em>
                <Tip label="More">
                  <Button className={`${FOREIGN} opacity-0 group-hover:opacity-100 focus-visible:opacity-100`} variant="ghost" size="icon-xs" aria-label={`More for ${segment.label}`}><Ellipsis /></Button>
                </Tip>
                <Button className={FOREIGN} variant="ghost" size="icon-xs" aria-expanded={open} aria-label={`${open ? 'Hide' : 'Show'} what is in ${segment.label}`} onClick={() => toggleOpen(segment.key)}>{open ? <ChevronUp /> : <ChevronDown />}</Button>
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
        {!segments.length && (
          <Empty className={`${FOREIGN} py-10`}>
            <EmptyHeader>
              <EmptyTitle>No order of service yet</EmptyTitle>
              <EmptyDescription>Import a programme or add an item.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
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

/*
 * The library header as the owner settled it (decisions log, "Library
 * header"): Schedule is the only button, pressed in to show the schedule and
 * pressed out to return to the verses; the collapse button at the right.
 * Both are shadcn's now, a Toggle and a Button.
 */
export function Library({ view, setView, wide, toggleWide, count, verses, schedule }: LibraryProps) {
  return (
    <section className="library">
      <header className="panel-head">
        {!wide && (
          <Toggle className={`${FOREIGN} mr-auto gap-1.5`} variant="outline" size="sm" pressed={view === 'Schedule'} onPressedChange={() => setView(view === 'Schedule' ? 'Verses' : 'Schedule')} data-open="Schedule" aria-label="Schedule">
            <Calendar />Schedule<Badge variant="secondary" className="ml-0.5 tabular-nums">{count}</Badge>
          </Toggle>
        )}
        <Tip label={wide ? 'Show the library' : 'Collapse library'}>
          <Button className={`${FOREIGN} ${wide ? 'rotate-180' : ''}`} variant="ghost" size="icon-sm" id="hideLib" aria-label={wide ? 'Show the library' : 'Collapse library'} onClick={toggleWide}><PanelLeft /></Button>
        </Tip>
      </header>
      <div className="viewbox">
        <section className="view" data-view={view === 'Schedule' ? 'Schedule' : 'Live'}>
          {view === 'Schedule' ? <Schedule {...schedule} /> : <Verses {...verses} />}
        </section>
      </div>
    </section>
  );
}
