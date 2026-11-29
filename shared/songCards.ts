import type { SongSection } from './types';
import { capitalizeScriptureNames } from './scriptureNames';

/**
 * The order the cards come up in: the arrangement when the song has a usable
 * one (every index pointing at a section), else the sections as written.
 */
export function playedOrder(song: {sections: SongSection[]; arrangement?: number[]}): number[] {
  const order = song.arrangement;
  if (order?.length && order.every(i => Number.isSafeInteger(i) && i >= 0 && i < song.sections.length)) return order;
  return song.sections.map((_, i) => i);
}

/**
 * Desktop and phone use the same four-line pages and live identifiers.
 *
 * With an arrangement a section can come up more than once; each visit is its
 * own card, and the id carries the visit so two choruses never share one.
 * `sectionIndex` still points at the section itself, so editing a repeated
 * chorus edits the one chorus.
 */
export function songCards(song: {id: string; sections: SongSection[]; arrangement?: number[]}) {
  const arranged = !!song.arrangement?.length;
  return playedOrder(song).flatMap((sectionIndex, visit) => {
    const section = song.sections[sectionIndex];
    const lines = capitalizeScriptureNames(section.lines.join('\n')).split('\n');
    const count = Math.max(1, Math.ceil(section.lines.length / 4));
    return Array.from({length: count}, (_, page) => ({
      id: `${song.id}/${song.id}:${sectionIndex}/page-${page}${arranged ? `/visit-${visit}` : ''}`,
      sectionIndex, offset: page * 4,
      label: count > 1 ? `${section.label} · ${page + 1}` : section.label,
      lines: section.lines.length ? lines.slice(page * 4, page * 4 + 4) : [],
    }));
  });
}

export function editSongCard(sections: SongSection[], sectionIndex: number, offset: number, count: number, lines: string[]) {
  const section=sections[sectionIndex];
  if (!Number.isSafeInteger(sectionIndex) || sectionIndex<0 || !section || !Number.isSafeInteger(offset) || offset<0 || offset%4!==0 || (section.lines.length>0 && offset>=section.lines.length) || count!==section.lines.slice(offset,offset+4).length) {
    throw new Error('This lyric card changed. Reopen the song and try again.');
  }
  return sections.map((section,i)=>i===sectionIndex ? {...section,lines:[...section.lines.slice(0,offset),...lines,...section.lines.slice(offset+count)]} : section);
}

/**
 * Preserve the visible four-line cards as separate slides when arranging them.
 * A song with an arrangement is flattened to its played order first: the
 * result is the explicit order, and the store drops the old arrangement.
 */
export function arrangeSongCards(sections: SongSection[], from: number, to: number | null, arrangement?: number[]): SongSection[] {
  const cards = songCards({ id: 'arrange', sections, arrangement }).map(card => ({ label: card.label, lines: [...card.lines] }));
  if (!Number.isInteger(from) || from < 0 || from >= cards.length) throw new Error('That slide is no longer available.');
  if (to === null) {
    if (cards.length <= 1) throw new Error('Keep at least one lyric slide.');
    return cards.filter((_, index) => index !== from);
  }
  if (!Number.isInteger(to) || to < 0 || to >= cards.length) throw new Error('That slide position is no longer available.');
  const [card] = cards.splice(from, 1);
  cards.splice(to, 0, card);
  return cards;
}
