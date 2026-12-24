import { useCallback, useId, useLayoutEffect, useRef, useState, type ComponentType } from 'react';
import {
  CheckIcon, ChevronLeftIcon, ChevronRightIcon, CloseIcon,
  MicIcon, PauseIcon, PencilIcon, PlayIcon, SearchIcon, SoundwaveIcon, UndoIcon,
} from '../../ui/icons';
import { MakerReturn } from './MakerReturn';
import { BibleSelector, Key } from './Key';
import { usePeek } from './usePeek';
import type { Profile } from './HardwareStudy';
import {
  changeVersion, describe, initialFrame, libraryRows, looks, rehearsalVersion, sameFrame, sourceFor, tabs, verse,
  type Frame, type Library, type Slide, type Version,
} from './rehearsal';
import '../../ui/console/palette.css';
import './operator.css';
import './hardware.css';
import { ConsolePopup, type ConsoleProps } from './ConsolePopup';

const views = ['Live', 'Maker'] as const;
const catches = [
  { ref: 'Romans 8:28', line: 'Keep your finger there, because Paul picks it right back up in Romans 8:28.' },
  { ref: 'Psalm 23:1', line: 'Think of how David opens Psalm 23.' },
  { ref: 'John 3:16', line: 'Turn with me to John 3:16.' },
] as const;

function TabBank<T extends string>({ name, options, active, onSelect }: {
  name: string; options: readonly T[]; active: T; onSelect: (value: T) => void;
}) {
  return <div className="op-tabs" role="group" aria-label={name}>
    {options.map((option, i) => <button key={option} type="button" className="op-tab"
      aria-pressed={active === option} onClick={() => onSelect(option)}
      title={option === 'Maker' ? 'Edit the draft · Hold P from Live to peek' : undefined}
      onKeyDown={event => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        const next = (i + (event.key === 'ArrowLeft' ? -1 : 1) + options.length) % options.length;
        (event.currentTarget.parentElement?.children[next] as HTMLButtonElement).focus();
        onSelect(options[next]);
      }}>
      {option === 'Live' && <i className="op-lamp" />}
      {option === 'Maker' && <PencilIcon size={14} />}
      {option}
    </button>)}
  </div>;
}

