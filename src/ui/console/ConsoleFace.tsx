import { useLayoutEffect, useRef, useState, type HTMLAttributes, type InputHTMLAttributes } from 'react';
import { versionLabel } from '../../../shared/bibleVersions';
import {
  CheckIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, CloseIcon, MicIcon, MicOffIcon,
  PlayIcon, SearchIcon, SwapIcon, UndoIcon,
} from '../icons';
import { ConsolePanel } from './ConsolePanel';
import './palette.css';
import './model.css';
import './orbit.css';
import './silver.css';
import './face.css';

type Finish = 'orbit' | 'silver';
const preference = 'trilorah.console.finish';
function initialFinish(): Finish {
  const override = new URLSearchParams(location.search).get('skin');
  if (override === 'silver' || override === 'orbit') return override;
  try { if (localStorage.getItem(preference) === 'silver') return 'silver'; } catch { /* Storage may be blocked. */ }
  return 'orbit';
}

type Line = { label: string; name: string; version?: string; quiet?: boolean };
type Action = { label: string; title?: string; disabled?: boolean; press: () => void };
type FaceProps = {
  wall: Line;
  cue: Line;
  detail: string;
  mic: Action & { listening: boolean };
  recover: Action;
  clear: Action;
  back: Action;
  forward: Action;
  take: Action;
  stage: Action;
  input: InputHTMLAttributes<HTMLInputElement>;
  version: string;
  versions: readonly string[];
  versionNames?: ReadonlyMap<string, string>;
  onVersion: (value: string) => void;
  onClose: () => void;
  grip?: HTMLAttributes<HTMLDivElement>;
};

function action({ label, title, disabled, press }: Action) {
  return { 'aria-label': label, title: title ?? label, disabled, onClick: press };
}

function Readout({ item, live = false }: { item: Line; live?: boolean }) {
  return <div className={live ? 'ds-air' : 'ds-cue'} data-quiet={!!item.quiet} role="status">
    <span>{item.label}</span><b title={item.name}>{item.name}</b>
    {item.version && <small>{item.version}</small>}
  </div>;
}

function Track({ item }: { item: Line }) {
  return <div className="cc-track" role="status">
    <b className="cc-label">{item.label}</b>
    <strong className="cc-title" title={item.name}>{item.name}{item.version && <small>{item.version}</small>}</strong>
  </div>;
}

/** Rendering only. The rehearsal and the floating window own their own
 * actions and data. Changing the casting must never issue a command. */
