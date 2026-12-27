import type { ReactNode } from 'react';
import { SlideCanvas, type SlideTheme } from '../slide';
import type { LiveItem, ScreenState } from '../projector';
import { stageSlide } from '../../../lib/stageSlide';
import { ChevronDown, Microphone } from './icons';
import { PRACTICE_SERMON_DEVICE } from '../../../../shared/practiceSermon';
import type { useMic } from './useMic';

/* Pieces the live side and the dock share: the real slide renderer seated in
   a drawn box, a drawn button with a native select over it, the mic picker. */
export type Mic = ReturnType<typeof useMic>;

/** The real slide renderer, seated inside one of the design's .screen boxes. */
export function Picture({ theme, item, slide = 0, screen = 'live', empty }: { theme: SlideTheme; item: LiveItem | null; slide?: number; screen?: ScreenState; empty?: ReactNode }) {
  return (
    <div className="s6-island">
      <div className="s6-foreign" style={{ position: 'absolute', inset: 0 }}>
        <SlideCanvas theme={theme} slide={stageSlide(item, slide)} screen={screen} seated empty={empty} />
      </div>
    </div>
  );
}

/** The design's drawn button with a native select laid over it. */
export function Pick({ id, title, value, options, onChange, children }: { id: string; title: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void; children: ReactNode }) {
  return (
    <span className="pick">
      <button id={id} className="plain" title={title} tabIndex={-1} type="button">{children}</button>
      <select aria-label={title} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </span>
  );
}

export function MicPick({ id, mic, short }: { id: string; mic: Mic; short?: boolean }) {
  const practice = mic.label === PRACTICE_SERMON_DEVICE;
  const name = practice ? 'Practice sermon' : mic.current?.label || mic.label || 'System default';
  return (
    <Pick id={id} title="Audio input" value={mic.label} onChange={mic.choose} options={[{ value: '', label: 'System default' }, ...mic.inputs.filter((d) => d.label).map((d) => ({ value: d.label, label: d.label })), { value: PRACTICE_SERMON_DEVICE, label: 'Practice sermon (no microphone)' }]}>
      {!short && <span className="glyph"><Microphone /></span>}Main mic {!short && <span>{name}</span>}<ChevronDown data-icon="chevron-down" />
    </Pick>
  );
}

