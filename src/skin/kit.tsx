import type { CSSProperties, ReactNode } from 'react';

/*
 * The chassis kit, as React. Every piece is a thin wrapper over chassis.css:
 * no logic yet, no engine. Behaviors (UI SDK / Radix) arrive once the
 * geometry is signed off.
 */

type Kids = { children?: ReactNode; className?: string; style?: CSSProperties };

export function Panel({ title, children, screws, className = '', style, grow }: Kids & { title?: string; screws?: boolean; grow?: boolean }) {
  return (
    <section className={`ch-panel ${className}`} style={{ ...(grow ? { flex: 1 } : null), ...style }} data-screws={screws ? '' : undefined}>
      {title ? <TitleStrip>{title}</TitleStrip> : null}
      <div className="ch-panel__body">{children}</div>
    </section>
  );
}

export function TitleStrip({ children, buttons = true }: { children: ReactNode; buttons?: boolean }) {
  return (
    <header className="ch-title">
      <span className="ch-title__cap" aria-hidden />
      <span className="ch-title__text">{children}</span>
      {buttons ? <WinButtons /> : null}
    </header>
  );
}

/*
 * Window keys: minimize, maximize, close. They hang from the top edge of the
 * title strip inside a chamfered housing (no border on top), brushed metal
 * with dark glyphs set low; close is red with a small LED. Glyphs are drawn
 * on a 9px grid, not font characters, so they stay crisp in every finish.
 * `state` forces a look for the kit's state row.
 */
type WinKind = 'min' | 'max' | 'close';
const WIN_LABEL: Record<WinKind, string> = { min: 'Minimize', max: 'Maximize', close: 'Close' };

function WinGlyph({ kind }: { kind: WinKind }) {
  return (
    <svg viewBox="0 0 11 11" aria-hidden>
      {kind === 'min' ? <rect x="2" y="7.5" width="7" height="1.5" fill="currentColor" /> : null}
      {kind === 'max' ? <path d="M2 2h7v7H2z M3.3 3.3v4.4h4.4V3.3z" fill="currentColor" fillRule="evenodd" /> : null}
      {kind === 'close' ? <path d="M2.3 2.3l6.4 6.4M8.7 2.3L2.3 8.7" stroke="currentColor" strokeWidth="1.1" /> : null}
    </svg>
  );
}

export function WinButtons({ state }: { state?: 'hover' | 'down' }) {
  return (
    <span className="ch-title__btns">
      {(['min', 'max', 'close'] as const).map(kind => (
        <button key={kind} type="button" className="ch-wbtn" data-kind={kind} data-state={state} aria-label={WIN_LABEL[kind]} title={WIN_LABEL[kind]}>
          {kind === 'close' ? <span className="ch-wbtn__led" aria-hidden /> : null}
          <WinGlyph kind={kind} />
        </button>
      ))}
    </span>
  );
}

export function Btn({ children, lit, pressed, sq, primary, className = '', style }: Kids & { lit?: boolean; pressed?: boolean; sq?: boolean; primary?: boolean }) {
  return (
    <button
      type="button"
      className={`ch-btn ${sq ? 'ch-btn--sq' : ''} ${primary ? 'ch-btn--primary' : ''} ${className}`}
      data-lit={lit ? '' : undefined}
      data-pressed={pressed ? '' : undefined}
      style={style}
    >
      {children}
    </button>
  );
}

export function Tray({ children, className = '' }: Kids) {
  return <div className={`ch-tray ${className}`}>{children}</div>;
}

export function Led({ level = 0.6, tone, vertical, style }: { level?: number; tone?: 'warn' | 'live'; vertical?: boolean; style?: CSSProperties }) {
  return <div className={`ch-led ${vertical ? 'ch-led--v' : ''}`} data-tone={tone} style={{ ['--level' as string]: level, ...style }} />;
}

export function Lcd({ children, className = '', style }: Kids) {
  return <div className={`ch-lcd ${className}`} style={style}>{children}</div>;
}

export function Well({ label, live, children, style }: Kids & { label?: string; live?: boolean }) {
  return (
    <div className="ch-well" data-live={live ? '' : undefined} style={style}>
      {children ?? <span>{live ? 'live picture' : 'preview picture'}</span>}
      {label ? <span className="ch-well__label">{label}</span> : null}
    </div>
  );
}

export function Fader({ label, value = 0.5, display }: { label: string; value?: number; display?: string }) {
  return (
    <div className="ch-fader">
      <span className="ch-fader__label">{label}</span>
      <div className="ch-fader__rail" style={{ ['--value' as string]: value }}>
        <span className="ch-fader__fill" />
        <span className="ch-fader__cap" />
      </div>
      <span className="ch-fader__val">{display ?? Math.round(value * 100)}</span>
    </div>
  );
}

export function List({ rows, selected = -1, numbered }: { rows: Array<{ text: string; meta?: string }>; selected?: number; numbered?: boolean }) {
  return (
    <div className="ch-list">
      {rows.map((r, i) => (
        <div className="ch-list__row" key={i} data-selected={i === selected ? '' : undefined}>
          {numbered ? <span className="ch-list__num">{i + 1}.</span> : null}
          <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.text}</span>
          {r.meta ? <span className="ch-list__meta">{r.meta}</span> : null}
        </div>
      ))}
    </div>
  );
}

export function Field({ placeholder, value, style }: { placeholder?: string; value?: string; style?: CSSProperties }) {
  return <div className="ch-field" data-placeholder={value ? undefined : ''} style={style}>{value ?? placeholder}</div>;
}

export function Group({ legend, children, style }: Kids & { legend: string }) {
  return (
    <div className="ch-group" style={style}>
      <span className="ch-group__legend">{legend}</span>
      {children}
    </div>
  );
}

export function Splitter({ horizontal }: { horizontal?: boolean }) {
  return <div className={`ch-splitter ${horizontal ? 'ch-splitter--h' : ''}`} role="separator" />;
}

export function Orb({ state = 'listening', size = 40 }: { state?: 'off' | 'listening' | 'catch' | 'live'; size?: number }) {
  return <div className="ch-orb" data-state={state} style={{ ['--size' as string]: `${size}px` }} />;
}

/** A reserved space for a sketch the owner is bringing. Numbered to the sketch list. */
export function Slot({ n, what, style, minHeight }: { n?: number | string; what: string; style?: CSSProperties; minHeight?: number }) {
  return (
    <div className="ch-slot" style={{ minHeight, ...style }}>
      <div>
        <b>{n != null ? `reserved · sketch ${n}` : 'reserved'}</b>
        {what}
      </div>
    </div>
  );
}
