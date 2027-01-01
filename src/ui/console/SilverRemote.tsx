import { MaskedSpeech } from '../MaskedSpeech';
import { scopeLabel, type ScriptureScope } from '../../../shared/scriptureScope';
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import {
  BookIcon,
  BroadcastIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  CloseIcon,
  HistoryIcon,
  MicIcon,
  MicOffIcon,
  MoreIcon,
  NoteIcon,
  SettingsIcon,
  UndoIcon,
} from '../icons';
import { mountCasting, mountMeter } from './remoteCasting';
import type { ReadoutLine } from './readout';
import './remote.css';

export type RemoteLine = ReadoutLine & { text?: string; credit?: string };
export type Match = { reference: string; text: string; version?: string };
export type Input = { value: string; label: string };
type Page =
  | 'idle'
  | 'live'
  | 'ready'
  | 'transcript'
  | 'mic'
  | 'find'
  | 'more'
  | 'catches'
  | 'appearance'
  | 'activity'
  | 'screen'
  | 'song';
export type Press = 'prev' | 'next' | 'go' | 'undo' | 'clear' | 'listen';
type Props = {
  wall: RemoteLine;
  cue: RemoteLine | null;
  target: string;
  external?: boolean;
  disconnected?: boolean;
  message?: string;
  transcript?: string;
  listening: boolean;
  input: Input;
  getInputs: () => Promise<Input[]>;
  chooseInput: (value: string) => Promise<void>;
  watchLevel: (update: (level: number) => void) => () => void;
  find: () => Promise<{ heard: string; matches: Match[]; scope?: ScriptureScope }>;
  catches: Match[];
  activity: string[];
  screen: ReactNode;
  song?: ReactNode;
  onStage: (match: Match) => Promise<void>;
  onPress: (press: Press) => Promise<void>;
  unavailable?: Partial<Record<Press, boolean>>;
  restore?: boolean;
  onClassic: () => void;
  onClose: () => void;
  grip?: HTMLAttributes<HTMLDivElement>;
  fitWindow?: (height: number) => void;
  /** Asks the window for a new width: the pop-up's own edge, since a transparent window has none to drag. */
  resizeWindow?: (width: number) => void;
};
const names: Record<Page, string> = {
  idle: '',
  live: 'Live',
  ready: 'Ready',
  transcript: 'Transcript',
  mic: 'Microphone input',
  find: 'Find reference',
  more: 'More',
  catches: 'Catches',
  screen: 'Screen',
  activity: 'Recent activity',
  appearance: 'Appearance',
  song: 'Song',
};
const describe = (row: RemoteLine) => [row.name, row.version].filter(Boolean).join(' · ');
const preference = 'trilorah.console.compact';
const finish = 'trilorah.remote.titanium';
function SoundwaveIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" aria-hidden>
      <path d="M2 10v4m4-8v12m4-16v20m4-15v10m4-12v14m4-9v4" />
    </svg>
  );
}
function saved(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function remember(key: string, value: boolean) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    /* The current selection still works. */
  }
}
export function useCompactConsole() {
  const [compact, setCompact] = useState(() => {
    const override = new URLSearchParams(location.search).get('skin');
    if (override) return override !== 'orbit' && override !== 'classic';
    return saved(preference) !== 'false';
  });
  return [
    compact,
    (value: boolean) => {
      setCompact(value);
      remember(preference, value);
    },
  ] as const;
}

/** A view over the operator's current snapshots. Only the two adapters own
 * commands and data. Expanding a panel never stages or sends anything. */
