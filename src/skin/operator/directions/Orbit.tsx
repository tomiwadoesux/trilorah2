import { Arrows, Copy, Dismiss, Lookup, Mic, Readout, Recovery, Take, useDeck } from './parts';
import '../../../ui/console/orbit.css';

export function Orbit() {
  const { listening } = useDeck();
  return <div className="or-case" data-listening={listening}>
    <b className="or-type">Trilorah</b>
    <Dismiss />
    <div className="or-lens">
      <Readout live /><Readout /><Copy />
      <Lookup />
    </div>
    <Mic />
    <i className="or-light" aria-hidden />
    <div className="or-pad"><Recovery /><Arrows /><Take /></div>
  </div>;
}
