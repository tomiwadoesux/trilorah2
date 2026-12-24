import type { CSSProperties } from 'react';
import { Arrows, Dismiss, Lookup, Mic, Readout, Recovery, Take, useDeck, VersionDial } from './parts';
import { versions } from '../rehearsal';
import './hifi.css';

function Meter() {
  const { listening } = useDeck();
  return <svg viewBox="0 0 200 113" aria-hidden="true" className="hf-gauge">
    <defs>
      <radialGradient id="hf-lamp" cx=".53" cy=".85" r=".84">
        <stop stopColor="#fffde4" /><stop offset=".8" stopColor="var(--skin-air)" /><stop offset="1" stopColor="#b49f40" />
      </radialGradient>
    </defs>
    <path d="M0 0H200V113H0Z" fill="url(#hf-lamp)" />
    <g transform="translate(100,119)" fill="var(--skin-ink)">
      <path d="M-84 -54 A100 100 0 0 1 42 -90" fill="none" stroke="#14261e" strokeWidth="1.6"/>
      <path d="M42 -90 A100 100 0 0 1 84 -54" fill="none" stroke="#177758" strokeWidth="5"/>
      {Array.from({ length: 41 }, (_, i) => <g key={i} transform={'rotate(' + (i * 2.8 - 56) + ')'}>
        <path d={i % 5 ? 'M0 -100v5' : 'M0 -100v10'} stroke={i>29 ? '#0d5c44' : '#14261e'} strokeWidth={i%5 ? .9 : 1.5}/>
      </g>)}
      {['−20','−10','−7','−5','−3','−1','0','+2','+3'].map((v, i) =>
        <text key={v} transform={'rotate(' + (i*14-56) + ')'} y="-76" fill={i>5?'#0e5840':'#14261e'}
          textAnchor="middle" fontSize="10" fontWeight="bold">{v}</text>)}
      <text x="0" y="-28" textAnchor="middle" fontSize="14" fontWeight="bold" letterSpacing="2">VU</text>
      <g className="hf-needle" style={{transform: listening ? 'rotate(9deg)' : 'rotate(-58deg)'}}>
        <path d="M-1 0L-.6 -106L.6 -106L1 0Z" fill="#051b15" />
      </g>
      <circle r="14" fill="#091412" />
    </g>
  </svg>;
}

export function HiFi() {
  const { version } = useDeck();
  return <div className="hf-case">
    <div className="hf-front">
      <header><strong>Trilorah</strong><span>CONSOLE</span><i /><Dismiss /></header>
      <div className="hf-bank">
        <Mic><Meter /></Mic>
        <div className="hf-fluor">
          <Readout live /><Readout />
          <div className="hf-tuning" aria-hidden />
          <Lookup separateDial />
        </div>
      </div>
      <div className="hf-deck">
        <VersionDial><i aria-hidden style={{ '--angle': (versions.indexOf(version) * 60 - 65) + 'deg' } as CSSProperties} /></VersionDial>
        <div className="hf-buttons"><Recovery /></div>
        <div className="hf-buttons"><Arrows /></div>
        <Take />
      </div>
    </div>
  </div>;
}
