import { useId, useState } from 'react';
import { OperatorDesk } from './OperatorDesk';
import './study.css';

const profiles = [
  { id: 'cut', name: 'Cut', radius: 4, travel: 1, path: 'M8 34V16L13 11H95L100 16V34' },
  { id: 'sculpted', name: 'Sculpted', radius: 4, travel: 2, path: 'M8 34V13Q8 8 14 8Q54 5 94 8Q100 8 100 13V34' },
  { id: 'round', name: 'Round', radius: 16, travel: 3, path: 'M8 34C8 8 24 4 54 4S100 8 100 34' },
] as const;

export type Profile = typeof profiles[number]['id'];

const pins = [
  ['375839531403707909', 'Superlative', 'A narrow light in the key shows when the mic is listening.'],
  ['673006738051863000', 'Cassette transport', 'The two arrows share a curved case with a straight seam.'],
  ['451697037633872388', 'Sculpted keypad', 'A shallow dip in each arrow key catches light on its lower edge.'],
  ['445715694382054048', 'Winamp Skin Museum', 'The active tab flows into the edge of the display.'],
  ['250301691776504516', 'Dark Music UI', 'A key sinks on press. A selected tab stays lit.'],
  ['116952921543722243', 'Illuminated rocker', 'The mic switch tips as its light goes out.'],
];

function ProfileSection({ path }: { path: string }) {
  const id = useId();
  return <svg viewBox="0 0 108 44" aria-hidden="true">
    <defs>
      <linearGradient id={id} x2="0" y2="1">
        <stop stopColor="currentColor" stopOpacity=".56" />
        <stop offset=".5" stopColor="currentColor" stopOpacity=".08" />
        <stop offset="1" stopColor="currentColor" stopOpacity=".23" />
      </linearGradient>
    </defs>
    <path d="M0 33H108" stroke="currentColor" strokeDasharray="2 3" opacity=".55" />
    <path d={path} stroke="currentColor" strokeWidth="1.5" fill={'url(#' + id + ')'} />
    <path d="M0 23H4V38H104V23H108" stroke="currentColor" opacity=".6" fill="none" />
  </svg>;
}

/** Zoom and key geometry change around a single running rehearsal. */
export function HardwareStudy() {
  const [profile, setProfile] = useState<Profile>('sculpted');
  const [closeUp, setCloseUp] = useState(true);
  return <div className="hw-study" data-closeup={closeUp}>
    <div className="hw-sheet">
      <header className="hw-heading">
        <a href="skin.html">Trilorah</a>
        <h1>Hardware study</h1>
        <div className="hw-mode" role="group" aria-label="View size">
          <button type="button" aria-pressed={closeUp} onClick={() => setCloseUp(true)}>Close-up</button>
          <button type="button" aria-pressed={!closeUp} onClick={() => setCloseUp(false)}>Full desk</button>
        </div>
      </header>
      <div className="hw-stage">
        <OperatorDesk study={{ profile, closeUp }} />
      </div>
      <div className="hw-profiles" role="group" aria-label="Key profile">
        {profiles.map(item => <button key={item.id} type="button" aria-pressed={item.id === profile}
          onClick={() => setProfile(item.id)}>
          <ProfileSection path={item.path} />
          <span><strong>{item.name}</strong>
            <small>{item.radius} px corners · {item.travel} px travel</small>
          </span>
        </button>)}
      </div>
      <div className="hw-legend">
        <h2>Pinterest references</h2><span>Design notes for this rehearsal</span>
      </div>
      <div className="hw-sources">
        {pins.map(([id, label, note]) => <a key={id} href={'https://www.pinterest.com/pin/' + id + '/'}
          target="_blank" rel="noreferrer">
          <strong>{label} <span aria-hidden>↗</span></strong>
          <span>{note}</span>
        </a>)}
      </div>
    </div>
  </div>;
}