export function SilverRemote(props: Props) {
  const { wall, cue, listening, input, watchLevel, getInputs, fitWindow } = props;
  const machine = useRef<HTMLElement>(null);
  const detail = useRef<HTMLDivElement>(null);
  const casing = useRef<ReturnType<typeof mountCasting> | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const panelId = useId();
  const [page, setPage] = useState<Page>('idle');
  const [ash, setAsh] = useState(() => saved(finish) === 'true');
  const [inputs, setInputs] = useState<Input[] | null>(null);
  const [found, setFound] = useState<Awaited<ReturnType<Props['find']>> | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const search = useRef(0);
  const cueKey = cue && JSON.stringify([cue.name, cue.version, cue.text]);
  const [readLive, setReadLive] = useState<string | null>(null);
  const mode = page === 'ready' && !cue ? 'live' : page;
  const expanded = mode !== 'idle';
  const reading = mode === 'live' || mode === 'ready' || mode === 'transcript';
  const showCue = !!cue && mode !== 'live' && (mode === 'ready' || readLive !== cueKey);
  const current = showCue ? cue : wall;
  const nested = ['appearance', 'catches', 'screen', 'activity', 'song'].includes(mode);
  const notice = error || props.message;
  const comparing = !!cue && cue.name === wall.name && cue.version !== wall.version;

  useLayoutEffect(() => {
    const shell = mountCasting(machine.current!, fitWindow);
    casing.current = shell;
    return () => {
      shell.destroy();
      casing.current = null;
    };
  }, [fitWindow]);
  useLayoutEffect(() => {
    casing.current?.refresh();
  }, [listening, ash]);
  // A screen chosen is a screen chosen: the picker folds away so the catches are back in view
  // (it used to stay open over them, 31 Dec 2026).
  const previousTarget = useRef(props.target);
  useEffect(() => {
    if (previousTarget.current !== props.target && page === 'screen') setPage('idle');
    previousTarget.current = props.target;
  }, [props.target, page]);
  // Dragging the right edge changes the window's width through the host; nothing else moves.
  const widen = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!props.resizeWindow || e.button !== 0) return;
    const startX = e.screenX;
    const startWidth = window.outerWidth;
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => props.resizeWindow?.(startWidth + (ev.screenX - startX));
    const stop = () => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', stop);
      target.removeEventListener('pointercancel', stop);
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', stop);
    target.addEventListener('pointercancel', stop);
    e.preventDefault();
  };
  useLayoutEffect(() => {
    if (detail.current) detail.current.scrollTop = 0;
    casing.current?.morph();
  }, [mode]);
  useEffect(() => {
    const meter = mountMeter(machine.current!);
    meter(0);
    if (!listening) return;
    let reset: number;
    const off = watchLevel((level) => {
      window.clearTimeout(reset);
      meter(level);
      reset = window.setTimeout(() => meter(0), 750);
    });
    return () => {
      off();
      window.clearTimeout(reset);
    };
  }, [watchLevel, listening]);

  const lastCue = useRef(cueKey);
  const lastWall = useRef(describe(wall));
  useLayoutEffect(() => {
    const changed = lastCue.current !== cueKey;
    const liveChanged = lastWall.current !== describe(wall);
    lastCue.current = cueKey;
    lastWall.current = describe(wall);
    if (changed) setReadLive(null);
    if (!cue && page === 'ready') setPage('live');
    if (!liveChanged && !(changed && cue)) return;
    const el = machine.current!;
    if (el.dataset.input === 'keyboard' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const light = el.querySelector<HTMLElement>('.rail span')!;
    light.style.setProperty('--lit', liveChanged ? 'var(--air)' : 'var(--cue)');
    const dir = liveChanged ? -1 : 1;
    const flash = light.animate(
      [
        { opacity: 0, transform: 'translateX(' + -62 * dir + '%)' },
        { offset: 0.18, opacity: 1 },
        { offset: 0.72, opacity: 1 },
        { opacity: 0, transform: 'translateX(' + 62 * dir + '%)' },
      ],
      { duration: 290 },
    );
    return () => flash.cancel();
  }, [cueKey, wall.name, wall.version, page]);

  useEffect(() => {
    if (mode !== 'mic') return;
    let active = true,
      revision = 0;
    const load = async () => {
      const request = ++revision;
      try {
        const list = await getInputs();
        if (active && revision === request) setInputs(list);
      } catch {
        if (active) setError('Could not read microphone inputs.');
      }
    };
    void load();
    navigator.mediaDevices?.addEventListener?.('devicechange', load);
    return () => {
      active = false;
      navigator.mediaDevices?.removeEventListener?.('devicechange', load);
    };
  }, [mode, getInputs]);

  function open(next: Page) {
    ++search.current;
    if (!expanded) opener.current = document.activeElement as HTMLElement | null;
    setError('');
    if (next === 'live' || next === 'ready') setReadLive(next === 'live' ? cueKey : null);
    setPage(next);
    if (next === 'idle') {
      const source = opener.current;
      requestAnimationFrame(() => {
        const fallback = machine.current?.querySelector<HTMLElement>('[data-act=live]');
        (source && machine.current?.contains(source) && source.offsetWidth ? source : fallback)?.focus({
          preventScroll: true,
        });
      });
    }
  }
  function toggle(next: Page) {
    open(next === mode ? 'idle' : next);
  }
  function find() {
    if (mode === 'find') {
      open('idle');
      return;
    }
    open('find');
    setFound(null);
    const id = search.current;
    if (!listening) return;
    props
      .find()
      .then((result) => {
        if (search.current === id) setFound(result);
      })
      .catch(() => {
        if (search.current === id) setError('Could not check recent speech. Try again.');
      });
  }
  async function perform(action: () => Promise<void>, success?: () => void) {
    if (lock.current || props.disconnected) return;
    lock.current = true;
    const view = search.current;
    setPending(true);
    setError('');
    try {
      await action();
      if (search.current === view) success?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The command did not go through.');
    } finally {
      lock.current = false;
      setPending(false);
    }
  }
  const action = (key: Press, title: string) => ({
    type: 'button' as const,
    title,
    'aria-label': title,
    'data-act': key,
    disabled:
      pending ||
      props.disconnected ||
      props.unavailable?.[key] ||
      (key === 'go' && !cue) ||
      (key !== 'listen' && mode === 'find'),
    onClick: () =>
      void perform(
        () => props.onPress(key),
        () => {
          if (key === 'listen') {
            if (mode === 'find') open('mic');
            return;
          }
          setReadLive(null);
          if (expanded) open(key === 'prev' || key === 'next' ? 'ready' : 'live');
        },
      ),
  });
  const matchRows = (matches: Match[]) =>
    matches.map((m, i) => (
      <button
        type="button"
        className="row"
        key={m.reference + i}
        disabled={pending || props.disconnected}
        aria-label={'Stage ' + m.reference + (m.version ? ' · ' + m.version : '')}
        onClick={() =>
          void perform(
            () => props.onStage(m),
            () => open('ready'),
          )
        }
      >
        <span className="item">
          <b>{[m.reference, m.version].filter(Boolean).join(' · ')}</b>
          <small>{m.text}</small>
        </span>
        <em>Stage</em>
      </button>
    ));
  const menu = (dest: Page, icon: ReactNode, meta?: string) => (
    <button type="button" className="row" onClick={() => open(dest)}>
      {icon}
      <span className="item">{names[dest]}</span>
      {meta && <span className="meta">{meta}</span>}
      <ChevronRightIcon />
    </button>
  );
  let caption: ReactNode = props.target,
    body: ReactNode;
  switch (mode) {
    case 'live':
    case 'ready':
      caption = describe(current);
      body = (
        <>
          <p className="versecopy">{current.text || current.name}</p>
          {current.credit && <small className="credit">{current.credit}</small>}
        </>
      );
      break;
    case 'transcript':
      caption = listening ? input.label : 'Listening paused';
      body = (
        <>
          <p className="versecopy">{props.transcript ? <MaskedSpeech text={props.transcript} /> : 'No recent speech'}</p>
          <button type="button" className="row stop" onClick={find}>
            <SoundwaveIcon />
            Find reference
          </button>
        </>
      );
      break;
    case 'mic':
      caption = <div className="level" role="img" aria-label="Microphone level" />;
      body = (
        <>
          {!inputs && <div role="status">Checking inputs…</div>}
          {inputs && !inputs.some((item) => item.value === input.value) && (
            <span>{input.label} · Unavailable</span>
          )}
          {inputs?.map((item) => (
            <button
              key={item.value}
              type="button"
              className="row"
              aria-pressed={item.value === input.value}
              disabled={pending || props.disconnected}
              onClick={() => {
                if (item.value !== input.value) void perform(() => props.chooseInput(item.value));
              }}
            >
              <span>{item.label}</span>
              {input.value === item.value && <CheckIcon />}
            </button>
          ))}
          <button
            className="row stop"
            {...action('listen', listening ? 'Stop listening' : 'Resume listening')}
          >
            {listening ? <MicOffIcon /> : <MicIcon />}
            {listening ? 'Stop listening' : 'Resume listening'}
          </button>
          {menu('transcript', <SoundwaveIcon />)}
        </>
      );
      break;
    case 'find':
      caption = listening ? (found ? 'Recent speech' : 'Checking recent speech…') : 'Listening paused';
      body = !listening ? (
        <button className="row stop" {...action('listen', 'Resume listening')}>
          <MicIcon />
          Resume listening
        </button>
      ) : found ? (
        <>
          {found.heard && <div className="quote">“<MaskedSpeech text={found.heard} />”</div>}
          {found.scope ? (
            <p>Possible {found.scope.scope} · {scopeLabel(found.scope)}. Choose a verse in the desktop library.</p>
          ) : found.matches.length ? (
            matchRows(found.matches)
          ) : (
            <p>{found.heard ? 'No matching passage found.' : 'No recent speech to check.'}</p>
          )}
        </>
      ) : !error ? (
        <div role="status">Looking for a passage…</div>
      ) : null;
      break;
    case 'more':
      body = (
        <>
          {menu('catches', <BookIcon />, String(props.catches.length))}
          {menu('screen', <BroadcastIcon />, props.target)}
          {props.song && menu('song', <NoteIcon />)}
          {menu('activity', <HistoryIcon />)}
          {menu('appearance', <SettingsIcon />, ash ? 'Dark titanium' : 'Brushed silver')}
          <button type="button" className="row" onClick={props.onClose}>
            <CloseIcon />
            <span className="item">Close console</span>
          </button>
        </>
      );
      break;
    case 'catches':
      body = props.catches.length ? matchRows(props.catches) : <p>No recent catches</p>;
      break;
    case 'screen':
      body = props.screen;
      break;
    case 'song':
      body = props.song;
      break;
    case 'activity':
      body = props.activity.length ? (
        props.activity.map((item, i) => (
          <div className="history" key={i}>
            {item}
          </div>
        ))
      ) : (
        <p>No recent actions</p>
      );
      break;
    case 'appearance':
      caption = 'Silver Remote';
      body = (
        <>
          {['Brushed silver', 'Dark titanium'].map((name, i) => (
            <button
              key={name}
              type="button"
              className="row"
              aria-pressed={ash === !!i}
              onClick={() => {
                setAsh(!!i);
                remember(finish, !!i);
              }}
            >
              {name}
              {ash === !!i && <CheckIcon />}
            </button>
          ))}
          <button type="button" className="row" onClick={props.onClassic}>
            Full console
            <ChevronRightIcon />
          </button>
        </>
      );
      break;
  }
  const pane = (name: Page) => ({ 'aria-expanded': name === mode, 'aria-controls': panelId });
  const channel = (name: 'live' | 'ready', item: RemoteLine) => (
    <button
      type="button"
      className={'channel ' + (name === 'live' ? 'a' : 'b')}
      data-act={name}
      {...pane(name)}
      aria-label={item.label + ' · ' + describe(item)}
      title={describe(item)}
      data-current={name === (showCue ? 'ready' : 'live')}
      onClick={() => toggle(name)}
    >
      <span className="flag">
        <i />
        {item.label}
        {comparing && item.version && <span>{item.version}</span>}
      </span>
      <span className={'ref' + (item.name.length > 10 ? ' long-ref' : '')}>{item.name}</span>
    </button>
  );
  const mic = props.disconnected ? 'Offline' : listening ? 'Listening' : 'Mic off';
  return (
    <div className="silver-remote">
      <section
        ref={machine}
        className="machine"
        aria-label="Silver Remote"
        data-mode={mode}
        data-ash={ash}
        data-mute={!listening}
        data-solo={!cue}
        data-cleared={!!wall.quiet}
        onPointerDown={(e) => {
          e.currentTarget.dataset.input = 'pointer';
        }}
        onKeyDown={(e) => {
          e.currentTarget.dataset.input = 'keyboard';
          if (e.key === 'Escape' && expanded && !e.defaultPrevented) {
            e.preventDefault();
            e.stopPropagation();
            open('idle');
          }
        }}
      >
        <canvas className="neck" aria-hidden="true" />
        <canvas className="housing" aria-hidden="true" />
        <div className="remote-grip" {...props.grip}>
          {props.external && <span>{props.target}</span>}
        </div>
        <div className="wheel">
          <button
            type="button"
            className="dial"
            data-act="mic"
            {...pane('mic')}
            aria-label={mic + ' · ' + input.label + ' · Microphone settings'}
            title={input.label}
            onClick={() => toggle('mic')}
          >
            <span className="tick" aria-hidden="true" />
            <span className="optic" aria-hidden="true">
              <canvas className="trace" width="192" height="128" />
            </span>
            <span className="ribs" aria-hidden="true" />
            <span className="mic-icon">{listening ? <MicIcon /> : <MicOffIcon />}</span>
            <span className="mic-label">{mic}</span>
          </button>
        </div>
        <div className="tools wing">
          <button
            type="button"
            className="cap alloy hear"
            data-act="find"
            {...pane('find')}
            disabled={props.disconnected || pending}
            aria-label="Find reference from recent speech"
            title="Find reference from recent speech"
            onClick={find}
          >
            <SoundwaveIcon />
            <span>Find ref</span>
          </button>
          <button
            type="button"
            className="cap alloy dots"
            data-act="more"
            aria-expanded={mode === 'more' || nested}
            aria-controls={panelId}
            aria-label="More controls"
            onClick={() => open(mode === 'more' || nested ? 'idle' : 'more')}
          >
            <MoreIcon />
          </button>
        </div>
        <div className="display">
          <span className="rail" aria-hidden="true">
            <span />
          </span>
          <div className="tops" aria-live="polite">
            {channel('live', wall)}
            {cue && channel('ready', cue)}
          </div>
          {!expanded && (
            <button
              className="peek"
              type="button"
              data-act="read"
              aria-label={'Expand ' + current.label}
              aria-controls={panelId}
              aria-expanded={false}
              onClick={() => open(showCue ? 'ready' : 'live')}
            >
              <span data-notice={!!notice}>
                {notice || (props.external ? props.target + ' · ' : '') + (current.text || current.name)}
              </span>
              <ChevronDownIcon />
            </button>
          )}
        </div>
        <div className="keys wing">
          <button className="cap" {...action('undo', 'Undo last send')}>
            <UndoIcon />
            Undo
          </button>
          <button className="cap" {...action('clear', props.restore ? 'Restore screen' : 'Clear screen')}>
            <span className="legend">{props.restore ? 'Restore' : 'Clear'}</span>
          </button>
          <button
            className="send cap"
            {...action(
              'go',
              cue ? 'Go live with ' + describe(cue) + ' on ' + props.target : 'Go live · Nothing ready',
            )}
          >
            <span className="knurl" aria-hidden="true" />
            <span className="legend">Go live</span>
            <span className="knurl" aria-hidden="true" />
          </button>
          <button
            className="cap alloy"
            {...action('prev', props.external ? 'Previous on ' + props.target : 'Stage previous verse')}
          >
            <ChevronLeftIcon />
            Prev
          </button>
          <button
            className="cap alloy"
            {...action('next', props.external ? 'Next on ' + props.target : 'Stage next verse')}
          >
            Next
            <ChevronRightIcon />
          </button>
        </div>
        <div className="sr-content" id={panelId} hidden={!expanded}>
          <div className="bar">
            {nested && (
              <button className="exit" type="button" aria-label="Back to More" onClick={() => open('more')}>
                <ChevronLeftIcon />
              </button>
            )}
            {reading ? (
              <div className="group">
                <button
                  type="button"
                  aria-pressed={mode !== 'transcript'}
                  onClick={() => open(showCue ? 'ready' : 'live')}
                >
                  {current.label}
                </button>
                <button
                  type="button"
                  aria-pressed={mode === 'transcript'}
                  onClick={() => open('transcript')}
                >
                  <SoundwaveIcon />
                  Transcript
                </button>
              </div>
            ) : (
              names[mode]
            )}
            <button
              type="button"
              className="exit"
              aria-label="Collapse screen"
              onClick={() => open('idle')}
            >
              <ChevronUpIcon />
            </button>
          </div>
          <div className="caption">{caption}</div>
          <div className="detail" ref={detail}>
            {expanded && notice && <div data-notice="true">{notice}</div>}
            {body}
          </div>
        </div>
        <span className="a11y" role="status">
          {notice}
        </span>
        {props.resizeWindow && (
          <div
            className="sr-widen"
            role="separator"
            aria-orientation="vertical"
            aria-label="Drag to change the console's width"
            title="Drag to change the console's width"
            onPointerDown={widen}
          />
        )}
      </section>
    </div>
  );
}