function Picture({ frame, blank, closeUp, signal }: {
  frame: Frame; blank: boolean; closeUp: boolean; signal: number;
}) {
  const well = useRef<HTMLDivElement>(null);
  // Fit the longest sample and the largest fader setting against the actual
  // monitor. The operator bezel and its countdown never enter this element.
  useLayoutEffect(() => {
    const el = well.current!;
    const fit = () => {
      if (!el.clientWidth) return;
      const unit = closeUp ? 'px' : 'cqw';
      let size = (closeUp ? 17 : 5.1) * frame.size / 100;
      el.style.fontSize = size + unit;
      while (el.scrollHeight > el.clientHeight && size > (closeUp ? 12 : 2.6)) {
        size -= closeUp ? .5 : .1;
        el.style.fontSize = size + unit;
      }
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, [frame, blank, closeUp]);
  return <div className="op-glass">
    {signal > 0 && <i key={signal} className="op-signal" aria-hidden />}
    <div className="op-picture" ref={well} data-look={blank ? 'Cleared' : frame.look}>
      {blank ? <span className="op-sr">Screen cleared</span>
        : <><p>{frame.text}</p><small>{describe(frame)}</small></>}
    </div>
  </div>;
}

export function OperatorDesk({ study, startInConsole = false, popup: Popup = ConsolePopup }: {
  study?: { profile: Profile; closeUp: boolean };
  startInConsole?: boolean;
  popup?: ComponentType<ConsoleProps>;
}) {
  const { profile = 'sculpted', closeUp = false } = study ?? {};
  const [view, setView] = useState<typeof views[number]>('Live');
  const [library, setLibrary] = useState<Library>('Verses');
  const [chapter, setChapter] = useState('John 3');
  const [query, setQuery] = useState('');
  const [version, setVersion] = useState<Version>(rehearsalVersion);
  const [draft, setDraft] = useState<Frame>(startInConsole && Popup === ConsolePopup
    ? initialFrame : { ...initialFrame, ...verse('John 3:17', rehearsalVersion) });
  const [output, setOutput] = useState(initialFrame);
  const [previous, setPrevious] = useState<Frame | null>(null);
  const [cleared, setCleared] = useState(false);
  const [listening, setListening] = useState(true);
  const [signal, setSignal] = useState(0);
  const [transcript, setTranscript] = useState(false);
  const [consoleOpen, setConsoleOpen] = useState(startInConsole);
  const [showStudy, setShowStudy] = useState(startInConsole && Popup !== ConsolePopup);
  const Panel = showStudy ? Popup : ConsolePopup;
  const consoleKey = useRef<HTMLButtonElement>(null);
  const transcriptId = useId();
  const monitor = useRef<HTMLElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const { peeking, releasePeek } = usePeek(view === 'Live' && !consoleOpen);
  const maker = view === 'Maker' || peeking;
  const rows = libraryRows(library, version, chapter, query);
  const index = rows.findIndex(row => row.label === draft.label);
  // Clear preserves both frames. Restore brings back the last output,
  // and Go live is reserved for an actual change to the prepared frame.
  const ready = !sameFrame(output, draft);
  const sample = catches[signal % catches.length];
  const catchItem = verse(sample.ref, version);
  const caught = draft.label === catchItem.label;
  const lookChanged = draft.look !== output.look || draft.size !== output.size;
  const canChangeVersion = library === 'Verses' || library === 'Run of show' || !!query.trim() || !!draft.version;

  // This is a view switch only. Don't unmount a focused editor and leave
  // keyboard users at the start of the document or on a different action.
  const returnToLive = useCallback(() => {
    if (monitor.current?.contains(document.activeElement)) {
      monitor.current.querySelector<HTMLButtonElement>('.op-tab')?.focus({ preventScroll: true });
    }
    setView('Live');
  }, []);

  function stage(row: Slide) {
    setDraft({ ...row, look: draft.look, size: draft.size });
  }
  function stageFromConsole(row: Slide) {
    // After a search, the rocker should step through the source, even if
    // only one result matched the operator's full reference.
    if (row.version) setChapter(row.label.split(':')[0]);
    selectLibrary(sourceFor(row));
    stage(row);
  }
  function stageCatch() {
    setLibrary('Verses');
    setChapter(sample.ref.split(':')[0]);
    setQuery('');
    stage(catchItem);
  }
  function chooseVersion(next: Version) {
    setVersion(next);
    setDraft(current => changeVersion(current, next));
  }
  function send() {
    if (!ready || peeking) return;
    setPrevious(output);
    setOutput(draft);
    setCleared(false);
    setView('Live');
  }
  function undo() {
    if (!previous) return;
    setOutput(previous);
    setPrevious(null);
    setCleared(false);
  }
  function selectLibrary(next: Library) {
    setLibrary(next);
    setQuery('');
  }
  const neighbors = [
    { label: 'Stage previous', row: rows[index < 0 ? rows.length - 1 : index - 1], Icon: ChevronLeftIcon },
    { label: 'Stage next', row: rows[index + 1], Icon: ChevronRightIcon },
  ];
  const rocker = <div className="op-rocker">
    {neighbors.map(({ label, row, Icon }) => <Key key={label} aria-label={label} disabled={!row}
      title={row && 'Stage ' + describe(row)} onClick={() => stage(row)}>
      <Icon size={16} />
    </Key>)}
  </div>;
  useLayoutEffect(() => {
    const pane = list.current;
    const row = pane?.querySelector<HTMLButtonElement>('[aria-pressed=true]');
    if (!pane || !row) return;
    const reveal = () => {
      const below = row.offsetTop + row.offsetHeight - pane.clientHeight;
      if (row.offsetTop < pane.scrollTop) pane.scrollTop = row.offsetTop;
      else if (below > pane.scrollTop) pane.scrollTop = Math.min(row.offsetTop, below);
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(pane);
    observer.observe(row);
    return () => observer.disconnect();
  }, [index, library, query, version, closeUp]);

  return <>
  <main className="op-rehearsal" aria-label="Trilorah operator rehearsal" data-profile={profile} data-closeup={closeUp}>
    <div className="op-desk" data-maker={maker} data-listening={listening}>
      <header className="op-header">
        <span className="op-brand"><i className="op-jewel" aria-hidden />Trilorah</span>
        {!closeUp && <Key className="op-console-key" ref={consoleKey} aria-haspopup="dialog"
          onClick={() => { releasePeek(); setConsoleOpen(true); }}>Console</Key>}
        <div className="op-input">
          <div className="op-lcd op-audio">
            <MicIcon size={16} /><i className="op-meter" aria-hidden />
            {listening ? 'Listening' : 'Paused'}
          </div>
          <Key className="op-mic" onClick={() => setListening(!listening)}
            title={listening ? 'Pause listening' : 'Resume listening'}
            aria-label={listening ? 'Pause listening' : 'Resume listening'}>
            {listening ? <PauseIcon size={15} /> : <PlayIcon size={15} />}
            <i className="op-light-slot" aria-hidden />
          </Key>
          <Key className="op-read" aria-expanded={transcript} aria-controls={transcriptId}
            onClick={() => setTranscript(!transcript)}>Transcript</Key>
        </div>
        <div className="op-output">
          <div className="op-lcd op-air" data-cleared={cleared} role="status">
            <i className="op-lamp" /><b>{cleared ? 'Cleared' : 'On air'}</b>
            <span>{describe(output)}</span>
          </div>
          {previous && !cleared && <Key onClick={undo}
            title={'Undo send · ' + describe(previous)} aria-label={'Undo send, restore ' + describe(previous)}>
            <UndoIcon size={15} /> Undo
          </Key>}
          <Key className="op-clear" onClick={() => setCleared(!cleared)}
            title={cleared ? 'Restore ' + describe(output) : 'Clear the wall and keep the draft'}>
            {cleared ? 'Restore' : 'Clear'}
          </Key>
        </div>
      </header>
      <div className="op-body">
        {!closeUp && <section className="op-library op-module" aria-label="Library">
          <div className="op-rail">
            <TabBank name="Library" active={library} options={tabs} onSelect={selectLibrary} />
          </div>
          <div className="op-tools">
            <label className="op-find">
              <SearchIcon size={16} />
              <input type="search" value={query} onChange={event => setQuery(event.target.value)}
                aria-label="Search rehearsal items" placeholder="Verse, lyric or slide"
                onKeyDown={event => {
                  if (event.key === 'Enter' && rows[0]) stage(rows[0]);
                  if (event.key === 'ArrowDown') list.current?.querySelector('button')?.focus();
                }} />
            </label>
            {canChangeVersion && <BibleSelector value={version} onChange={chooseVersion} />}
          </div>
          <div ref={list} className="op-list">
            {rows.map((row, i) => {
              const isCurrent = !cleared && row.label === output.label && row.version === output.version;
              const next = i === index;
              return <button type="button" key={row.label} aria-pressed={next} onClick={() => stage(row)}
                title={'Stage ' + describe(row)}
                onKeyDown={event => {
                  if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
                  event.preventDefault();
                  const j = i + (event.key === 'ArrowDown' ? 1 : -1);
                  if (rows[j]) {
                    stage(rows[j]);
                    (list.current?.children[j] as HTMLButtonElement)?.focus({ preventScroll: true });
                  }
                }}>
                <b>{row.label}</b>
                <span>{row.text}</span>
                <small data-air={isCurrent}>{isCurrent ? 'Live' : next ? 'Next' : ''}</small>
              </button>;
            })}
            {rows.length === 0 && <div className="op-empty">No matching samples.
              <Key onClick={() => setQuery('')}>Clear search</Key>
            </div>}
          </div>
        </section>}

        <section className="op-monitor op-module" ref={monitor} aria-label="Shared monitor">
          <div className="op-rail">
            <TabBank name="Monitor view" active={maker ? 'Maker' : 'Live'} options={views}
              onSelect={next => { releasePeek(); setView(next); }} />
            {peeking ? <span className="op-return" role="status">Peek · Draft only</span> :
              maker ? !consoleOpen && <MakerReturn onReturn={returnToLive} /> :
              cleared && <span className="op-wall-label">Screen cleared</span>}
            {closeUp && draft.version && <BibleSelector value={version} onChange={chooseVersion} />}
          </div>
          <Picture frame={maker ? draft : output} blank={!maker && cleared} closeUp={closeUp} signal={signal} />
          <span className="op-sr" role="status">Caught {sample.ref}</span>
          <div className="op-inspector">
            {view === 'Maker' ? <>
              <div className="op-swatches" role="group" aria-label="Draft background">
                {looks.map(look => <button key={look} type="button" data-look={look}
                  aria-label={look} aria-pressed={look === draft.look} title={look}
                  onClick={() => setDraft({ ...draft, look })}>
                  {look === draft.look && <CheckIcon size={16} />}
                </button>)}
              </div>
              <label className="op-fader">Aa
                <input type="range" aria-label="Draft text size" min="80" max="120" step="5" value={draft.size}
                  aria-valuetext={draft.size + '%'} onChange={event => setDraft({ ...draft, size: event.target.valueAsNumber })} />
                <output>{draft.size}%</output>
              </label>
              <Key disabled={!lookChanged}
                onClick={() => setDraft({ ...draft, look: output.look, size: output.size })}>Reset look</Key>
            </> : <>
              <SoundwaveIcon size={17} /><span>Caught</span><b>{catchItem.label}</b>
              <Key className="op-catch" onClick={stageCatch} disabled={caught}>
                {caught ? 'Staged' : 'Stage'}
              </Key>
            </>}
          </div>
          <div className="op-transport">
            {rocker}
            <div className="op-lcd op-next" role="status">
              <small>Next</small>
              <strong>{ready ? describe(draft) : 'Nothing staged'}</strong>
              {lookChanged && <i className="op-chip" aria-label={'Draft appearance ' + draft.look + ', ' + draft.size + '%'} data-look={draft.look} />}
            </div>
            <Key className="op-send" disabled={!ready || peeking}
              aria-label={ready ? 'Go live with ' + describe(draft) : 'Go live'} onClick={send}>
              <PlayIcon size={14} />Go live
            </Key>
          </div>
        </section>
      </div>
      <div className="op-transcript" hidden={!transcript} id={transcriptId}>
        <Key aria-label="Close transcript" onClick={() => setTranscript(false)}><CloseIcon size={14} /></Key>
        <b>Transcript</b> {sample.line} {catchItem.text}
      </div>
    </div>
    {consoleOpen && <Panel back={neighbors[0].row} forward={neighbors[1].row}
      draft={draft} output={output} previous={previous} cleared={cleared} ready={ready} caught={catchItem}
      version={version} onVersion={chooseVersion} onStage={stageFromConsole}
      transcript={sample.line} listening={listening} onMic={() => setListening(!listening)}
      onUndo={undo} onClear={() => setCleared(!cleared)} onSend={send}
      onClose={() => { setConsoleOpen(false); setShowStudy(false); }} returnFocus={consoleKey} />}
  </main>
  {study && <div className="hw-legend hw-try">
    <h2>Key profile</h2>
    <span>Hold <kbd>P</kbd> in Live to peek at Maker. Release to return.</span>
    <button type="button" disabled={!listening} onClick={() => setSignal(value => value + 1)}
      title={listening ? 'Flash the bezel without staging the verse' : 'Resume listening to test a catch'}>
      <SoundwaveIcon size={16} /> Simulate catch
    </button>
  </div>}
  </>;
}
