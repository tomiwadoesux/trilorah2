import { describe, libraryRows, verse } from '../rehearsal';
import { Arrows, Dismiss, Lookup, Mic, Readout, Recovery, Take, useDeck } from './parts';
import './relay.css';

export function Relay() {
  const { version, output, draft, cleared, ready, stage } = useDeck();
  const keys = [verse('John 3:16', version), verse('John 3:17', version),
    verse('Romans 8:28', version), libraryRows('Songs', version, '', '')[0], libraryRows('Slides', version, '', '')[0]];

  return <div className="rx-boot">
    <div className="rx-frame">
      <header>
        <strong>Trilorah</strong><i /><Mic><span className="rx-meter" aria-hidden /></Mic><Dismiss />
      </header>
      <div className="rx-bus">
        <Readout live /><Readout />
      </div>
      <div className="rx-control">
        <section>
          <div className="rx-presets">
            {keys.map((cue, index) => {
              const live = !cleared && describe(cue) === describe(output);
              const queued = ready && describe(cue) === describe(draft);
              return <button key={cue.label} type="button" aria-label={'Stage ' + describe(cue)}
                data-air={live} data-queued={queued} onClick={() => stage(cue)}>
                <span>{cue.label.replace(' · 1','')}</span>
                <b>{index + 1}</b>
              </button>;
            })}
          </div>
          <Lookup />
        </section>
        <aside>
          <Recovery />
          <Arrows />
          <Take />
        </aside>
      </div>
    </div>
  </div>;
}