export function ConsoleFace(props: FaceProps) {
  const { wall, cue, mic, recover, clear, back, forward, take, stage, version, versions } = props;
  const [finish, setFinish] = useState(initialFinish);
  const [picking, setPicking] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const switcher = useRef<HTMLButtonElement>(null);
  const moved = useRef(false);
  const orbit = finish === 'orbit';
  const other = orbit ? 'Silver' : 'Orbit';

  useLayoutEffect(() => {
    if (moved.current) {
      switcher.current?.focus({ preventScroll: true });
      moved.current = false;
    }
    const node = body.current!;
    if (finish !== 'orbit') {
      delete node.dataset.compact;
      return;
    }
    const resize = () => {
      const w = node.clientWidth;
      const compact = w < 650;
      node.dataset.compact = String(compact);
      node.style.setProperty('--scale', String(w / (compact ? 400 : 828)));
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    return () => observer.disconnect();
  }, [finish]);

  function swap() {
    const next = orbit ? 'silver' : 'orbit';
    moved.current = true;
    setFinish(next);
    try { localStorage.setItem(preference, next); } catch { /* In-memory selection still works. */ }
  }

  const change = <button type="button" className="tc-key tc-switch" ref={switcher}
    aria-label={'Switch to ' + other} title={'Switch to ' + other} onClick={swap}>
    <SwapIcon size={14} /><span>{other}</span>
  </button>;
  const close = <button type="button" className={orbit ? 'ds-exit' : 'cc-close'} title="Close console" aria-label="Close console" onClick={props.onClose}>
    <CloseIcon size={17} />
  </button>;
  const micIcon = mic.listening ? <MicIcon size={16} /> : <MicOffIcon size={16} />;
  const micText = mic.listening ? 'Listening' : 'Mic off';
  const versionKey = <button type="button" className={orbit ? 'ds-version' : 'cc-key tc-key'}
    title="Bible version" aria-label={'Bible version · ' + version} aria-haspopup="dialog" aria-expanded={picking}
    disabled={!versions.length} onClick={() => setPicking(true)}>
    {version || 'Bible'}<ChevronDownIcon size={14} />
  </button>;
  const command = <div className={orbit ? 'ds-search' : 'cc-command'}>
    <label className={orbit ? 'ds-field' : 'cc-find'}>
      <SearchIcon size={16} /><input type="search" spellCheck={false} autoComplete="off" {...props.input} />
    </label>
    {orbit ? versionKey : <div className="cc-version">Bible version{versionKey}</div>}
    <button type="button" className={orbit ? 'ds-stage' : 'cc-stage cc-key tc-key'} {...action(stage)}>Stage</button>
  </div>;
  const undo = <button type="button" className={orbit ? 'ds-undo' : 'cc-key tc-key cc-undo'} {...action(recover)}>
    <UndoIcon size={15} />{recover.label}
  </button>;
  const blank = <button type="button" className={orbit ? 'ds-clear' : 'cc-key tc-key cc-clear'} {...action(clear)}>{clear.label}</button>;
  const arrows = <>
    <button type="button" className={orbit ? 'ds-back' : 'cc-key tc-key'} {...action(back)}><ChevronLeftIcon size={22} /></button>
    <button type="button" className={orbit ? 'ds-forward' : 'cc-key tc-key'} {...action(forward)}><ChevronRightIcon size={22} /></button>
  </>;
  const send = <button type="button" className={orbit ? 'ds-send' : 'cc-key tc-key cc-send'} {...action(take)}>
    <PlayIcon size={17} />Go live
  </button>;
  const text = <p key={cue.name + cue.version} className={orbit ? 'ds-text' : 'cc-text'}>{props.detail}</p>;

  return <>
    <div ref={body} className="tc-body" data-finish={finish}>
      {orbit ? <div className="ds-model">
        <div className="or-case" data-listening={mic.listening}>
          <div className="tc-grip" {...props.grip}><b className="or-type">Trilorah</b></div>
          {change}{close}
          <div className="or-lens"><Readout item={wall} live /><Readout item={cue} />{text}{command}</div>
          <button type="button" className="ds-mic" data-on={mic.listening} {...action(mic)}>
            <span>{micIcon}{micText}</span>
          </button>
          <i className="or-light" aria-hidden />
          <div className="or-pad">{undo}{blank}{arrows}{send}</div>
        </div>
      </div> : <div className="cc-unit" data-listening={mic.listening}>
        <div className="cc-alloy" aria-hidden />
        <svg className="cc-lights" viewBox="0 0 840 470" aria-hidden preserveAspectRatio="none">
          <path d="M801 120C773 191 776 281 801 351" />
          <path d="M801 120C773 191 776 281 801 351" pathLength="100" />
        </svg>
        <div className="cc-grip" {...props.grip}><span>Trilorah</span></div>
        <button className="cc-mic" type="button" {...action(mic)}>
          <span className="cc-mic-cap">{micIcon}</span>
          <span className="cc-indicator"><span>{micText}</span><i aria-hidden /></span>
        </button>
        {change}{close}
        <div className="cc-glass">
          <div className="cc-wall" data-cleared={!!wall.quiet}><Track item={wall} />{undo}{blank}</div>
          <div className="cc-next" data-ready={!cue.quiet}>
            <Track item={cue} />
            <div className="cc-rocker">{arrows}</div>{send}
          </div>
          {text}{command}
        </div>
      </div>}
    </div>
    <ConsolePanel title="Bible version" open={picking} close={() => setPicking(false)}>
      <div className="tc-versions" onKeyDown={event => {
        const buttons = [...event.currentTarget.querySelectorAll('button')];
        const i = buttons.indexOf(event.target as HTMLButtonElement);
        const next = { ArrowUp: i - 1, ArrowDown: i + 1, Home: 0, End: buttons.length - 1 }[event.key];
        if (next === undefined) return;
        event.preventDefault();
        buttons[(next + buttons.length) % buttons.length]?.focus();
      }}>
        {versions.map(v => <button type="button" key={v} aria-pressed={version === v} data-current={version === v}
          onClick={() => { setPicking(false); if (v !== version) props.onVersion(v); }}>
          <b>{v}</b><span>{props.versionNames?.get(v) ?? versionLabel(v).replace(v + ' · ', '')}</span>
          {v === version && <CheckIcon size={16} />}
        </button>)}
      </div>
    </ConsolePanel>
  </>;
}
