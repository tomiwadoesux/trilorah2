import { Fragment } from 'react';
import { CircleQuestion, DeviceMobile, Gear, Image, Monitor, MusicNote, SlidersHorizontal, SquaresFour, Wifi } from './icons';
import { BroadcastIcon } from '../../../ui/icons';

/*
 * The toolbar, as the owner settled it (decisions log, "Toolbar"): the
 * destinations as icons with a rule between each, the current one alone
 * showing its word; Settings last in the row; the phone and the question
 * mark after a rule. No logo, no clock, no service drop-down, no light/dark.
 */
const DESTINATIONS = [
  ['Live', Wifi], ['Songs', MusicNote], ['Slides', Monitor], ['Media', Image], ['Themes', SlidersHorizontal],
] as const;

export type Destination = (typeof DESTINATIONS)[number][0] | 'Dashboard' | 'Settings' | 'Mobile';

export function Toolbar({ current, open, shortcuts, console: openConsole }: { current: Destination; open: (to: Destination) => void; shortcuts: () => void; console?: () => void }) {
  return (
    <header className="toolbar">
      <nav aria-label="Main toolbar">
        {DESTINATIONS.map(([name, Icon], i) => (
          <Fragment key={name}>
            {i > 0 && <i className="sep" />}
            <button className={'dest' + (current === name ? ' current' : '')} data-open={name} title={name} aria-pressed={current === name} onClick={() => open(name)}>
              <span className="glyph"><Icon /></span>{name}
            </button>
          </Fragment>
        ))}
        <i className="sep" />
        <button className={'dest' + (current === 'Dashboard' ? ' current' : '')} data-stub="" title="Dashboard" onClick={() => open('Dashboard')}>
          <span className="glyph"><SquaresFour /></span>Dashboard
        </button>
        <i className="sep" />
        <button className={'dest' + (current === 'Settings' ? ' current' : '')} id="settings" data-open="Settings" title="Settings" aria-pressed={current === 'Settings'} onClick={() => open('Settings')}>
          <span className="glyph"><Gear /></span>Settings
        </button>
      </nav>
      <i className="sep" />
      <div className="utilities">
        {openConsole && (
          <button className="utility named" title="A small window that floats over any app" aria-label="Console" onClick={openConsole}><span className="glyph"><BroadcastIcon size={17} /></span><span>Console</span></button>
        )}
        <button className="utility" data-stub="" title="Mobile" aria-label="Mobile" onClick={() => open('Mobile')}><span className="glyph"><DeviceMobile /></span></button>
        <button className="utility" id="keys" title="Shortcuts" aria-label="Shortcuts" onClick={shortcuts}><span className="glyph"><CircleQuestion /></span></button>
      </div>
    </header>
  );
}
