import { useEffect, useRef, useState, type ReactNode } from 'react';

/*
 * The 7.css look test: Trilorah's LIVE screen, an Options dialog and the
 * phone-mic connect dialog as Windows 7 Aero windows on a fake desktop.
 * Windows drag by their title bars, come to the front on click, and
 * minimize to the taskbar. Sample data only: nothing here touches window.api.
 *
 * Every bevel and gradient comes from 7.css (MIT). The two device drawings
 * in the phone dialog are original SVG, not Microsoft icons.
 */

type WinId = 'live' | 'options' | 'phone';
type Win = { x: number; y: number; w: number; open: boolean; max: boolean };

const TITLES: Record<WinId, string> = {
  live: 'Trilorah — LIVE',
  options: 'Trilorah Options',
  phone: 'Connecting phone mic',
};

type Verse = { ref: string; text: string };
const VERSES: Verse[] = [
  { ref: 'John 3:16', text: 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.' },
  { ref: 'Romans 8:28', text: 'And we know that all things work together for good to them that love God, to them who are the called according to his purpose.' },
  { ref: 'Psalm 23:1', text: 'The LORD is my shepherd; I shall not want.' },
  { ref: 'Isaiah 40:31', text: 'But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles; they shall run, and not be weary; and they shall walk, and not faint.' },
];
const CATCHES = [
  { time: '10:41', ref: 'John 3:16', heard: '“for God so loved the world”', kind: 'verse', v: 0 },
  { time: '10:38', ref: 'Romans 8:28', heard: '“all things work together for good”', kind: 'verse', v: 1 },
  { time: '10:33', ref: 'Psalm 23:1', heard: '“the Lord is my shepherd”', kind: 'verse', v: 2 },
  { time: '10:29', ref: 'Amazing Grace', heard: '“how sweet the sound”', kind: 'song', v: -1 },
  { time: '10:24', ref: 'Isaiah 40:31', heard: '“mount up with wings as eagles”', kind: 'verse', v: 3 },
];

export function SevenLab() {
  const [wins, setWins] = useState<Record<WinId, Win>>({
    live: { x: 36, y: 24, w: 860, open: true, max: false },
    options: { x: 924, y: 24, w: 460, open: true, max: false },
    phone: { x: 944, y: 486, w: 420, open: true, max: false },
  });
  const [order, setOrder] = useState<WinId[]>(['phone', 'options', 'live']);
  const front = order[order.length - 1];
  const raise = (id: WinId) => setOrder(o => [...o.filter(x => x !== id), id]);
  const patch = (id: WinId, p: Partial<Win>) => setWins(w => ({ ...w, [id]: { ...w[id], ...p } }));

  const [balloon, setBalloon] = useState(true);

  const frame = (id: WinId, body: ReactNode, opts: { help?: boolean; resizable?: boolean } = {}) => {
    const w = wins[id];
    if (!w.open) return null;
    return (
      <Window
        key={id}
        title={TITLES[id]}
        state={w}
        z={order.indexOf(id) + 1}
        active={front === id}
        help={opts.help}
        resizable={opts.resizable}
        onFocus={() => raise(id)}
        onMove={(x, y) => patch(id, { x, y })}
        onMin={() => {
          patch(id, { open: false });
          setOrder(o => [id, ...o.filter(x => x !== id)]);
        }}
        onMax={() => patch(id, { max: !w.max })}
        onClose={() => patch(id, { open: false })}
      >
        {body}
      </Window>
    );
  };

  return (
    <div className="sv-desktop">
      {frame('live', <LiveBody onCaughtShown={() => setBalloon(false)} />, { resizable: true })}
      {frame('options', <OptionsBody onDone={() => patch('options', { open: false })} />, { help: true })}
      {frame('phone', <PhoneBody onCancel={() => patch('phone', { open: false })} />)}

      <footer className="sv-taskbar">
        <button className="sv-orb" aria-label="Trilorah">T</button>
        {(Object.keys(TITLES) as WinId[]).map(id => (
          <button
            key={id}
            className={`sv-task${wins[id].open && front === id ? ' is-front' : ''}${wins[id].open ? '' : ' is-min'}`}
            onClick={() => {
              if (!wins[id].open) patch(id, { open: true });
              raise(id);
            }}
          >
            {TITLES[id]}
          </button>
        ))}
        <div className="sv-tray">
          <span className="sv-tray-dot" title="Listening" />
          <span>10:41</span>
        </div>
        {balloon ? (
          <div role="tooltip" className="sv-balloon is-top is-left">
            <button className="sv-balloon-x" aria-label="Close" onClick={() => setBalloon(false)}>×</button>
            <strong>John 3:16 caught</strong>
            <p>It's on preview. Press Go live to show it on the wall.</p>
          </div>
        ) : null}
      </footer>
    </div>
  );
}

/* ---------------------------------------------------------------- window */

function Window(props: {
  title: string;
  state: Win;
  z: number;
  active: boolean;
  help?: boolean;
  resizable?: boolean;
  onFocus: () => void;
  onMove: (x: number, y: number) => void;
  onMin: () => void;
  onMax: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const { state, z, active } = props;
  const drag = useRef<{ dx: number; dy: number } | null>(null);

  const style = state.max
    ? { left: 0, top: 0, width: '100%', height: 'calc(100% - 40px)', zIndex: z }
    : { left: state.x, top: state.y, width: state.w, zIndex: z };

  return (
    <div
      className={`window glass sv-window${active ? ' active' : ''}${state.max ? ' is-max' : ''}`}
      style={style}
      onPointerDown={props.onFocus}
    >
      <div
        className="title-bar"
        onDoubleClick={props.resizable ? props.onMax : undefined}
        onPointerDown={e => {
          if ((e.target as HTMLElement).closest('button') || state.max) return;
          drag.current = { dx: e.clientX - state.x, dy: e.clientY - state.y };
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={e => {
          if (!drag.current) return;
          props.onMove(Math.max(-200, e.clientX - drag.current.dx), Math.max(0, e.clientY - drag.current.dy));
        }}
        onPointerUp={() => (drag.current = null)}
      >
        <div className="title-bar-text">{props.title}</div>
        <div className="title-bar-controls">
          {props.help ? <button aria-label="Help" /> : <button aria-label="Minimize" onClick={props.onMin} />}
          {props.resizable ? <button aria-label={state.max ? 'Restore' : 'Maximize'} onClick={props.onMax} /> : null}
          <button aria-label="Close" onClick={props.onClose} />
        </div>
      </div>
      {props.children}
    </div>
  );
}

/* ------------------------------------------------------------------ LIVE */

function LiveBody({ onCaughtShown }: { onCaughtShown: () => void }) {
  const [listening, setListening] = useState(true);
  const [level, setLevel] = useState(0.5);
  const [preview, setPreview] = useState<Verse | null>(VERSES[0]);
  const [live, setLive] = useState<Verse | 'black' | null>(VERSES[1]);
  const [picked, setPicked] = useState(0);
  const [tab, setTab] = useState('catches');

  useEffect(() => {
    if (!listening) return setLevel(0);
    const t = setInterval(() => setLevel(0.25 + Math.random() * 0.65), 140);
    return () => clearInterval(t);
  }, [listening]);

  return (
    <>
      <ul role="menubar" className="can-hover">
        <li role="menuitem" tabIndex={0} aria-haspopup="true">
          File
          <ul role="menu">
            <li role="menuitem"><button>Open a run of service…</button></li>
            <li role="menuitem"><button>Import from another app…</button></li>
            <li role="menuitem" className="has-divider"><button>Save service notes</button></li>
            <li role="menuitem"><button>Exit</button></li>
          </ul>
        </li>
        <li role="menuitem" tabIndex={0} aria-haspopup="true">
          Service
          <ul role="menu">
            <li role="menuitem"><button onClick={() => setListening(l => !l)}>{listening ? 'Stop listening' : 'Start listening'}</button></li>
            <li role="menuitem" className="has-divider"><button>Practice sermon (no microphone)</button></li>
            <li role="menuitem"><button onClick={() => setLive(null)}>Clear the wall</button></li>
            <li role="menuitem"><button onClick={() => setLive('black')}>Black</button></li>
          </ul>
        </li>
        <li role="menuitem" tabIndex={0} aria-haspopup="true">
          View
          <ul role="menu">
            <li role="menuitem"><button>Operator</button></li>
            <li role="menuitem"><button>Dashboard</button></li>
            <li role="menuitem"><button>Preacher</button></li>
          </ul>
        </li>
        <li role="menuitem" tabIndex={0}>Help</li>
      </ul>

      <div className="window-body has-space sv-live">
        <div className="sv-toolbar">
          <button className="default" onClick={() => setListening(l => !l)} style={{ minWidth: 112 }}>
            {listening ? 'Stop listening' : 'Start listening'}
          </button>
          <select defaultValue="mac">
            <option value="mac">MacBook Pro Microphone</option>
            <option value="phone">Phone mic over Wi-Fi</option>
            <option value="desk">Sound desk (USB)</option>
          </select>
          <div role="progressbar" className={`sv-level${listening ? ' animate' : ''}`} title="mic level">
            <div style={{ width: `${Math.round(level * 100)}%` }} />
          </div>
          <input type="search" className="sv-search" placeholder="Search scripture or song" />
        </div>

        <div className="sv-stage">
          <fieldset>
            <legend>Preview</legend>
            <Well v={preview} />
            <div className="sv-row">
              <button onClick={() => setPicked(p => Math.max(0, p - 1))}>‹</button>
              <button onClick={() => setPicked(p => Math.min(VERSES.length - 1, p + 1))}>›</button>
              <span className="sv-grow" />
              <button
                className="default"
                disabled={!preview}
                onClick={() => {
                  if (!preview) return;
                  setLive(preview);
                  onCaughtShown();
                }}
              >
                Go live
              </button>
            </div>
          </fieldset>
          <fieldset>
            <legend>Live</legend>
            <Well v={live} live />
            <div className="sv-row">
              <button>Show QR</button>
              <span className="sv-grow" />
              <button onClick={() => setLive('black')}>Black</button>
              <button onClick={() => setLive(null)}>Clear</button>
            </div>
          </fieldset>
        </div>

        <menu role="tablist" aria-label="Library">
          {[
            ['catches', 'Catches'],
            ['songs', 'Songs'],
            ['media', 'Media'],
            ['schedule', 'Run of service'],
          ].map(([id, label]) => (
            <button key={id} role="tab" aria-controls={`tab-${id}`} aria-selected={tab === id} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </menu>
        <article role="tabpanel" id={`tab-${tab}`} className="sv-panel">
          {tab === 'catches' ? (
            <div className="sv-table has-scrollbar">
              <table className="has-shadow">
                <thead>
                  <tr>
                    <th style={{ width: 52 }}>Time</th>
                    <th style={{ width: 120 }}>Caught</th>
                    <th>What was said</th>
                    <th style={{ width: 70 }}>Kind</th>
                  </tr>
                </thead>
                <tbody>
                  {CATCHES.map((c, i) => (
                    <tr
                      key={c.time}
                      className={picked === i ? 'highlighted' : ''}
                      onClick={() => {
                        setPicked(i);
                        if (c.v >= 0) setPreview(VERSES[c.v]);
                      }}
                    >
                      <td>{c.time}</td>
                      <td>{c.ref}</td>
                      <td>{c.heard}</td>
                      <td>{c.kind}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="sv-empty">Sample lab: only Catches is filled in.</p>
          )}
        </article>
      </div>
      <div className="status-bar">
        <p className="status-bar-field">{listening ? 'Listening' : 'Not listening'}</p>
        <p className="status-bar-field">KJV</p>
        <p className="status-bar-field">2 screens</p>
        <p className="status-bar-field">Phone page: 14 people</p>
      </div>
    </>
  );
}

function Well({ v, live }: { v: Verse | 'black' | null; live?: boolean }) {
  return (
    <div className={`sv-well${live ? ' is-live' : ''}`}>
      {v === 'black' ? null : v ? (
        <>
          <p className="sv-verse">{v.text}</p>
          <span className="sv-ref">{v.ref} · KJV</span>
        </>
      ) : (
        <span className="sv-ref">{live ? 'clear' : 'nothing staged'}</span>
      )}
      {live ? <span className="sv-onair">LIVE</span> : null}
    </div>
  );
}

/* --------------------------------------------------------------- options */

function OptionsBody({ onDone }: { onDone: () => void }) {
  const [tab, setTab] = useState('general');
  const [dirty, setDirty] = useState(false);
  const touch = () => setDirty(true);
  return (
    <div className="window-body has-space sv-options">
      <menu role="tablist" aria-label="Options">
        {[
          ['general', 'General'],
          ['wall', 'Wall'],
          ['outputs', 'Outputs'],
          ['trust', 'Trust'],
        ].map(([id, label]) => (
          <button key={id} role="tab" aria-controls={`opt-${id}`} aria-selected={tab === id} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </menu>
      <article role="tabpanel" id={`opt-${tab}`} className="sv-opt-panel">
        {tab === 'general' ? (
          <>
            <fieldset>
              <legend>Bible</legend>
              <div className="sv-field">
                <label htmlFor="sv-ver">Version</label>
                <select id="sv-ver" defaultValue="kjv" onChange={touch}>
                  <option value="kjv">King James Version (KJV)</option>
                  <option value="web">World English Bible (WEB)</option>
                  <option value="asv">American Standard Version (ASV)</option>
                </select>
              </div>
            </fieldset>
            <fieldset>
              <legend>When something is caught</legend>
              <div className="sv-check">
                <input type="checkbox" id="sv-glow" defaultChecked onChange={touch} />
                <label htmlFor="sv-glow">Glow the screen edge when a scripture is named</label>
              </div>
              <div className="sv-check">
                <input type="checkbox" id="sv-songs" defaultChecked onChange={touch} />
                <label htmlFor="sv-songs">Offer a song after 7 matching words</label>
              </div>
              <p className="sv-note">A caught verse always waits on preview until you press Go live.</p>
            </fieldset>
          </>
        ) : tab === 'wall' ? (
          <fieldset>
            <legend>How scripture looks on the wall</legend>
            <Slider label="Text size" value={55} onChange={touch} />
            <Slider label="Boldness" value={60} onChange={touch} />
            <Slider label="Shadow" value={30} onChange={touch} />
          </fieldset>
        ) : tab === 'outputs' ? (
          <fieldset>
            <legend>Each screen and its job</legend>
            <ul role="listbox" className="has-shadow has-hover sv-list">
              <li role="option" aria-selected="true">Built-in display — operator</li>
              <li role="option">Projector (HDMI) — scripture and songs</li>
              <li role="option">Stage monitor — timer and next item</li>
            </ul>
          </fieldset>
        ) : (
          <fieldset>
            <legend>How sure before a catch is staged</legend>
            <Slider label="" value={70} left="Careful" right="Eager" onChange={touch} />
            <p className="sv-note">Careful stages fewer, surer catches. Eager stages more and lets you skip the misses.</p>
          </fieldset>
        )}
      </article>
      <section className="sv-buttons">
        <button className="default" onClick={onDone}>OK</button>
        <button onClick={onDone}>Cancel</button>
        <button disabled={!dirty} onClick={() => setDirty(false)}>Apply</button>
      </section>
    </div>
  );
}

function Slider({ label, value, left = 'Less', right = 'More', onChange }: { label: string; value: number; left?: string; right?: string; onChange: () => void }) {
  const [v, setV] = useState(value);
  return (
    <div className="sv-slider">
      {label ? <span className="sv-slider-label">{label}</span> : null}
      <span>{left}</span>
      <input
        type="range"
        min={0}
        max={100}
        value={v}
        onChange={e => {
          setV(Number(e.target.value));
          onChange();
        }}
      />
      <span>{right}</span>
    </div>
  );
}

/* ----------------------------------------------------------- phone mic */

function PhoneBody({ onCancel }: { onCancel: () => void }) {
  const [pct, setPct] = useState(38);
  useEffect(() => {
    const t = setInterval(() => setPct(p => (p >= 100 ? 38 : Math.min(100, p + Math.ceil(Math.random() * 6)))), 450);
    return () => clearInterval(t);
  }, []);
  const done = pct >= 100;
  const step = pct < 60 ? 'Waiting for the phone to scan the code…' : pct < 90 ? 'Waiting for you to approve the phone…' : done ? 'Phone mic connected.' : 'Opening the line…';
  return (
    <div className="window-body has-space sv-phone">
      <div className="sv-link">
        <LaptopArt />
        <div className="sv-dots" data-moving={done ? undefined : ''}>
          {Array.from({ length: 9 }, (_, i) => <i key={i} />)}
          <b />
          <i /><i />
        </div>
        <PhoneArt />
      </div>
      <div role="progressbar" className={done ? '' : 'animate'}>
        <div style={{ width: `${pct}%` }} />
      </div>
      <div className="sv-phone-text">
        <span>{step}</span>
        <span>{pct}%</span>
      </div>
      <p className="sv-note">The phone sends its sound straight to this laptop over your Wi-Fi.</p>
      <section className="sv-buttons">
        <button onClick={onCancel}>{done ? 'Close' : 'Cancel'}</button>
      </section>
    </div>
  );
}

/* Original line drawings in the chunky late-90s isometric manner. */
function LaptopArt() {
  return (
    <svg width="72" height="56" viewBox="0 0 72 56" shapeRendering="crispEdges" aria-hidden>
      <polygon points="14,4 58,4 58,36 14,36" fill="#d9d6cc" stroke="#222" />
      <rect x="18" y="8" width="36" height="24" fill="#1d3f8f" stroke="#222" />
      <rect x="22" y="12" width="4" height="2" fill="#9fc0ff" />
      <rect x="22" y="16" width="14" height="2" fill="#9fc0ff" />
      <rect x="22" y="20" width="10" height="2" fill="#9fc0ff" />
      <polygon points="8,40 64,40 70,50 2,50" fill="#e6e3d9" stroke="#222" />
      <rect x="12" y="42" width="48" height="2" fill="#a9a59a" />
      <rect x="16" y="45" width="40" height="2" fill="#a9a59a" />
      <rect x="54" y="33" width="2" height="2" fill="#2fd04a" />
    </svg>
  );
}

function PhoneArt() {
  return (
    <svg width="40" height="56" viewBox="0 0 40 56" shapeRendering="crispEdges" aria-hidden>
      <rect x="8" y="2" width="24" height="50" rx="3" fill="#2b2d33" stroke="#111" />
      <rect x="11" y="8" width="18" height="34" fill="#1d3f8f" />
      <rect x="15" y="14" width="10" height="10" fill="#fff" />
      <rect x="16" y="15" width="3" height="3" fill="#1d3f8f" />
      <rect x="21" y="15" width="3" height="3" fill="#1d3f8f" />
      <rect x="16" y="20" width="3" height="3" fill="#1d3f8f" />
      <rect x="21" y="21" width="2" height="2" fill="#1d3f8f" />
      <rect x="16" y="46" width="8" height="2" fill="#555" />
    </svg>
  );
}
