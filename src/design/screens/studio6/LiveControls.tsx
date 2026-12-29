import type { LiveItem, ScreenState } from '../projector';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ButtonGroup } from '@/components/ui/button-group';
import { Kbd } from '@/components/ui/kbd';
import { Toggle } from '@/components/ui/toggle';
import { ArrowCounterClockwise, ChevronLeft, ChevronRight, EyeOff, SquaresFour } from './icons';
import { FOREIGN, Tip } from './ui';

export type Armed = 'next' | 'previous' | 'space' | null;

/* A key the operator has tapped once, waiting for the second tap, lights up. */
const ARMED = 'data-[armed=true]:ring-2 data-[armed=true]:ring-ring';

/*
 * The live controls, floating over the Live picture (decisions log, "The live
 * controls leave the bar"): the three cuts at the top right, like the phone
 * and the question mark once did, and the step through what is live at the
 * bottom right, where the output pickers already sit. shadcn's Toggle, Button
 * and ButtonGroup, each out of the canvas sheet's reach (ui.tsx).
 */

export interface LiveCutsProps {
  screen: ScreenState;
  toggleText: () => void;
  blackout: () => void;
  qr: () => void;
  armed: Armed;
}

/** Clear text · Blackout · QR code: icons alone, their names in the tooltips. */
export function LiveCuts(p: LiveCutsProps) {
  const cleared = p.screen === 'clear';
  const clear = cleared ? 'Restore text' : 'Clear text';
  return (
    <div className="sk-deck out-cuts" role="group" aria-label="Live cuts">
      <Tip label={<>{clear} · <Kbd>Space</Kbd> twice</>}>
        <Toggle className={`${FOREIGN} size-8 px-0 ${ARMED}`} variant="outline" size="sm" pressed={cleared} onPressedChange={() => p.toggleText()} aria-label={clear} data-armed={p.armed === 'space'}><EyeOff /></Toggle>
      </Tip>
      <Tip label="Blackout">
        <Toggle className={`${FOREIGN} size-8 px-0`} variant="outline" size="sm" pressed={p.screen === 'black'} onPressedChange={() => p.blackout()} aria-label="Blackout"><i className="block size-3 rounded-[2px] border border-current bg-black" /></Toggle>
      </Tip>
      <Tip label="QR code">
        <Button className={FOREIGN} variant="outline" size="icon-sm" onClick={p.qr} aria-label="QR code"><SquaresFour /></Button>
      </Tip>
    </div>
  );
}

export interface LiveStepsProps {
  live: LiveItem | null;
  stepLive: (n: -1 | 1) => void;
  showInVerses: () => void;
  undo: () => void;
  canUndo: boolean;
  armed: Armed;
}

/** Previous · what is live · Next, as one group, and Undo beside it. */
export function LiveSteps(p: LiveStepsProps) {
  const label = p.live?.reference ?? p.live?.label ?? 'Nothing live';
  const scripture = !!p.live && p.live.source === 'scripture';
  return (
    <div className="sk-deck out-steps" role="group" aria-label="Live controls">
      <ButtonGroup className={`${FOREIGN} min-w-0`}>
        <Tip label={<>Previous live verse · <Kbd>−−</Kbd></>}>
          <Button variant="outline" size="icon-sm" className={ARMED} aria-label="Previous live verse" data-armed={p.armed === 'previous'} onClick={() => p.stepLive(-1)} disabled={!scripture}><ChevronLeft /></Button>
        </Tip>
        <Tip label="Show in Verses">
          <Button variant="outline" size="sm" className="min-w-0 max-w-64 justify-start font-semibold" onClick={p.showInVerses} disabled={!p.live}>
            <span className="truncate">{label}</span>
            {p.live?.version && <Badge variant="secondary" className="ml-0.5">{p.live.version}</Badge>}
          </Button>
        </Tip>
        <Tip label={<>Next live verse · <Kbd>++</Kbd></>}>
          <Button variant="outline" size="icon-sm" className={ARMED} aria-label="Next live verse" data-armed={p.armed === 'next'} onClick={() => p.stepLive(1)} disabled={!scripture}><ChevronRight /></Button>
        </Tip>
      </ButtonGroup>
      <Tip label={<>Undo last live change · <Kbd>Ctrl Z</Kbd></>}>
        <Button className={FOREIGN} variant="outline" size="icon-sm" onClick={p.undo} disabled={!p.canUndo} aria-label="Undo last live change"><ArrowCounterClockwise /></Button>
      </Tip>
    </div>
  );
}
