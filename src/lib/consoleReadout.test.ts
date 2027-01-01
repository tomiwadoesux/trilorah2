import { describe, expect, it } from 'vitest';
import type { ControlSnapshot, ControlVerse } from '../../shared/control/schema';
import type { LiveItem } from '../design/screens/projector';
import { consoleDesk, consoleHistory } from '../ui/console/desk';
import { consoleReadout } from '../ui/console/readout';

const verse: ControlVerse = { book: 'Ruth', chapter: 1, verse: 4, version: 'WEB', text: 'Delivered words' };
const snapshot: ControlSnapshot = {
  target: 'trilorah', epoch: 1, seq: 2, listening: true, asrStatus: null, screen: 'live',
  live: verse, preview: { ...verse, verse: 5, version: 'KJV', text: 'Earlier catch' },
};
const live: LiveItem = {
  source: 'scripture', id: 'Ruth 1:4', label: 'Ruth 1:4', version: 'WEB', text: verse.text,
};

describe('the floating monitor', () => {
  it('mirrors a manual change of translation on the desk even when the catch and reference ID did not change', () => {
    const desk = consoleDesk(live, { ...live, version: 'BSB', text: 'Selected words' }, 0, 'new');
    const view = consoleReadout({ ...snapshot, desk }, '');
    expect(view.wall).toEqual({ label: 'Live', name: 'Ruth 1:4', version: 'WEB' });
    expect(view.cue).toEqual({ label: 'Ready', name: 'Ruth 1:4', version: 'BSB' });
    expect(view.detail).toBe('Selected words');
    expect(JSON.stringify(view)).not.toContain('KJV');
  });

  it('keeps an empty preview empty and returns the space to Live after a send', () => {
    for (const preview of [null, live, { ...live, id: 'alternate-id', reference: live.label }]) {
      const desk = consoleDesk(live, preview, 0, 'current');
      const view = consoleReadout({ ...snapshot, desk }, '');
      expect(view.cue).toBeNull();
      expect(view.detail).toBe(verse.text);
    }
    const empty = consoleReadout({ ...snapshot, desk: consoleDesk(null, null, 0, 'empty') }, 'Previous song');
    expect(empty.wall).toEqual({ label: 'Screen', name: 'Clear', quiet: true });
    expect(empty.cue).toBeNull();
    expect(empty.detail).toBe('');
  });

  it('follows the displayed page of a range and retains its edition and credits', () => {
    const range: LiveItem = { ...live, reference: 'Ruth 1:4–5', slides: [4, 5].map((n, i) => ({
      lines: [{ version: 'WEB', text: 'Verse ' + n }], reference: null,
      index: i + 1, total: 2, verseStart: n, verseEnd: n, credit: 'Test credit',
    })) };
    const desk = consoleDesk(range, range, 1, 'page');
    const view = consoleReadout({ ...snapshot, desk }, '');
    expect(view.wall.name).toBe('Ruth 1:5');
    expect(view.cue).toBeNull();
    expect(view.detail).toBe('Verse 5 · Test credit');
  });

  it('does not put a translation beside a song or leave verse text on a blank screen', () => {
    const song: LiveItem = { source: 'song', id: 'one', label: 'Morning light', lines: ['Sing'] };
    const desk = consoleDesk(song, song, 0, 'song');
    const view = consoleReadout({ ...snapshot, desk }, '');
    expect(view.wall.version).toBeUndefined();
    expect(view.detail).toBe('Sing');
    const blank = consoleReadout({ ...snapshot, desk, screen: 'clear' }, '');
    expect(blank.wall.name).toBe('clear');
    expect(blank.detail).toBe('');
    expect(consoleReadout(null, 'stale').wall.name).toBe('Disconnected');
  });

  it('uses engine records when the desk is absent and never invents a version', () => {
    const view = consoleReadout({ ...snapshot, live: { ...verse, version: '' }, preview: null }, '');
    expect(view.wall.version).toBeUndefined();
    expect(view.detail).toBe('Delivered words');
    expect(consoleReadout({ ...snapshot, preview: { ...verse } }, '').cue).toBeNull();
    expect(consoleReadout({ ...snapshot, preview: { ...verse, endVerse: 6 } }, '').cue?.name).toBe('Ruth 1:4–6');
    expect(consoleReadout({ ...snapshot, preview: { ...verse, version: 'ASV' } }, '').cue?.version).toBe('ASV');
  });

  it('distinguishes an app search and a send from confirmed output', () => {
    const desk = consoleDesk(live, live, 0, 'other');
    const hit = { book: 'Song title', chapter: 0, verse: 0, text: '', version: 'OpenLP' };
    const view = consoleReadout({ ...snapshot, desk, target: 'openlp', live: null, preview: hit }, 'old title');
    expect(view.cue).toEqual({ label: 'Search', name: 'Song title', version: undefined });
    expect(view.wall.name).toBe('Nothing yet');
    expect(view.detail).toBe('');
    const sent = consoleReadout({ ...snapshot, desk, target: 'propresenter', preview: null }, '');
    expect(sent.wall).toEqual({ label: 'Sent', name: 'Ruth 1:4', version: 'WEB' });
  });
});

describe('Silver Remote recovery', () => {
  it('retains the page across cue changes, including a change of version on the same verse', async () => {
    const history = consoleHistory();
    const changed = { ...live, version: 'ASV' };
    expect(history.observe(live, 0)).toBe(false);
    expect(history.observe(live, 2)).toBe(false);
    expect(history.observe(changed, 0)).toBe(true);
    expect(history.observe(changed, 0)).toBe(true);
    const restored: unknown[] = [];
    await history.undo(async item => { restored.push(item); }, n => restored.push(n));
    expect(restored).toEqual([live, 2]);
    expect(history.observe(live, 2)).toBe(false);
    await expect(history.undo(async () => {}, () => {})).rejects.toThrow(/No previous/);
  });
  it('preserves distinct expanded readings, independent of the default translation', () => {
    const staged = { ...live, version: 'ASV', text: 'New wording' };
    const result = consoleReadout({ ...snapshot, desk: consoleDesk(live, staged, 0, 'reviewed') }, '');
    expect(result.liveItem).toMatchObject({ version: 'WEB', text: 'Delivered words' });
    expect(result.readyItem).toMatchObject({ version: 'ASV', text: 'New wording' });
    expect(consoleReadout({ ...snapshot, screen: 'black' }, '').liveItem).toBeNull();
  });
});
