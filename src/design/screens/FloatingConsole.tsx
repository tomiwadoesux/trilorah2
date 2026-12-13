import { useEffect, useState, type ReactNode } from 'react';
import { setVersionCredits, versionCredit, versionOptions, versionRowOptions } from '../../../shared/bibleVersions';
import type { ControlCommand, ControlResult, ControlSnapshot, ControlTarget, ControlVerse } from '../../../shared/control/schema';
import { BookIcon, BroadcastIcon, ChevronDownIcon, NoteIcon } from '../../ui/icons';
import { ConsoleFace } from '../../ui/console/ConsoleFace';
import { ConsolePanel } from '../../ui/console/ConsolePanel';
import { useScriptureFindStore } from '../../stores/scriptureFindStore';
import { EngineProvider, useEngine } from './engine';
import { ProjectorProvider } from './projector';
import { RunProvider } from './run';
import { ScriptureFindOverlay, ScriptureSearch } from './ScriptureCatches';
import { ScriptureTools } from './ScriptureTools';
import { CatchesPane } from './CatchesPane';
import './floatingConsole.css';

type Row = { id: number; kind: 'in' | 'ok' | 'err' | 'note'; text: string };
type Props = {
  snap: ControlSnapshot | null;
  run: (command: ControlCommand, opts?: { quiet?: boolean }) => Promise<ControlResult | null>;
  say: (kind: Row['kind'], text: string) => void;
  log: Row[];
  heard?: string;
  holding: string | null;
  targets: ControlTarget[];
  screenPicker: ReactNode;
  teachPanel: ReactNode;
  closeTeach: () => void;
  refOf: (item?: ControlVerse | null) => string | null;
};
type Panel = 'screen' | 'song' | 'catches' | 'activity';

function CatchCount() {
  const { proposals } = useEngine();
  return proposals.length ? <b>{proposals.length}</b> : null;
}

// The version key only affects the next reference. It never sets the
// service default or changes a live verse in place.
function usePopupVersions() {
  const [names, setNames] = useState(new Map<string, string>());
  const [session, setSession] = useState('');
  const [chosen, choose] = useState('');
  useEffect(() => {
    const api = window.api;
    if (!api) return;
    let active = true;
    const load = async () => {
      const list = await api.getBibleVersions?.().catch(() => null);
      if (list?.versions?.length) {
        if (!active) return;
        setVersionCredits(list.versions);
        const items = versionRowOptions(list.versions).filter(row => !row.disabled);
        setNames(new Map(items.map(row => [row.value, row.hint])));
      } else {
        const installed = await api.getAvailableVersions?.().catch(() => []);
        if (active && installed) setNames(new Map(versionOptions(installed).map(row => [row.value, row.hint])));
      }
    };
    void load();
    void api.getSessionVersion?.().then(v => { if (active) setSession(v); }).catch(() => undefined);
    const off = api.onVersionChanged?.(v => { setSession(v); choose(''); });
    const unsubscribe = api.onEngineEvent?.('on-bible-versions-changed', load);
    return () => { active = false; off?.(); unsubscribe?.(); };
  }, []);
  const current = names.has(chosen) ? chosen : session;
  return { names, choose, current };
}

