import type { ReactNode } from 'react';
import { Download } from '@/components/icons';

export function SaveSVG({ onSave, disabled, both }: { onSave: () => void; disabled?: boolean; both: boolean }) {
  return <button className="gs-save" disabled={disabled} onClick={onSave}><Download size={16} /> {both ? 'Save pair (.zip)' : 'Save SVG'}</button>;
}

export function Randomize({ children, onRoll }: { children: ReactNode; onRoll: () => void }) {
  return (
    <div className="gs-roll">
      {children}
      <button onClick={onRoll}>
        <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 5h1c6 0 7 10 13 10h2m-3-3 3 3-3 3M2 15h1c2.4 0 3.8-1.5 5-3m4-4c1.2-1.6 2.5-3 4-3h2m-3-3 3 3-3 3" />
        </svg>
        Randomize
      </button>
    </div>
  );
}

export function Section({ number, name, children }: { number: string; name: string; children: ReactNode }) {
  return (
    <section>
      <h2><small aria-hidden="true">{number}</small>{name}</h2>
      {children}
    </section>
  );
}

export function Toggle<T extends string>({ name, value, options, onSelect }: {
  name: string; value: T; options: ReadonlyArray<readonly [T, string]>; onSelect: (key: T) => void;
}) {
  return (
    <div className="gs-toggle" role="group" aria-label={name}>
      {options.map(([key, label]) =>
        <button key={key} aria-pressed={key === value} onClick={() => onSelect(key)}>{label}</button>
      )}
    </div>
  );
}
