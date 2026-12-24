import passages from './passages.json';

// A small, offline selection from bible.db. No IPC, service data or output connection.
export const versions = ['KJV', 'BSB', 'WEB', 'ASV'] as const;
export type Version = typeof versions[number];
export const tabs = ['Verses', 'Songs', 'Slides', 'Run of show'] as const;
export type Library = typeof tabs[number];
export const looks = ['Midnight', 'Dusk', 'Black'] as const;
export type Look = typeof looks[number];
export type Slide = {
  label: string;
  text: string;
  version?: Version;
};
export type Frame = Slide & { look: Look; size: number };

const songs: Slide[] = [
  { label: 'Morning light · 1', text: 'Here in the quiet of the morning, we lift our hearts to you.' },
  { label: 'Morning light · 2', text: 'Your mercy greets us with the dawn. Your love will lead us on.' },
  { label: 'In your hands', text: 'I lay the week behind me down, and place it in your hands.' },
];
const slides: Slide[] = [
  { label: 'Welcome', text: 'Sunday service' },
  { label: 'The message', text: 'All things work together' },
  { label: 'This week', text: 'Bible study on Wednesday at 7 pm' },
  { label: 'Closing prayer', text: 'Let us pray together' },
];

export function verse(label: keyof typeof passages, version: Version): Slide {
  return { label, version, text: passages[label][version] };
}

const references = Object.keys(passages) as (keyof typeof passages)[];
export function sourceFor(row: Slide): Library {
  if (row.version) return 'Verses';
  return songs.some(song => song.label === row.label) ? 'Songs' : 'Slides';
}

export function libraryRows(library: Library, version: Version, chapter: string, search: string) {
  const normalize = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const query = normalize(search);
  if (query) {
    // Searching spans all sources. Run of show is a subset, so don't duplicate it.
    return [...references.map(ref => verse(ref, version)), ...songs, ...slides]
      .filter(row => normalize(row.label).includes(query) || normalize(row.text).includes(query))
      .sort((a, b) => Number(normalize(b.label).startsWith(query)) - Number(normalize(a.label).startsWith(query)));
  }
  return library === 'Verses'
    ? references.filter(ref => ref.startsWith(chapter + ':')).map(ref => verse(ref, version))
    : library === 'Songs' ? songs
    : library === 'Slides' ? slides
    : [slides[0], songs[0], verse('John 3:16', version), slides[1], verse('Romans 8:28', version), slides[3]];
}

export const describe = (row: Slide) => row.version ? row.label + ' · ' + row.version : row.label;

// A send freezes the exact words, version and appearance. Switching the monitor
// (including the idle return) is intentionally independent of these snapshots.
export const rehearsalVersion: Version = 'KJV';
export const initialFrame: Frame = { ...verse('John 3:16', rehearsalVersion), size: 100, look: 'Midnight' };

export function changeVersion(draft: Frame, version: Version): Frame {
  return draft.version && Object.hasOwn(passages, draft.label)
    ? { ...draft, ...verse(draft.label as keyof typeof passages, version) }
    : draft;
}

export function sameFrame(a: Frame, b: Frame) {
  return a.label === b.label && a.version === b.version && a.text === b.text && a.look === b.look && a.size === b.size;
}
