import { Arrows, Copy, Dismiss, Lookup, Mic, Readout, Recovery, Take } from './parts';
import './paper.css';

export function Paper() {
  return <div className="pp-machine">
    <div className="pp-base">
      <div className="pp-cover" aria-hidden />
      <div className="pp-slot" aria-hidden />
      <header><strong>Trilorah</strong><Dismiss /></header>
      <Mic />
      <div className="pp-keys">
        <Recovery /><Arrows /><Take />
      </div>
      <Lookup />
    </div>
    <article className="pp-slip">
      <Readout live /><Readout /><Copy />
    </article>
  </div>;
}
