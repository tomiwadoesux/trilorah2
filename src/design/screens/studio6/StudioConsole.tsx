import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type {
  ControlCommand,
  ControlResult,
  ControlSnapshot,
  ControlTarget,
} from '../../../../shared/control/schema';
import { scopeLabel, type ScriptureScope } from '../../../../shared/scriptureScope';
import { isNetworkSound, networkSoundTitle, PHONE_MIC_LABEL } from '../../../../shared/audioInput';
import { versionCredit } from '../../../../shared/bibleVersions';
import { listAudioInputs } from '../../../lib/audioDevices';
import { consoleReadout } from '../../../ui/console/readout';
import { speechNodes } from '../../../ui/MaskedSpeech';
import { EngineProvider, useEngine } from '../engine';
import {
  ArrowCounterClockwise,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Ellipsis,
  Microphone,
  MicrophoneSlash,
  MusicNote,
  Play,
  X,
} from './icons';
import './studio6.css';
import './console.css';

/*
 * The floating console, in the Studio v6 look (decisions log, "Console").
 * The same slim bar whichever app it drives: Undo · Clear · Prev · Next ·
 * Go live on the right, what is live and what is ready in the middle, the
 * mic as one press on the left. The strip underneath holds whose screen the
 * buttons move, the catches when there are any, Find ref, and the rest in
 * one small menu. The silver console is still there: ?skin=silver, or
 * localStorage tri.console = "classic".
 *
 * Commands and state come from ConsoleView's dispatcher, exactly as the
 * silver one had them: this file draws, it never owns a second path in.
 */

type Row = { id: number; kind: 'in' | 'ok' | 'err' | 'note'; text: string };
type Match = { reference: string; text: string; version?: string };
type Panel = 'reading' | 'screen' | 'catches' | 'find' | 'song' | 'more';
type Props = {
  snap: ControlSnapshot | null;
  run: (command: ControlCommand, opts?: { quiet?: boolean }) => Promise<ControlResult | null>;
  say: (kind: Row['kind'], text: string) => void;
  log: Row[];
  heard?: string;
  transcript: string;
  holding: string | null;
  targets: ControlTarget[];
  screenPicker: ReactNode;
  teachPanel: ReactNode;
  closeTeach: () => void;
};
type Input = { value: string; label: string };

/* Nubo has no waveform; the same hand-drawn one the silver console used. */
function Soundwave() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M2 10v4m4-8v12m4-16v20m4-15v10m4-12v14m4-9v4" />
    </svg>
  );
}

const inputOption = (value: string): Input => ({
  value,
  label: isNetworkSound(value) ? networkSoundTitle(value) : value || 'System default',
});

