import { useState, type CSSProperties } from 'react';
import type { SlideTheme } from '../slide';
import type { LiveItem, ScreenState } from '../projector';
import { backgroundFor } from '../../../lib/backgroundDrop';
import { mediaSrc, useMediaLibrary } from '../mediaLibrary';
import { AUTOMATIC, NO_SCREEN, displayChoice, displayOptions } from '../dashboard/outputs/fromEngine';
import { ArrowCounterClockwise, ArrowsOut, ChevronDown, ChevronLeft, ChevronRight, EyeOff, Monitor, SquaresFour } from './icons';
import { InsideOut, wantsInsideOut } from './InsideOut';
import { MicPick, Pick, Picture, type Mic } from './parts';

const ASPECTS = [['16:9', '16/9'], ['16:10', '16/10'], ['4:3', '4/3']] as const;

export interface LiveOutputProps {
  theme: SlideTheme;
  live: LiveItem | null;
  slide: number;
  screen: ScreenState;
  ready: LiveItem | null;
  /** Ready enlarged over the picture — Space held, or pinned by a press. */
  peek: boolean;
  outputs: OutputsStatus | null;
  chooseDisplay: (choice: string) => void;
  openProjector: () => void;
  aspect: string;
  setAspect: (a: string) => void;
  fit: boolean;
  toggleFit: () => void;
  mic: Mic;
  stepLive: (n: -1 | 1) => void;
  showInVerses: () => void;
  undo: () => void;
  canUndo: boolean;
  toggleText: () => void;
  blackout: () => void;
  qr: () => void;
  armed: 'next' | 'previous' | 'space' | null;
}

/*
 * The live side as the owner settled it (decisions log, "Live output" and
 * "The system"): the room's picture crisp in the wall's box over the same
 * picture enlarged to fill the panel ("for now"), a hairline
 * round the box and "actual size on display" up its side; the lamp and the
 * words "Live output" at the top; the output screen, the ratio, the resize
 * button and the microphone along the bottom; the controls in a bar below.
 * The picture is drawn twice — once in the box (what the wall renders),
 * once behind it, enlarged — nothing is generated on the spot.
 *
 * Parked trial (another session, 2026-12-26): the picture turned inside out
 * behind itself — `localStorage.setItem('tri.backdrop', 'inside-out')` and
 * reload. The owner's word on 26 Dec: "remove it, it should be the screen
 * enlarged for now", so the enlarged picture is the default.
 */
export function LiveOutput(p: LiveOutputProps) {
  const library = useMediaLibrary();
  const [insideOut] = useState(wantsInsideOut);
  const media = backgroundFor(p.theme.backgroundId, library);
  const ground = media ? (media.kind === 'video' ? media.poster : mediaSrc(media)) : undefined;
  const main = p.outputs?.outputs.find((o) => o.id === 'main') ?? p.outputs?.outputs[0];
  const display = main && p.outputs ? p.outputs.displays.find((d) => d.id === main.displayId && main.fullscreen) : undefined;
  const displayName = main?.disabled ? 'No screen' : display ? display.name : main?.open ? 'This laptop' : 'Screen off';
  const size = display ? `${display.w} × ${display.h}` : '';
  const options = p.outputs ? displayOptions(p.outputs).map((v) => ({ value: v, label: v === NO_SCREEN ? 'No screen (off)' : v === AUTOMATIC ? 'Automatic' : v })) : [{ value: AUTOMATIC, label: 'Automatic' }];
  const choice = p.outputs ? displayChoice(p.outputs, main?.id ?? 'main') : AUTOMATIC;
  const ratio = ASPECTS.find(([a]) => a === p.aspect)?.[1] ?? '16/9';
  const lit = !!p.live && p.screen === 'live';
  const label = p.live?.reference ?? p.live?.label ?? 'Nothing live';

  return (
    <section className="broadcast">
      <div className="monitor" style={{ '--aspect': ratio } as CSSProperties}>
        <div className="stage-art" aria-hidden="true">
          {ground && !insideOut && <i><img alt="" src={ground} /></i>}
          {ground && insideOut && <InsideOut src={ground} dimness={45} softened={false} />}
        </div>
        <div className="glass" data-fit={p.fit || undefined}>
          <div id="projected" className="screen"><Picture theme={p.theme} item={p.live} slide={p.slide} screen={p.screen} /></div>
          <span className="actual">actual size on display</span>
        </div>
        {p.peek && p.ready && (
          <div className="peek-large" role="img" aria-label={`Ready: ${p.ready.label}`}>
            <b>Ready · {p.ready.label}</b>
            <Picture theme={p.theme} item={p.ready} />
          </div>
        )}
        <div className="out-top"><h2><i className={'led' + (lit ? ' red' : '')} /><span id="onair">Live output</span></h2></div>
        <div className="out-pickers" aria-label="Output">
          <Pick id="display" title="Output screen" value={choice} options={options} onChange={p.chooseDisplay}>
            <span className="glyph"><Monitor /></span>{displayName} {size && <span>{size}</span>}<ChevronDown data-icon="chevron-down" />
          </Pick>
          <i className="sep" />
          <Pick id="ratio" title="Picture ratio" value={p.aspect} options={ASPECTS.map(([a]) => ({ value: a, label: a }))} onChange={p.setAspect}>{p.aspect} <ChevronDown data-icon="chevron-down" /></Pick>
          <button id="fit" title="Double-click to go live" aria-label="Fit picture" aria-pressed={p.fit} onClick={p.toggleFit}><ArrowsOut data-icon="fit" /></button>
          <i className="sep" />
          <MicPick id="audio" mic={p.mic} />
        </div>
      </div>
      <section className="sk-glass sk-deck" aria-label="Live controls">
        <div className="sk-skip">
          <button aria-label="Previous live verse" title="Previous Live · −−" data-armed={p.armed === 'previous'} onClick={() => p.stepLive(-1)} disabled={!p.live || p.live.source !== 'scripture'}><ChevronLeft /></button>
          <button title="Show in Verses" onClick={p.showInVerses} disabled={!p.live}>{label}{p.live?.version && <small>{p.live.version}</small>}</button>
          <button aria-label="Next live verse" title="Next Live · ++" data-armed={p.armed === 'next'} onClick={() => p.stepLive(1)} disabled={!p.live || p.live.source !== 'scripture'}><ChevronRight /></button>
        </div>
        <span className="sk-divider" />
        <button title="Undo last live change · Ctrl Z" className="unlive" onClick={p.undo} disabled={!p.canUndo}><ArrowCounterClockwise />Undo<kbd>Ctrl Z</kbd></button>
        <div className="sk-cut">
          <button aria-pressed={p.screen === 'clear'} data-armed={p.armed === 'space'} title="Clear or restore text · Space twice" onClick={p.toggleText}><EyeOff />{p.screen === 'clear' ? 'Restore text' : 'Clear text'}</button>
          <button aria-pressed={p.screen === 'black'} onClick={p.blackout}><i />Blackout</button>
          <button onClick={p.qr}><SquaresFour />QR code</button>
        </div>
      </section>
    </section>
  );
}
