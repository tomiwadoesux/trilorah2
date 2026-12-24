import { useLayoutEffect, useRef, useState, type HTMLAttributes, type InputHTMLAttributes } from 'react';
import type { ReadoutLine as Line } from './readout';
import {
  ChevronLeftIcon, ChevronRightIcon, CloseIcon, MicIcon, MicOffIcon,
  PlayIcon, SearchIcon, SwapIcon, UndoIcon,
} from '../icons';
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

type Action = { label: string; title?: string; disabled?: boolean; press: () => void };
type FaceProps = {
  wall: Line;
  cue: Line | null;
  detail: string;
  mic: Action & { listening: boolean };
  recover: Action;
  clear: Action;
  back: Action;
  forward: Action;
  take: Action;
  stage: Action;
  input: InputHTMLAttributes<HTMLInputElement>;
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
    <strong className="cc-title" title={[item.name, item.version].filter(Boolean).join(' · ')}>
      <span>{item.name}</span>{item.version && <small>{item.version}</small>}
    </strong>
  </div>;
}

/** Rendering only. The rehearsal and the floating window own their own
 * actions and data. Changing the casting must never issue a command. */
export function ConsoleFace(props: FaceProps) {
  const { wall, cue, mic, recover, clear, back, forward, take, stage } = props;
  const [finish, setFinish] = useState(initialFinish);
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
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(resize);
    });
    observer.observe(node);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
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
  const command = <div className={orbit ? 'ds-search' : 'cc-command'}>
    <label className={orbit ? 'ds-field' : 'cc-find'}>
      <SearchIcon size={16} /><input type="search" spellCheck={false} autoComplete="off" {...props.input} />
    </label>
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
  const reading = cue ?? wall;
  const text = <p key={reading.name + reading.version} className={orbit ? 'ds-text' : 'cc-text'}>{props.detail}</p>;

  return <div ref={body} className="tc-body" data-finish={finish} data-solo={!cue}>
    {orbit ? <div className="ds-model">
      <div className="or-case" data-listening={mic.listening}>
        <div className="tc-grip" {...props.grip}><b className="or-type">Trilorah</b></div>
        {change}{close}
        <div className="or-lens"><Readout item={wall} live />{cue && <Readout item={cue} />}{text}{command}</div>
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
        <div className="cc-next" data-ready={!!cue && !cue.quiet}>
          {cue && <Track item={cue} />}
          <div className="cc-rocker">{arrows}</div>{send}
        </div>
        {text}{command}
      </div>
    </div>}
  </div>;
}