export default function FloatingConsole({ snap, run, say, log, heard, holding, targets, screenPicker,
  teachPanel, closeTeach, refOf }: Props) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const [reference, setReference] = useState('');
  const [song, setSong] = useState('');
  const [songError, setSongError] = useState('');
  const [content, setContent] = useState('');
  const versions = usePopupVersions();

  useEffect(() => {
    const api = window.api;
    if (!api) return;
    let reading = true;
    void api.getLiveContent?.().then(value => { if (reading) setContent(value?.title || ''); }).catch(() => undefined);
    const update = () => { void run({ kind: 'status' }, { quiet: true }); };
    const show = (title: string) => { reading = false; setContent(title); update(); };
    const off = [
      api.onLiveContent?.(item => show(item.title || item.label || '')),
      api.onShowMedia?.((path, kind) => show(path.split(/[\\/]/).pop() || (kind === 'video' ? 'Video' : 'Photo'))),
      api.onShowCleanBackground?.(() => show('')),
      api.onVerseAutoDismiss?.(update),
      api.onVerseDetected?.(item => {
        if (!item.isPreview) { reading = false; setContent(''); }
      }),
      api.onScreenState?.(update),
    ];
    return () => { reading = false; off.forEach(stop => stop?.()); };
  }, [run]);

  const onApp = !!snap && snap.target !== 'trilorah';
  const target = targets.find(t => t.id === snap?.target)?.name ?? snap?.target ?? 'Trilorah';
  const listening = !!snap?.listening;
  const connected = !!snap;
  const preview = snap?.preview;
  // Taught apps store the search text (including song titles) in book,
  // with chapter zero and the app name in place of a Bible translation.
  const describe = (item?: ControlVerse | null) => item?.chapter === 0 ? item.book : refOf(item);
  const next = describe(preview);
  const live = describe(snap?.live);
  const held = !onApp && snap?.screen && snap.screen !== 'live' ? snap.screen : null;
  const wall = live || (!onApp && content) || (onApp ? target : 'No verse');
  const last = log.at(-1);
  const stagedVersion = !onApp && !reference.trim() && preview?.version;
  const version = stagedVersion || versions.current || (!onApp && snap?.live?.version) || '';
  const credit = versionCredit(preview?.version);
  const close = () => {
    if (teachPanel) closeTeach();
    if (panel === 'catches') useScriptureFindStore.getState().close();
    setPanel(null);
  };
  const dispatch = (label: string, command: ControlCommand) => {
    say('in', '› ' + label);
    return run(command);
  };
  const press = (label: string, command: ControlCommand, title?: string) => ({
    label, title, disabled: !connected, press: () => void dispatch(label, command),
  });
  function stage(take: boolean) {
    const text = reference.trim();
    if (!connected || (!text && !take)) return;
    const command: ControlCommand = !text ? { kind: 'live.take' } :
      { kind: take ? 'live.take' : 'scripture.stage', reference: text, version: version || undefined };
    void dispatch((take ? 'Take ' : 'Stage ') + text, command).then(result => {
      if (result?.ok) setReference(current => current === reference ? '' : current);
    });
  }
  function changeVersion(code: string) {
    if (onApp || !next || reference.trim()) { versions.choose(code); return; }
    void dispatch('Stage ' + next + ' · ' + code, { kind: 'scripture.stage', reference: next, version: code })
      .then(result => { if (result?.ok) versions.choose(result.staged?.version || code); });
  }
  function stageSong() {
    const title = song.trim();
    if (!title || !onApp) return;
    void dispatch('Song ' + title, { kind: 'song.stage', title }).then(result => {
      if (result?.ok) {
        setSong(current => current === song ? '' : current);
        setPanel(current => current === 'song' ? null : current);
      } else setSongError(result?.error || 'Could not stage the song.');
    });
  }

  return <main className="tc-console tc-floating">
    <div className="tc-stack">
      <ConsoleFace
        wall={{ label: held ? 'Screen' : 'On air', name: !connected ? 'Disconnected' : held || wall,
          version: !held && !onApp && live ? snap?.live?.version : undefined, quiet: !!held || !connected || (!live && !content && !onApp) }}
        cue={{ label: 'Next', name: next || 'Nothing staged', version: onApp ? undefined : preview?.version, quiet: !preview }}
        detail={holding || (preview ? [preview.text, credit].filter(Boolean).join(' · ') : '')}
        mic={{ ...press(listening ? 'Pause listening' : 'Resume listening', { kind: listening ? 'listen.stop' : 'listen.start' }), listening }}
        recover={press('Put back', { kind: 'live.restore' }, 'Restore what was on screen before this verse')}
        clear={press('Clear', { kind: 'live.clear' }, 'Clear the screen')}
        back={press('Previous', { kind: 'live.previous' }, 'Previous on ' + target)}
        forward={press('Next', { kind: 'live.next' }, 'Next on ' + target)}
        take={{ ...press('Go live', { kind: 'live.take' }, next ? 'Go live with ' + next : 'Take the staged item on ' + target),
          disabled: !connected || (!onApp && !preview) }}
        stage={{ label: 'Stage', title: 'Enter to stage · Ctrl or ⌘ + Enter to go live', disabled: !connected || !reference.trim(), press: () => stage(false) }}
        input={{
          'aria-label': 'Scripture reference to stage', value: reference, placeholder: 'Verse · John 3:16',
          onChange: e => setReference(e.target.value),
          onKeyDown: e => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === 'Enter') { e.preventDefault(); stage(e.ctrlKey || e.metaKey); }
            if (e.key === 'Escape') { e.preventDefault(); setReference(''); e.currentTarget.blur(); }
          },
        }}
        version={version} versions={[...versions.names.keys()]} versionNames={versions.names}
        onVersion={changeVersion} onClose={() => window.close()} />

      <EngineProvider>
        <div className="tc-dock">
          <button type="button" className="tc-key tc-target" aria-label={'Screen · ' + target}
            title={'Screen · ' + target} onClick={() => setPanel('screen')}>
            <BroadcastIcon size={16} /><span>{target}</span><ChevronDownIcon size={12} />
          </button>
          <button type="button" className="tc-key" onClick={() => { setSongError(''); setPanel('song'); }}><NoteIcon size={15} /> Song</button>
          <button type="button" className="tc-key" onClick={() => setPanel('catches')}><BookIcon size={15} /> Catches <CatchCount /></button>
          <button type="button" className="tc-status" aria-label="Recent console activity" data-error={last?.kind === 'err'}
            onClick={() => setPanel('activity')}>
            <span role="log" aria-live="polite">{holding || last?.text || (connected ? snap.asrStatus || 'Ready' : 'Console disconnected')}</span>
            {heard && <span>{heard}</span>}
          </button>
        </div>
        <ConsolePanel title="Catches" open={panel === 'catches'} close={close} wide>
          <ProjectorProvider>
            <RunProvider>
              <div className="tc-catches">
                <ScriptureSearch />
                <ScriptureTools><CatchesPane /></ScriptureTools>
                {panel === 'catches' && <ScriptureFindOverlay />}
              </div>
            </RunProvider>
          </ProjectorProvider>
        </ConsolePanel>
      </EngineProvider>

      <ConsolePanel title={teachPanel ? 'Teach an app' : 'Screen'} open={panel === 'screen'} close={close} wide>
        {teachPanel ? <div className="tc-teach">{teachPanel}</div> :
          <div className="tc-targets">
            {screenPicker}
            {onApp && <button type="button" className="tc-key" aria-pressed={!!snap.follow}
              title={'Type spoken references into ' + target + ' as they are heard'}
              onClick={() => void dispatch('Follow ' + (snap.follow ? 'off' : 'on'), { kind: 'target.follow', on: !snap.follow })}>
              Follow {snap.follow ? 'on' : 'off'}
            </button>}
          </div>}
      </ConsolePanel>
      <ConsolePanel title={onApp ? 'Stage a song' : 'Songs'} open={panel === 'song'} close={close}>
        <form className="tc-song" onSubmit={e => { e.preventDefault(); stageSong(); }}>
          {onApp ? <>
            <input aria-label="Song title to stage" placeholder="Song title" value={song}
              data-focus onChange={e => { setSong(e.target.value); setSongError(''); }} />
            <button className="tc-key" disabled={!song.trim()} type="submit">Stage</button>
            {songError && <p role="alert">{songError}</p>}
          </> : <>
            <p>Use the Songs tab to stage a song on Trilorah’s wall.</p>
            <button className="tc-key" type="button" onClick={() => setPanel('screen')}>Choose another screen</button>
          </>}
        </form>
      </ConsolePanel>
      <ConsolePanel title="Recent activity" open={panel === 'activity'} close={close} wide>
        <div className="tc-history">
          {heard && <p>{heard}</p>}
          {holding && <p>{holding}</p>}
          {log.length === 0 && <p>No commands yet</p>}
          {log.slice().reverse().map(row => <div key={row.id} data-kind={row.kind}>{row.text}</div>)}
        </div>
      </ConsolePanel>
    </div>
  </main>;
}
