import type { CSSProperties } from 'react';
import { MaskedSpeech } from '../../../ui/MaskedSpeech';
import type { SlideTheme } from '../slide';
import type { LiveItem } from '../projector';
import type { Proposal } from '../engine';
import type { Spoken } from '../transcript/types';
import { ArrowElbowDownLeft, ArrowUpRight, ArrowsOut, BookOpen, Calendar, ChevronRight, Clock, Microphone, MicrophoneSlash, MusicNote, Pause, Play } from './icons';
import { MicPick, Picture, type Mic } from './parts';

/* The wave's resting shape, from the canvas; it breathes with the level. */
const BARS = [6, 9, 7, 5, 10, 13, 18, 14, 11, 7, 11, 16, 21, 13, 6, 9, 5, 4, 9, 14, 17, 12, 10];

export interface Found { reference: string; version: string; text: string; heard?: string }

export interface DockProps {
  theme: SlideTheme;
  ready: LiveItem | null;
  canSend: boolean;
  send: () => void;
  togglePeek: () => void;
  peeking: boolean;
  openSchedule: () => void;
  now: string | null;
  next: string | null;
  asr: string;
  level: number;
  spoken: Spoken;
  listen: (on: boolean) => void;
  mic: Mic;
  proposals: Proposal[];
  found: Found[] | null;
  prepare: (found: Found) => void;
  findReference: () => void;
  findSong: () => void;
  history: () => void;
}

/*
 * The dock as the owner settled it (decisions log, "Dock"): Ready holds the
 * small picture of what goes next and the Go live button and nothing else;
 * the Schedule card says what is on and what follows; Matches and Listening
 * are one card — the words heard, the two finders, and the engine's catches
 * at the right, each one a press away from Ready.
 */
export function Dock(p: DockProps) {
  const listening = p.asr === 'listening' || p.asr === 'connecting';
  const quiet = !listening || p.level <= 0;
  const gain = listening ? Math.min(1.6, 0.35 + p.level / 40) : 0.25;
  const last = p.spoken.lines[p.spoken.lines.length - 1]?.text ?? '';
  const results: Found[] = p.found ?? p.proposals.slice(0, 6).map((c) => ({ reference: c.reference, version: c.version, text: c.text, heard: c.heard }));
  return (
    <section className="dock">
      <section className="ready">
        <header><h3><i className={'led' + (p.ready ? ' green' : '')} />Ready</h3></header>
        <div className="ready-body">
          <button id="peek" title="Enlarge Ready · Hold Space" aria-pressed={p.peeking} onClick={p.togglePeek} disabled={!p.ready} data-empty={!p.ready || undefined}>
            <span id="readySlide" className="screen" style={{ '--size': 68, '--veil': 0.54 } as CSSProperties}><Picture theme={p.theme} item={p.ready} /></span>
            <i><ArrowsOut /></i>
          </button>
          <div className="ready-controls">
            <button className="plain pick-ready" title={p.ready ? p.ready.label : 'Pick a verse, or press →'} onClick={p.togglePeek} disabled={!p.ready}>{p.ready?.label ?? 'Nothing ready'}</button>
            <button className="send" title="Send Ready to the wall · Shift Enter" onClick={p.send} disabled={!p.canSend}><Play />Go live<kbd>Shift <ArrowElbowDownLeft /></kbd></button>
          </div>
        </div>
      </section>
      <section className="service">
        <header><h3><span className="glyph"><Calendar /></span>Schedule</h3><button className="plain" aria-label="Open the service schedule" title="Open schedule" data-open="Schedule" onClick={p.openSchedule}><ArrowUpRight /></button></header>
        <div className="cuebar"><div><label>Now</label><strong>{p.now ?? '—'}</strong></div><div><label>Next</label><strong>{p.next ?? '—'}</strong></div></div>
      </section>
      <section className="sound">
        <header>
          <h3>{listening ? <Microphone /> : <MicrophoneSlash />}<span id="listening">{p.asr === 'connecting' ? 'Starting' : listening ? 'Listening' : p.asr === 'error' ? 'Microphone trouble' : 'Not listening'}</span></h3>
          <div className={'sk-wave' + (quiet ? ' muted' : '')} aria-hidden="true">{BARS.map((h, i) => <i key={i} style={{ height: Math.max(2, Math.round(h * gain)) }} />)}</div>
          <span className="stretch" />
          <MicPick id="input" mic={p.mic} short />
          <i className="sep" />
          <button className="plain" id="pause" aria-label={listening ? 'Pause listening' : 'Start listening'} title={listening ? 'Pause listening' : 'Start listening'} onClick={() => p.listen(!listening)}>{listening ? <Pause /> : <Play />}</button>
        </header>
        <div className="listen-body">
          <div className="listen-left">
            <button className="sk-transcript" title={p.proposals[0] ? `Prepare ${p.proposals[0].reference}` : 'The last words heard'} onClick={() => { const c = p.proposals[0]; if (c) p.prepare({ reference: c.reference, version: c.version, text: c.text }); }}>
              {last || p.spoken.partial ? <>“<MaskedSpeech text={last} />{p.spoken.partial && <em> <MaskedSpeech text={p.spoken.partial} partial /></em>}”</> : <span style={{ color: 'var(--quiet)' }}>{listening ? 'Listening for the preacher…' : 'Press play to listen to the room.'}</span>}
            </button>
            <div className="listen-tools">
              <button onClick={p.findReference} title="Find the scripture in the last words heard"><BookOpen />Find reference</button>
              <button onClick={p.findSong} title="Find the song being sung"><MusicNote />Find song</button>
              <button onClick={p.history} aria-label="Everything heard" title="Everything heard"><Clock /></button>
            </div>
          </div>
          <div className="sk-results">
            {results.map((r, i) => (
              <button key={r.reference + i} title={`Prepare ${r.reference}`} onClick={() => p.prepare(r)}>
                <span><b>{r.reference}</b><small>{r.heard ? <>“<MaskedSpeech text={r.heard} />”</> : r.text.slice(0, 60)}</small></span><ChevronRight />
              </button>
            ))}
          </div>
        </div>
      </section>
    </section>
  );
}
