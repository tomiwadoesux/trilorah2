import type { ReactNode } from 'react';
import { cn } from 'cn';
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';
import { SlideCanvas, type SlideTheme } from '../slide';
import type { LiveItem, ScreenState } from '../projector';
import { stageSlide } from '../../../lib/stageSlide';
import { Microphone } from './icons';
import { PRACTICE_SERMON_DEVICE } from '../../../../shared/practiceSermon';
import type { useMic } from './useMic';
import { FOREIGN } from './ui';

/* Pieces the live side and the dock share: the real slide renderer seated in
   a drawn box, and the pickers, which are shadcn's Select. */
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

/* Radix refuses an empty string as an item's value; "System default" and the
   like are '' to the app, so they travel under this name. */
const EMPTY = '__none__';

/** A picker: shadcn's Select, its trigger showing whatever the caller draws. */
export function Pick({ id, title, value, options, onChange, children, className }: { id: string; title: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void; children: ReactNode; className?: string }) {
  return (
    <Select value={value || EMPTY} onValueChange={(v) => onChange(v === EMPTY ? '' : v)}>
      <SelectTrigger id={id} size="sm" aria-label={title} className={cn(FOREIGN, 'gap-1.5 bg-background/70 backdrop-blur-sm [&_.glyph]:flex [&_.glyph>svg]:size-4', className)}>
        <span className="flex min-w-0 items-center gap-1.5">{children}</span>
      </SelectTrigger>
      <SelectContent className="dark">
        {options.map((o) => <SelectItem key={o.value || EMPTY} value={o.value || EMPTY}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

export function MicPick({ id, mic, short }: { id: string; mic: Mic; short?: boolean }) {
  const practice = mic.label === PRACTICE_SERMON_DEVICE;
  const name = practice ? 'Practice sermon' : mic.current?.label || mic.label || 'System default';
  return (
    <Pick id={id} title="Audio input" value={mic.label} onChange={mic.choose} options={[{ value: '', label: 'System default' }, ...mic.inputs.filter((d) => d.label).map((d) => ({ value: d.label, label: d.label })), { value: PRACTICE_SERMON_DEVICE, label: 'Practice sermon (no microphone)' }]}>
      {!short && <span className="glyph"><Microphone /></span>}<span className="font-semibold">Main mic</span>{!short && <span className="truncate text-muted-foreground">{name}</span>}
    </Pick>
  );
}
