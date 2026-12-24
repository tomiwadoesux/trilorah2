import { createContext, useContext, useState, type ReactNode } from 'react';
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, CloseIcon, MicIcon, MicOffIcon,
  PlayIcon, SearchIcon, UndoIcon } from '../../../ui/icons';
import { versionLabel } from '../../../../shared/bibleVersions';
import { describe, libraryRows, versions, type Version, type Slide } from '../rehearsal';
import type { ConsoleProps } from '../ConsolePopup';

// Keep rehearsal state above the picker so that changing the hardware
// doesn't reset the passage, the mic, the search or the undo snapshot.
export function useControls(props: ConsoleProps) {
  const [term, setTerm] = useState('');
  const [index, setIndex] = useState(0);
  const searching = !!term.trim();
  const results = searching ? libraryRows('Verses', props.version, '', term) : [];
  const candidate = results[index];
  const offer = !props.ready && !searching && props.caught.label !== props.output.label ? props.caught : undefined;
  const preview = searching ? candidate : props.ready ? props.draft : offer;
  function search(text: string) {
    setTerm(text);
    setIndex(0);
  }
  function stage(item: Slide) {
    search('');
    props.onStage(item);
  }
  function shift(direction: number) {
    const i = index + direction;
    if (searching) {
      if (results[i]) setIndex(i);
    } else {
      const item = direction < 0 ? props.back : props.forward;
      if (item) stage(item);
    }
  }
  return { ...props, search, term, searching, stage, shift, preview,
    prev: searching ? results[index - 1] : props.back,
    next: searching ? results[index + 1] : props.forward,
    choice: candidate ?? offer,
    cue: searching ? results.length ? 'Match ' + (index + 1) + '/' + results.length : 'Search' : offer ? 'Caught' : 'Next',
    empty: searching ? 'No matches' : 'Nothing staged',
    changeVersion: (value: Version) => { setIndex(0); props.onVersion(value); },
  };
}
export const Controls = createContext<ReturnType<typeof useControls> | null>(null);
export const useDeck = () => useContext(Controls)!;

export function Readout({ live = false }: { live?: boolean }) {
  const { output, preview, cleared, cue, empty } = useDeck();
  const item = live ? output : preview;
  const label = live ? cleared ? 'Cleared' : 'On air' : cue;
  return <div className={live ? 'ds-air' : 'ds-cue'} data-quiet={live ? cleared : !item} role="status">
    <span>{label}</span>
    <b>{item?.label ?? empty}</b>
    {item?.version && <small>{item.version}</small>}
  </div>;
}

export function Copy() {
  const { preview } = useDeck();
  return <p className="ds-text" key={preview && describe(preview)}>{preview?.text}</p>;
}

export function Mic({ children }: { children?: ReactNode }) {
  const { listening, onMic } = useDeck();
  const label = listening ? 'Pause listening' : 'Resume listening';
  return <button className="ds-mic" type="button" title={label} aria-label={label}
    data-on={listening} onClick={onMic}>
    {children}
    <span>{listening ? <MicIcon size={15} /> : <MicOffIcon size={15} />}{listening ? 'Listening' : 'Mic off'}</span>
  </button>;
}

export function VersionDial({ children }: { children?: ReactNode }) {
  const { version, changeVersion } = useDeck();
  return <label className="ds-version" title="Bible version">
    {children}{version}<ChevronDownIcon size={14} />
    <select aria-label="Bible version" value={version} onChange={e => changeVersion(e.target.value as Version)}>
      {versions.map(v => <option key={v} value={v}>{versionLabel(v)}</option>)}
    </select>
  </label>;
}

export function Lookup({ separateDial = false }: { separateDial?: boolean }) {
  const { term, search, choice, stage, shift } = useDeck();
  return <div className="ds-search">
    <label className="ds-field">
      <SearchIcon size={16} />
      <input aria-label="Search rehearsal items" placeholder="Verse, lyric or slide" value={term}
        type="search" onChange={event => search(event.target.value)}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === 'Escape' && term) { event.preventDefault(); search(''); }
          if (event.key === 'Enter' && choice) stage(choice);
          if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            shift(event.key === 'ArrowUp' ? -1 : 1);
          }
        }} />
    </label>
    {!separateDial && <VersionDial />}
    <button type="button" className="ds-stage" disabled={!choice} title={choice && 'Stage ' + describe(choice)}
      onClick={() => choice && stage(choice)}>Stage</button>
  </div>;
}

export function Arrows() {
  const { searching, shift, prev, next } = useDeck();
  return <>
    <button type="button" className="ds-back" disabled={!prev} onClick={() => shift(-1)}
      title={prev && describe(prev)} aria-label={searching ? 'Previous match' : 'Stage previous'}>
      <ChevronLeftIcon size={23} />
    </button>
    <button type="button" className="ds-forward" disabled={!next} onClick={() => shift(1)}
      title={next && describe(next)} aria-label={searching ? 'Next match' : 'Stage next'}>
      <ChevronRightIcon size={23} />
    </button>
  </>;
}

export function Recovery() {
  const { onUndo, previous, cleared, onClear, output } = useDeck();
  return <>
    <button type="button" className="ds-undo" onClick={onUndo} disabled={!previous || cleared}
      title={previous ? 'Restore ' + describe(previous) : 'No previous send'}><UndoIcon size={16} />Undo</button>
    <button type="button" className="ds-clear" onClick={onClear} title={cleared ? 'Restore ' + describe(output) : 'Clear the wall'}>
      {cleared ? 'Restore' : 'Clear'}</button>
  </>;
}

export function Take() {
  const { ready, searching, draft, onSend } = useDeck();
  return <button className="ds-send" type="button" disabled={!ready || searching} onClick={onSend}
    title={searching ? 'Stage your match first' : ready ? 'Go live with ' + describe(draft) : 'Stage the next item first'}>
    <PlayIcon size={18} />Go live
  </button>;
}

export function Dismiss() {
  const { onClose } = useDeck();
  return <button className="ds-exit" type="button" title="Close console" aria-label="Close console" onClick={onClose}>
    <CloseIcon size={18} />
  </button>;
}
