import { Fragment, type ComponentProps, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { Separator } from '@/components/ui/separator';
import { CircleQuestion, DeviceMobile, Gear, Image, Monitor, MusicNote, SlidersHorizontal, SquaresFour, Wifi } from './icons';
import { BroadcastIcon } from '../../../ui/icons';
import { FOREIGN, Tip } from './ui';

/*
 * The toolbar, as the owner settled it (decisions log, "Toolbar"): the
 * destinations as icons with a rule between each, the current one alone
 * showing its word; Settings last in the row; the phone and the question
 * mark after a rule. No logo, no clock, no service drop-down, no light/dark.
 * The tabs keep the canvas's drawing; the rules, the utilities and every
 * tooltip are shadcn's.
 */
const DESTINATIONS = [
  ['Live', Wifi], ['Songs', MusicNote], ['Slides', Monitor], ['Media', Image], ['Themes', SlidersHorizontal],
] as const;

export type Destination = (typeof DESTINATIONS)[number][0] | 'Dashboard' | 'Settings' | 'Mobile';

const Rule = () => <Separator orientation="vertical" className={`${FOREIGN} self-center data-[orientation=vertical]:h-5`} />;

/** A view tab: the canvas's own button, named by a tooltip unless it is the current one. */
function Tab({ name, current, children, ...props }: { name: string; current: boolean; children: ReactNode } & ComponentProps<'button'>) {
  const button = <button className={'dest' + (current ? ' current' : '')} title={current ? undefined : name} aria-pressed={current} {...props}><span className="glyph">{children}</span>{name}</button>;
  return current ? button : <Tip label={name}>{button}</Tip>;
}

export function Toolbar({ current, open, shortcuts, console: openConsole }: { current: Destination; open: (to: Destination) => void; shortcuts: () => void; console?: () => void }) {
  return (
    <header className="toolbar">
      <nav aria-label="Main toolbar">
        {DESTINATIONS.map(([name, Icon], i) => (
          <Fragment key={name}>
            {i > 0 && <Rule />}
            <Tab name={name} current={current === name} data-open={name} onClick={() => open(name)}><Icon /></Tab>
          </Fragment>
        ))}
        <Rule />
        <Tab name="Dashboard" current={current === 'Dashboard'} data-stub="" onClick={() => open('Dashboard')}><SquaresFour /></Tab>
        <Rule />
        <Tab name="Settings" current={current === 'Settings'} id="settings" data-open="Settings" onClick={() => open('Settings')}><Gear /></Tab>
      </nav>
      <Rule />
      <div className="utilities">
        {openConsole && (
          <Tip label="A small window that floats over any app">
            <Button className={FOREIGN} variant="ghost" size="sm" onClick={openConsole}><BroadcastIcon size={17} />Console</Button>
          </Tip>
        )}
        <Tip label="Mobile">
          <Button className={FOREIGN} variant="ghost" size="icon-sm" aria-label="Mobile" onClick={() => open('Mobile')}><DeviceMobile /></Button>
        </Tip>
        <Tip label={<>Shortcuts · <Kbd>?</Kbd></>}>
          <Button className={FOREIGN} variant="ghost" size="icon-sm" id="keys" aria-label="Shortcuts" onClick={shortcuts}><CircleQuestion /></Button>
        </Tip>
      </div>
    </header>
  );
}
