import type { CSSProperties } from 'react';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { Separator } from '@/components/ui/separator';
import { Spinner } from '@/components/ui/spinner';
import { MaskedSpeech } from '../../../ui/MaskedSpeech';
import type { SlideTheme } from '../slide';
import type { LiveItem } from '../projector';
import type { Proposal } from '../engine';
import type { Spoken } from '../transcript/types';
import { ArrowElbowDownLeft, ArrowUpRight, ArrowsOut, BookOpen, Calendar, ChevronRight, Clock, Microphone, MicrophoneSlash, MusicNote, Pause, Play } from './icons';
import { MicPick, Picture, type Mic } from './parts';
import { FOREIGN, Tip } from './ui';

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
 * at the right, each one a press away from Ready. The cards are the canvas's;
 * the buttons in them are shadcn's.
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
          <Tip label={<>Enlarge Ready · hold <Kbd>Space</Kbd></>}>
            <button id="peek" aria-label="Enlarge Ready" aria-pressed={p.peeking} onClick={p.togglePeek} disabled={!p.ready} data-empty={!p.ready || undefined}>
              <span id="readySlide" className="screen" style={{ '--size': 68, '--veil': 0.54 } as CSSProperties}><Picture theme={p.theme} item={p.ready} /></span>
              <i><ArrowsOut /></i>
            </button>
          </Tip>
          <div className="ready-controls @container/ready">
            <Button className={`${FOREIGN} h-auto w-full justify-start px-0 text-base font-semibold text-foreground disabled:opacity-60`} variant="link" onClick={p.togglePeek} disabled={!p.ready} aria-label={p.ready ? p.ready.label : 'Nothing ready'}>
              <span className="truncate">{p.ready?.label ?? 'Nothing ready'}</span>
            </Button>
            <Button className={`${FOREIGN} w-full justify-between`} size="lg" onClick={p.send} disabled={!p.canSend} aria-label="Send Ready to the wall · Shift Enter">
              <span className="flex items-center gap-1.5"><Play />Go live</span>
              {/* The key hint only where the card is wide enough to hold it beside the words. */}
              <span className="hidden items-center gap-1 @min-[200px]/ready:flex"><Kbd>Shift</Kbd><Kbd><ArrowElbowDownLeft /></Kbd></span>
            </Button>
          </div>
        </div>
      </section>
      <section className="service">
        <header>
          <h3><span className="glyph"><Calendar /></span>Schedule</h3>
          <Tip label="Open schedule">
            <Button className={FOREIGN} variant="ghost" size="icon-xs" aria-label="Open the service schedule" data-open="Schedule" onClick={p.openSchedule}><ArrowUpRight /></Button>
          </Tip>
        </header>
        <div className="cuebar"><div><label>Now</label><strong>{p.now ?? '—'}</strong></div><div><label>Next</label><strong>{p.next ?? '—'}</strong></div></div>
      </section>
      <section className="sound">
        <header>
          <h3>{p.asr === 'connecting' ? <Spinner className={`${FOREIGN} size-4`} /> : listening ? <Microphone /> : <MicrophoneSlash />}<span id="listening">{p.asr === 'connecting' ? 'Starting' : listening ? 'Listening' : p.asr === 'error' ? 'Microphone trouble' : 'Not listening'}</span></h3>
          <div className={'sk-wave' + (quiet ? ' muted' : '')} aria-hidden="true">{BARS.map((h, i) => <i key={i} style={{ height: Math.max(2, Math.round(h * gain)) }} />)}</div>
          <span className="stretch" />
          <MicPick id="input" mic={p.mic} short />
          <Separator orientation="vertical" className={`${FOREIGN} self-center data-[orientation=vertical]:h-4`} />
          <Tip label={listening ? 'Pause listening' : 'Start listening'}>
            <Button className={FOREIGN} variant="ghost" size="icon-sm" id="pause" aria-label={listening ? 'Pause listening' : 'Start listening'} onClick={() => p.listen(!listening)}>{listening ? <Pause /> : <Play />}</Button>
          </Tip>
        </header>
        <div className="listen-body">
          <div className="listen-left">
            <button className="sk-transcript" title={p.proposals[0] ? `Prepare ${p.proposals[0].reference}` : 'The last words heard'} onClick={() => { const c = p.proposals[0]; if (c) p.prepare({ reference: c.reference, version: c.version, text: c.text }); }}>
              {last || p.spoken.partial ? <>“<MaskedSpeech text={last} />{p.spoken.partial && <em> <MaskedSpeech text={p.spoken.partial} partial /></em>}”</> : <span style={{ color: 'var(--quiet)' }}>{listening ? 'Listening for the preacher…' : 'Press play to listen to the room.'}</span>}
            </button>
            <div className="listen-tools gap-1.5">
              <Button className={FOREIGN} variant="outline" size="sm" onClick={p.findReference} aria-label="Find the scripture in the last words heard"><BookOpen />Find reference</Button>
              <Button className={FOREIGN} variant="outline" size="sm" onClick={p.findSong} aria-label="Find the song being sung"><MusicNote />Find song</Button>
              <Tip label="Everything heard">
                <Button className={`${FOREIGN} ml-auto`} variant="ghost" size="icon-sm" onClick={p.history} aria-label="Everything heard"><Clock /></Button>
              </Tip>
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
