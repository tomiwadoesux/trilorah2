import { speechNodes } from '../../ui/MaskedSpeech';
import { useEffect, useReducer, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { watchVersionCredits } from '../../lib/versionCredits';
import { consoleReadout } from '../../ui/console/readout';
import type {
  ControlCommand,
  ControlResult,
  ControlSnapshot,
  ControlTarget,
} from '../../../shared/control/schema';
import { BookIcon, BroadcastIcon, ChevronDownIcon, NoteIcon } from '../../ui/icons';
import { ConsoleFace } from '../../ui/console/ConsoleFace';
import { ConsolePanel } from '../../ui/console/ConsolePanel';
import { SilverRemote, useCompactConsole, type Input, type Press } from '../../ui/console/SilverRemote';
import { isNetworkSound, networkSoundTitle, PHONE_MIC_LABEL } from '../../../shared/audioInput';
import { listAudioInputs } from '../../lib/audioDevices';
import { versionCredit } from '../../../shared/bibleVersions';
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
  transcript: string;
  holding: string | null;
  targets: ControlTarget[];
  screenPicker: ReactNode;
  teachPanel: ReactNode;
  closeTeach: () => void;
};
type Panel = 'screen' | 'song' | 'catches' | 'activity';

function CatchCount() {
  const { proposals } = useEngine();
  return proposals.length ? <b>{proposals.length}</b> : null;
}

function inputOption(value: string): Input {
  return { value, label: isNetworkSound(value) ? networkSoundTitle(value) : value || 'System default' };
}

async function audioInputs() {
  const devices = await listAudioInputs({ network: true });
  const labels = new Set(['', ...devices.map((d) => d.label)]);
  const phone = await window.api?.phoneMicStatus?.().catch(() => null);
  if (phone?.state === 'connected') labels.add(PHONE_MIC_LABEL);
  return Array.from(labels, inputOption);
}

function listenForLevel(update: (value: number) => void) {
  return window.api?.onAudioLevel?.((db) => update(Math.max(0, Math.min(1, (db + 60) / 60)))) ?? (() => {});
}

// Keep the engine subscription in the popup even when the catches menu is folded.
type RemoteProps = Parameters<typeof SilverRemote>[0];
function ConnectedRemote(props: Omit<RemoteProps, 'catches'> & { catches?: RemoteProps['catches'] }) {
  const { proposals } = useEngine();
  return <SilverRemote {...props} catches={props.catches ?? proposals.filter((item) => !item.missing)} />;
}

