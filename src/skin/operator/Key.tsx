import type { ComponentPropsWithRef } from 'react';
import { versionLabel } from '../../../shared/bibleVersions';
import { ChevronDownIcon } from '../../ui/icons';
import { versions, type Version } from './rehearsal';

// The socket stays anchored while only the cap, its legend and its light travel.
export function Key({ children, className = '', ...props }: ComponentPropsWithRef<'button'>) {
  return <button type="button" className={'op-key ' + className} {...props}>
    <span className="op-cap">{children}</span>
  </button>;
}

export function BibleSelector({ value, onChange }: { value: Version; onChange: (v: Version) => void }) {
  return <label className="op-version">
    Bible version
    <span className="op-key">
      <span className="op-cap">{value}<ChevronDownIcon size={14} /></span>
      <select aria-label="Bible version" value={value}
        onChange={event => onChange(event.target.value as Version)}>
        {versions.map(code => <option key={code} value={code}>{versionLabel(code)}</option>)}
      </select>
    </span>
  </label>;
}