function Console(p: Props) {
  const { snap, run, say } = p;
  const { proposals } = useEngine();
  const [panel, setPanelState] = useState<Panel | null>(null);
  const [reading, setReading] = useState<'live' | 'ready'>('live');
  const [found, setFound] = useState<{ heard: string; matches: Match[]; scope?: ScriptureScope } | 'looking' | null>(null);
  const [inputs, setInputs] = useState<Input[] | null>(null);
  const [song, setSong] = useState('');
  const [songError, setSongError] = useState('');
  const search = useRef(0);
  const root = useRef<HTMLElement>(null);

  const onApp = !!snap && snap.target !== 'trilorah';
  const target = p.targets.find((t) => t.id === snap?.target)?.name ?? snap?.target ?? 'Trilorah';
  const listening = !!snap?.listening;
  const connected = !!snap;
  const { wall, cue, liveItem, readyItem } = consoleReadout(snap, '');
  const catches: Match[] = snap?.desk?.catches ?? proposals.filter((x) => !x.missing);
  const held = !onApp && (snap?.screen === 'black' || snap?.screen === 'logo');
  const restore = !onApp && snap?.screen === 'clear';
  const canNavigate = !!snap && (onApp || (!!snap.desk && !!(snap.desk.ready ?? snap.desk.live)?.reference));
  const last = p.log.at(-1);
  const notice =
    p.holding ||
    (last?.kind === 'err' ? last.text : snap?.asrStatus?.startsWith('Error') ? snap.asrStatus : '');

  /* The transparent window follows the bar: taller while a panel is open. */
  useLayoutEffect(() => {
    const el = root.current;
    const fit = window.api?.fitConsole;
    if (!el || !fit) return;
    const measure = () => fit(Math.ceil(el.getBoundingClientRect().height) + 20);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, []);

  /* Teaching always happens in the Screen panel, over everything else. */
  useEffect(() => {
    if (p.teachPanel) setPanelState('screen');
  }, [p.teachPanel]);

  useEffect(() => {
    if (panel !== 'more') return;
    let active = true;
    const load = async () => {
      try {
        const devices = await listAudioInputs({ network: true });
        const labels = new Set(['', ...devices.map((d) => d.label)]);
        const phone = await window.api?.phoneMicStatus?.().catch(() => null);
        if (phone?.state === 'connected') labels.add(PHONE_MIC_LABEL);
        if (active) setInputs(Array.from(labels, inputOption));
      } catch {
        if (active) say('err', 'Could not read microphone inputs.');
      }
    };
    void load();
    navigator.mediaDevices?.addEventListener?.('devicechange', load);
    return () => {
      active = false;
      navigator.mediaDevices?.removeEventListener?.('devicechange', load);
    };
  }, [panel, say]);

  const close = () => {
    if (p.teachPanel) p.closeTeach();
    setPanelState(null);
  };
  const toggle = (next: Panel) => {
    ++search.current;
    if (panel === next) close();
    else setPanelState(next);
  };
  const read = (which: 'live' | 'ready') => {
    if (panel === 'reading' && reading === which) return close();
    setReading(which);
    setPanelState('reading');
  };

  const dispatch = (label: string, command: ControlCommand) => {
    say('in', '› ' + label);
    return run(command);
  };
  const key = (label: string, command: ControlCommand, off?: boolean, title?: string) => ({
    type: 'button' as const,
    title: title ?? label,
    'aria-label': title ?? label,
    disabled: !connected || off,
    onClick: () => void dispatch(label, command),
  });

  function findRef() {
    if (panel === 'find') return close();
    toggle('find');
    if (!listening) return setFound(null);
    setFound('looking');
    const id = search.current;
    window.api?.findHeardScripture?.()
      .then((r) => {
        if (search.current === id) setFound(r);
      })
      .catch(() => {
        if (search.current === id) {
          setFound(null);
          say('err', 'Could not check recent speech. Try again.');
        }
      });
  }

  function stageSong() {
    const title = song.trim();
    if (!title || !onApp) return;
    void dispatch('Song ' + title, { kind: 'song.stage', title }).then((result) => {
      if (result?.ok) {
        setSong('');
        close();
      } else setSongError(result?.error || 'Could not stage the song.');
    });
  }

  async function chooseInput(item: Input) {
    if (!(await window.api?.setSetting('micDeviceLabel', item.value))) return say('err', 'Could not change input.');
    await run({ kind: 'status' }, { quiet: true });
    say('note', 'Input · ' + item.label);
  }

  const matchRows = (list: Match[], empty: string) =>
    list.length ? (
      <div className="sc-rows">
        {list.map((m, i) => (
          <button
            key={m.reference + i}
            type="button"
            disabled={!connected}
            aria-label={'Stage ' + m.reference + (m.version ? ' · ' + m.version : '')}
            onClick={() =>
              void dispatch('Stage ' + m.reference, {
                kind: 'scripture.stage',
                reference: m.reference,
                version: m.version,
              }).then((r) => {
                if (r?.ok) close();
              })
            }
          >
            <span className="item">
              <b>{[m.reference, m.version].filter(Boolean).join(' · ')}</b>
              <small>{m.text}</small>
            </span>
            <em>Stage</em>
          </button>
        ))}
      </div>
    ) : (
      <p className="sc-quote">{empty}</p>
    );

  const channel = (which: 'live' | 'ready', line: { label: string; name: string; version?: string; quiet?: boolean }) => (
    <button
      type="button"
      className="sc-chan"
      data-kind={which === 'ready' ? 'ready' : line.quiet ? 'quiet' : 'live'}
      aria-expanded={panel === 'reading' && reading === which}
      title={[line.label, line.name, line.version].filter(Boolean).join(' · ')}
      onClick={() => read(which)}
    >
      <span className="flag">
        <i className="led" />
        {line.label}
      </span>
      <strong>
        {line.name}
        {line.version && <small>{line.version}</small>}
      </strong>
    </button>
  );

  let title = '';
  let body: ReactNode = null;
  switch (panel) {
    case 'reading': {
      const item = reading === 'ready' ? readyItem : liveItem;
      const line = reading === 'ready' ? cue : wall;
      title = line ? [line.label, line.name, line.version].filter(Boolean).join(' · ') : '';
      body = item?.text ? (
        <>
          <p className="sc-verse">{item.text}</p>
          {(item.credit || versionCredit(item.version)) && (
            <small className="sc-credit">{item.credit || versionCredit(item.version)}</small>
          )}
        </>
      ) : (
        <p className="sc-quote">Nothing to read.</p>
      );
      break;
    }
    case 'screen':
      title = p.teachPanel ? 'Teach an app' : 'Screen';
      body = p.teachPanel ? (
        <div className="sc-teach">{p.teachPanel}</div>
      ) : (
        <div className="sc-screen">
          {p.screenPicker}
          {onApp && (
            <button
              type="button"
              className="plain sc-follow"
              aria-pressed={!!snap?.follow}
              title={'Type spoken references into ' + target + ' as they are heard'}
              onClick={() =>
                void dispatch(snap?.follow ? 'Stop following' : 'Follow', {
                  kind: 'target.follow',
                  on: !snap?.follow,
                })
              }
            >
              Follow spoken references · {snap?.follow ? 'On' : 'Off'}
            </button>
          )}
        </div>
      );
      break;
    case 'catches':
      title = 'Catches';
      body = matchRows(catches, 'No recent catches.');
      break;
    case 'find':
      title = 'Find reference';
      body = !listening ? (
        <button
          type="button"
          className="sc-resume"
          onClick={() =>
            void dispatch('Start listening', { kind: 'listen.start', device: snap?.consoleInput || undefined })
          }
        >
          <Microphone />
          Start listening first
        </button>
      ) : found === 'looking' ? (
        <p className="sc-quote" role="status">
          Checking recent speech…
        </p>
      ) : found ? (
        <>
          {found.heard && <p className="sc-quote">“{speechNodes(found.heard)}”</p>}
          {found.scope ? (
            <p className="sc-quote">
              Possible {found.scope.scope} · {scopeLabel(found.scope)}. Choose a verse on the desktop.
            </p>
          ) : (
            matchRows(found.matches, found.heard ? 'No matching passage found.' : 'No recent speech to check.')
          )}
        </>
      ) : null;
      break;
    case 'song':
      title = 'Stage a song on ' + target;
      body = (
        <form
          className="sc-song"
          onSubmit={(e) => {
            e.preventDefault();
            stageSong();
          }}
        >
          <input
            aria-label="Song title to stage"
            placeholder="Song title"
            value={song}
            onChange={(e) => {
              setSong(e.target.value);
              setSongError('');
            }}
          />
          <button disabled={!song.trim()} type="submit">
            Stage
          </button>
          {songError && (
            <p role="alert" className="sc-quote">
              {songError}
            </p>
          )}
        </form>
      );
      break;
    case 'more': {
      const current = snap?.consoleInput ?? '';
      title = 'Microphone input';
      body = !inputs ? (
        <p className="sc-quote" role="status">
          Checking inputs…
        </p>
      ) : (
        <div className="sc-rows">
          {!inputs.some((i) => i.value === current) && (
            <button type="button" disabled>
              <span className="item">{inputOption(current).label} · Unavailable</span>
            </button>
          )}
          {inputs.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={item.value === current}
              disabled={!connected}
              onClick={() => {
                if (item.value !== current) void chooseInput(item);
              }}
            >
              <span className="item">{item.label}</span>
              {item.value === current && <Check />}
            </button>
          ))}
        </div>
      );
      break;
    }
  }

  return (
    <div className="s6 sc-shell" data-tone="Dark">
      <section
        ref={root}
        className="sc"
        aria-label="Trilorah Console"
        onKeyDown={(e) => {
          if (e.key === 'Escape' && panel && !e.defaultPrevented) {
            e.preventDefault();
            close();
          }
        }}
      >
        <header className="sc-top">
          <button
            type="button"
            className="sc-mic"
            aria-pressed={listening}
            disabled={!connected}
            title={listening ? 'Pause listening' : 'Start listening'}
            onClick={() =>
              void dispatch(
                listening ? 'Pause listening' : 'Start listening',
                listening ? { kind: 'listen.stop' } : { kind: 'listen.start', device: snap?.consoleInput || undefined },
              )
            }
          >
            {listening ? <Microphone /> : <MicrophoneSlash />}
            <span>{!connected ? 'Offline' : listening ? 'Listening' : 'Mic off'}</span>
          </button>
          <div className="sc-read">
            {channel('live', wall)}
            {cue && channel('ready', cue)}
          </div>
          <div className="sc-keys">
            <button
              className="icon"
              {...key('Undo', { kind: 'live.restore' }, held || restore || snap?.canRestore === false, 'Undo last send')}
            >
              <ArrowCounterClockwise />
            </button>
            <button
              {...key(
                restore ? 'Restore' : 'Clear',
                onApp ? { kind: 'live.clear' } : { kind: 'screen.set', state: restore ? 'live' : 'clear' },
                held,
                restore ? 'Restore screen' : 'Clear screen',
              )}
            >
              {restore ? 'Restore' : 'Clear'}
            </button>
            <button
              className="icon"
              {...key('Previous', { kind: 'live.previous' }, !canNavigate, onApp ? 'Previous on ' + target : 'Stage previous verse')}
            >
              <ChevronLeft />
            </button>
            <button
              className="icon"
              {...key('Next', { kind: 'live.next' }, !canNavigate, onApp ? 'Next on ' + target : 'Stage next verse')}
            >
              <ChevronRight />
            </button>
            <button
              className="send"
              {...key(
                'Go live',
                { kind: 'live.take' },
                !cue || !!p.holding || held,
                cue ? 'Go live with ' + [cue.name, cue.version].filter(Boolean).join(' · ') + ' on ' + target : 'Go live · Nothing ready',
              )}
            >
              <Play />
              Go live
            </button>
          </div>
        </header>
        {/* What the microphone is hearing, the newest words kept in view (owner, 29 Dec
            2026: "in the console, it doesn't show the transcript of what is being said"). */}
        {(listening || p.transcript) && (
          <p className="sc-heard" aria-live="polite" title={p.transcript || undefined}>
            <span>{p.transcript ? speechNodes(p.transcript) : 'Listening for the preacher…'}</span>
          </p>
        )}
        <div className="sc-strip">
          <button
            type="button"
            className="plain sc-chip"
            aria-expanded={panel === 'screen'}
            title={'Screen · ' + target}
            onClick={() => toggle('screen')}
          >
            Screen <b>{target}</b>
          </button>
          {catches.length > 0 && (
            <button
              type="button"
              className="plain sc-chip"
              aria-expanded={panel === 'catches'}
              title="Catches — scriptures heard"
              onClick={() => toggle('catches')}
            >
              <BookOpen /> <b>{catches.length}</b>
            </button>
          )}
          <button
            type="button"
            className="plain sc-chip"
            aria-expanded={panel === 'find'}
            title="Find reference from recent speech"
            onClick={findRef}
          >
            <Soundwave /> Find ref
          </button>
          {onApp && (
            <button
              type="button"
              className="plain sc-chip"
              aria-expanded={panel === 'song'}
              title={'Stage a song on ' + target}
              onClick={() => {
                setSongError('');
                toggle('song');
              }}
            >
              <MusicNote /> Song
            </button>
          )}
          <button
            type="button"
            className="plain sc-chip"
            aria-expanded={panel === 'more'}
            aria-label="Microphone input"
            title="Microphone input"
            onClick={() => toggle('more')}
          >
            <Ellipsis />
          </button>
          <span className="sc-note" role="status" aria-live="polite" data-error={last?.kind === 'err' || undefined}>
            {!connected
              ? 'Console disconnected'
              : notice
                ? speechNodes(notice)
                : snap?.asrStatus ?? ''}
          </span>
          <button type="button" className="plain sc-x" aria-label="Close console" onClick={() => window.close()}>
            <X />
          </button>
        </div>
        {panel && (
          <div className="sc-panel">
            {title && <h4>{title}</h4>}
            {body}
          </div>
        )}
      </section>
    </div>
  );
}

export default function StudioConsole(props: Props) {
  return (
    <EngineProvider>
      <Console {...props} />
    </EngineProvider>
  );
}