export default function FloatingConsole({
  snap,
  run,
  say,
  log,
  heard,
  transcript,
  holding,
  targets,
  screenPicker,
  teachPanel,
  closeTeach,
}: Props) {
  const [compact, setCompact] = useCompactConsole();
  useEffect(() => {
    if (!compact) window.api?.fitConsole?.(window.innerWidth < 650 ? 710 : 560);
  }, [compact]);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [reference, setReference] = useState('');
  const [song, setSong] = useState('');
  const [songError, setSongError] = useState('');
  const [content, setContent] = useState('');
  const [, refreshCredits] = useReducer((n) => n + 1, 0);
  useEffect(() => watchVersionCredits(window.api, refreshCredits), []);

  useEffect(() => {
    const api = window.api;
    if (!api) return;
    let reading = true;
    void api
      .getLiveContent?.()
      .then((value) => {
        if (reading) setContent(value?.title || value?.label || '');
      })
      .catch(() => undefined);
    const update = () => {
      void run({ kind: 'status' }, { quiet: true });
    };
    const show = (title: string) => {
      reading = false;
      setContent(title);
      update();
    };
    const off = [
      api.onLiveContent?.((item) => show(item.title || item.label || '')),
      api.onShowMedia?.((path, kind) =>
        show(path.split(/[\\/]/).pop() || (kind === 'video' ? 'Video' : 'Photo')),
      ),
      api.onShowCleanBackground?.(() => show('')),
      api.onVerseAutoDismiss?.(update),
      api.onVerseDetected?.((item) => {
        if (!item.isPreview) {
          reading = false;
          setContent('');
        }
      }),
      api.onScreenState?.(update),
    ];
    return () => {
      reading = false;
      off.forEach((stop) => stop?.());
    };
  }, [run]);

  const onApp = !!snap && snap.target !== 'trilorah';
  const target = targets.find((t) => t.id === snap?.target)?.name ?? snap?.target ?? 'Trilorah';
  const listening = !!snap?.listening;
  const connected = !!snap;
  const { wall, cue, detail, liveItem, readyItem } = consoleReadout(snap, content);
  const verseNavigation = !snap?.desk || !!(snap.desk.ready ?? snap.desk.live)?.reference;
  const last = log.at(-1);
  const close = () => {
    if (teachPanel) closeTeach();
    if (panel === 'catches') useScriptureFindStore.getState().close();
    setPanel(null);
  };
  const dispatch = (label: string, command: ControlCommand) => {
    say('in', '› ' + label);
    return run(command);
  };
  // A screen chosen is a screen chosen: the picker folds away so the keys and catches are
  // back in view (it used to stay open over them, 31 Dec 2026). Teaching keeps its panel.
  const previousTarget = useRef(target);
  useEffect(() => {
    if (previousTarget.current !== target && panel === 'screen' && !teachPanel) setPanel(null);
    previousTarget.current = target;
  }, [target, panel, teachPanel]);
  // Dragging the right edge changes the window's width through the host: a transparent
  // frameless window has no edge of its own on Windows (owner, 31 Dec 2026).
  const widen = (e: ReactPointerEvent<HTMLDivElement>) => {
    const resize = window.api?.resizeConsole;
    if (!resize || e.button !== 0) return;
    const startX = e.screenX;
    const startWidth = window.outerWidth;
    const grip = e.currentTarget;
    grip.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => resize(startWidth + (ev.screenX - startX));
    const stop = () => {
      grip.removeEventListener('pointermove', move);
      grip.removeEventListener('pointerup', stop);
      grip.removeEventListener('pointercancel', stop);
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', stop);
    grip.addEventListener('pointercancel', stop);
    e.preventDefault();
  };
  const widenGrip = window.api?.resizeConsole ? (
    <div
      className="tc-widen"
      role="separator"
      aria-orientation="vertical"
      aria-label="Drag to change the console's width"
      title="Drag to change the console's width"
      onPointerDown={widen}
    />
  ) : null;
  const press = (label: string, command: ControlCommand, title?: string) => ({
    label,
    title,
    disabled: !connected,
    press: () => void dispatch(label, command),
  });
  function stage(take: boolean) {
    const text = reference.trim();
    if (!connected || (!text && !take)) return;
    // Let the selected app resolve its current Bible at the moment of staging.
    const command: ControlCommand = !text
      ? { kind: 'live.take' }
      : { kind: take ? 'live.take' : 'scripture.stage', reference: text };
    void dispatch((take ? 'Take ' : 'Stage ') + text, command).then((result) => {
      if (result?.ok) setReference((current) => (current === reference ? '' : current));
    });
  }
  function stageSong() {
    const title = song.trim();
    if (!title || !onApp) return;
    void dispatch('Song ' + title, { kind: 'song.stage', title }).then((result) => {
      if (result?.ok) {
        setSong((current) => (current === song ? '' : current));
        setPanel((current) => (current === 'song' ? null : current));
      } else setSongError(result?.error || 'Could not stage the song.');
    });
  }

  if (compact) {
    const device = snap?.consoleInput || '';
    const restore = !onApp && snap?.screen === 'clear';
    const held = !onApp && (snap?.screen === 'black' || snap?.screen === 'logo');
    const canNavigate = !!snap && (onApp || (!!snap.desk && verseNavigation));
    const commands: Record<Press, ControlCommand> = {
      listen: listening ? { kind: 'listen.stop' } : { kind: 'listen.start', device: device || undefined },
      prev: { kind: 'live.previous' },
      next: { kind: 'live.next' },
      clear: onApp ? { kind: 'live.clear' } : { kind: 'screen.set', state: restore ? 'live' : 'clear' },
      undo: { kind: 'live.restore' },
      go: { kind: 'live.take' },
    };
    async function execute(label: string, command: ControlCommand) {
      const result = await dispatch(label, command);
      if (!result?.ok) throw new Error(result?.error || 'Console disconnected.');
    }
    const output = (
      <div className="tc-targets">
        {screenPicker}
        {onApp && (
          <button
            type="button"
            className="row"
            aria-pressed={!!snap.follow}
            onClick={() =>
              void dispatch(snap.follow ? 'Stop following' : 'Follow', {
                kind: 'target.follow',
                on: !snap.follow,
              })
            }
          >
            Follow spoken references · {snap.follow ? 'On' : 'Off'}
          </button>
        )}
      </div>
    );
    return (
      <main className="tc-console tc-floating tc-compact">
        <EngineProvider>
          <ConnectedRemote
            catches={snap?.desk?.catches}
            wall={{
              ...wall,
              text: liveItem?.text,
              credit: liveItem?.credit || versionCredit(liveItem?.version) || undefined,
            }}
            cue={
              cue && {
                ...cue,
                text: readyItem?.text,
                credit: readyItem?.credit || versionCredit(readyItem?.version) || undefined,
              }
            }
            transcript={transcript}
            listening={listening}
            disconnected={!connected}
            message={
              holding ||
              (last?.kind === 'err'
                ? last.text
                : snap?.asrStatus?.startsWith('Error')
                  ? snap.asrStatus
                  : '')
            }
            target={target}
            external={onApp}
            restore={restore}
            screen={
              teachPanel ? (
                <div className="tc-teach">
                  <button className="row" type="button" onClick={closeTeach}>
                    Back to screens
                  </button>
                  {teachPanel}
                </div>
              ) : (
                output
              )
            }
            song={
              onApp && (
                <form
                  className="tc-song"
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
                  <button className="row" disabled={!song.trim()} type="submit">
                    Stage
                  </button>
                  {songError && <p role="alert">{songError}</p>}
                </form>
              )
            }
            activity={log
              .slice(-20)
              .reverse()
              .map((row) => row.text)}
            input={inputOption(device)}
            getInputs={audioInputs}
            watchLevel={listenForLevel}
            chooseInput={async (value) => {
              if (!(await window.api?.setSetting('micDeviceLabel', value)))
                throw new Error('Could not change input.');
              await run({ kind: 'status' }, { quiet: true });
              say('note', 'Input · ' + inputOption(value).label);
            }}
            find={async () => {
              if (!window.api?.findHeardScripture) throw new Error('Speech search is unavailable.');
              return window.api.findHeardScripture();
            }}
            onStage={(item) =>
              execute('Stage ' + item.reference, {
                kind: 'scripture.stage',
                reference: item.reference,
                version: item.version,
              })
            }
            onPress={(key) => execute(key, commands[key])}
            unavailable={{
              prev: !canNavigate,
              next: !canNavigate,
              undo: held || restore || snap?.canRestore === false,
              clear: held,
              go: !!holding || held,
            }}
            onClose={() => window.close()}
            onClassic={() => {
              if (teachPanel) closeTeach();
              setCompact(false);
            }}
            fitWindow={window.api?.fitConsole}
            resizeWindow={window.api?.resizeConsole}
          />
        </EngineProvider>
      </main>
    );
  }

  return (
    <main className="tc-console tc-floating">
      {widenGrip}
      <div className="tc-stack">
        <ConsoleFace
          wall={wall}
          cue={cue}
          detail={holding || detail}
          mic={{
            ...press(listening ? 'Pause listening' : 'Resume listening', {
              kind: listening ? 'listen.stop' : 'listen.start',
            }),
            listening,
          }}
          recover={press(
            'Put back',
            { kind: 'live.restore' },
            'Restore what was on screen before this verse',
          )}
          clear={press('Clear', { kind: 'live.clear' }, 'Clear the screen')}
          back={{
            ...press(
              'Previous',
              { kind: 'live.previous' },
              onApp ? 'Previous on ' + target : 'Stage the previous verse',
            ),
            disabled: !connected || !verseNavigation,
          }}
          forward={{
            ...press('Next', { kind: 'live.next' }, onApp ? 'Next on ' + target : 'Stage the next verse'),
            disabled: !connected || !verseNavigation,
          }}
          take={{
            ...press(
              'Go live',
              { kind: 'live.take' },
              cue
                ? 'Go live with ' + [cue.name, cue.version].filter(Boolean).join(' · ')
                : 'Nothing staged',
            ),
            disabled: !connected || !cue,
          }}
          stage={{
            label: 'Stage',
            title: 'Enter to stage · Ctrl or ⌘ + Enter to go live',
            disabled: !connected || !reference.trim(),
            press: () => stage(false),
          }}
          input={{
            'aria-label': 'Scripture reference to stage',
            value: reference,
            placeholder: 'Verse reference',
            onChange: (e) => setReference(e.target.value),
            onKeyDown: (e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === 'Enter') {
                e.preventDefault();
                stage(e.ctrlKey || e.metaKey);
              }
              if (e.key === 'Escape') {
                e.preventDefault();
                setReference('');
                e.currentTarget.blur();
              }
            },
          }}
          onClose={() => window.close()}
        />

        <EngineProvider>
          <div className="tc-dock">
            <button
              type="button"
              className="tc-key tc-target"
              aria-label={'Screen · ' + target}
              title={'Screen · ' + target}
              onClick={() => setPanel('screen')}
            >
              <BroadcastIcon size={16} />
              <span>{target}</span>
              <ChevronDownIcon size={12} />
            </button>
            <button
              type="button"
              className="tc-key"
              onClick={() => {
                setSongError('');
                setPanel('song');
              }}
            >
              <NoteIcon size={15} /> Song
            </button>
            <button type="button" className="tc-key" onClick={() => setPanel('catches')}>
              <BookIcon size={15} /> Catches <CatchCount />
            </button>
            <button
              type="button"
              className="tc-status"
              aria-label="Recent console activity"
              data-error={last?.kind === 'err'}
              onClick={() => setPanel('activity')}
            >
              <span role="log" aria-live="polite">
                {!connected
                  ? 'Console disconnected'
                  : holding || (last?.text && speechNodes(last.text)) || snap.asrStatus || (listening ? 'Listening' : 'Mic off')}
              </span>
              {heard && <span>{speechNodes(heard)}</span>}
            </button>
          </div>
          <ConsolePanel title="Catches" open={panel === 'catches'} close={close} wide>
            <ProjectorProvider>
              <RunProvider>
                <div className="tc-catches">
                  <ScriptureSearch />
                  <ScriptureTools>
                    <CatchesPane />
                  </ScriptureTools>
                  {panel === 'catches' && <ScriptureFindOverlay />}
                </div>
              </RunProvider>
            </ProjectorProvider>
          </ConsolePanel>
        </EngineProvider>

        <ConsolePanel
          title={teachPanel ? 'Teach an app' : 'Screen'}
          open={panel === 'screen'}
          close={close}
          wide
        >
          {teachPanel ? (
            <div className="tc-teach">{teachPanel}</div>
          ) : (
            <div className="tc-targets">
              {screenPicker}
              {onApp && (
                <button
                  type="button"
                  className="tc-key"
                  aria-pressed={!!snap.follow}
                  title={'Type spoken references into ' + target + ' as they are heard'}
                  onClick={() =>
                    void dispatch('Follow ' + (snap.follow ? 'off' : 'on'), {
                      kind: 'target.follow',
                      on: !snap.follow,
                    })
                  }
                >
                  Follow {snap.follow ? 'on' : 'off'}
                </button>
              )}
            </div>
          )}
        </ConsolePanel>
        <ConsolePanel title={onApp ? 'Stage a song' : 'Songs'} open={panel === 'song'} close={close}>
          <form
            className="tc-song"
            onSubmit={(e) => {
              e.preventDefault();
              stageSong();
            }}
          >
            {onApp ? (
              <>
                <input
                  aria-label="Song title to stage"
                  placeholder="Song title"
                  value={song}
                  data-focus
                  onChange={(e) => {
                    setSong(e.target.value);
                    setSongError('');
                  }}
                />
                <button className="tc-key" disabled={!song.trim()} type="submit">
                  Stage
                </button>
                {songError && <p role="alert">{songError}</p>}
              </>
            ) : (
              <>
                <p>Use the Songs tab to stage a song on Trilorah’s wall.</p>
                <button className="tc-key" type="button" onClick={() => setPanel('screen')}>
                  Choose another screen
                </button>
              </>
            )}
          </form>
        </ConsolePanel>
        <ConsolePanel title="Recent activity" open={panel === 'activity'} close={close} wide>
          <div className="tc-history">
            <button
              type="button"
              className="tc-key"
              onClick={() => {
                close();
                setCompact(true);
              }}
            >
              Use Silver Remote
            </button>
            {heard && <p>{speechNodes(heard)}</p>}
            {holding && <p>{holding}</p>}
            {log.length === 0 && <p>No commands yet</p>}
            {log
              .slice()
              .reverse()
              .map((row) => (
                <div key={row.id} data-kind={row.kind}>
                  {speechNodes(row.text)}
                </div>
              ))}
          </div>
        </ConsolePanel>
      </div>
    </main>
  );
}
