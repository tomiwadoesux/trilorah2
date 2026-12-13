import { describe, expect, it } from 'vitest';
import { createRunAdditions } from './runAdditions';
import type { RunSegment } from '../../shared/operatorRun';
import { runItemTarget, type RunCarry } from '../../shared/runCards';
import { intersects } from '../../shared/collectionSelection';

let serial = 0;
const key = () => 'run-' + ++serial;
const photos: RunCarry[] = ['Welcome', 'Giving', 'Closing'].map(label => ({
  source: 'media', mediaKind: 'photo', label, path: label + '.jpg',
}));

describe('media additions to the run', () => {
  it('keeps each video’s trim, volume and repeat settings in a multi-card addition', () => {
    const clips: RunCarry[] = [
      { source: 'media', mediaKind: 'video', label: 'Welcome', path: 'intro.mp4', playback: { loop: true, volume: 0.5 } },
      { source: 'media', mediaKind: 'video', label: 'Closing', path: 'end.mp4', playback: { start: 12, end: 54, muted: true } },
    ];
    const result = createRunAdditions().drop([], null, clips, key);
    expect(result.flatMap(section => section.items.map(item => item.playback))).toEqual(clips.map(item => item.playback));
  });

  it('queues in shelf order and undoes the entire drop including a newly created section', () => {
    const history = createRunAdditions();
    const empty: RunSegment[] = [];
    const images = history.drop(empty, null, photos, key);
    expect(images.map(s => s.type)).toEqual(['image']);
    expect(images[0].items.map(i => i.label)).toEqual(['Welcome', 'Giving', 'Closing']);
    expect(history.count(images)).toBe(3);
    const both = history.drop(images, null, [{ ...photos[0], mediaKind: 'video' }], key);
    expect(both.map(s => s.type)).toEqual(['image', 'video']);
    expect(history.undo(both)).toBe(images);
    expect(history.undo(images)).toBe(empty);
    expect(history.count(empty)).toBe(0);
  });

  it('preserves other content when inserting before an item and undoing', () => {
    const history = createRunAdditions();
    const original: RunSegment[] = [{ key: 's', label: 'Music', type: 'music', items: [{ key: 'a', label: 'Note', source: 'note' }] }];
    const after = history.drop(original, runItemTarget('s', 'a'), photos, key);
    expect(after[0].items.map(i => i.label)).toEqual(['Welcome', 'Giving', 'Closing', 'Note']);
    expect(history.undo(after)).toBe(original);
  });

  it('does not undo over an edit, an external change or a moved item', () => {
    const history = createRunAdditions();
    const first = history.drop([], null, photos, key);
    const edited = first.map(s => ({ ...s, label: 'New name' }));
    expect(history.count(edited)).toBe(0);
    expect(history.undo(edited)).toBe(edited);
    const next = history.drop(edited, null, photos, key);
    expect(history.undo(next)).toBe(edited);
    expect(history.count(edited)).toBe(0);
    const moved = history.drop(edited, edited[0].key, [{ ...photos[0], dragItem: { segmentKey: edited[0].key, itemKey: edited[0].items[0].key } }], key);
    expect(history.count(moved)).toBe(0);
  });

  it('keeps a previous undo when a drop misses, but never rolls back a mixed stack', () => {
    const history = createRunAdditions();
    const first = history.drop([], null, photos, key);
    expect(history.drop(first, 'gone', photos, key)).toBe(first);
    expect(history.count(first)).toBe(3);
    const mixed = history.drop(first, null, [...photos, { source: 'song', label: 'Opening' }], key);
    expect(history.count(mixed)).toBe(0);
    expect(history.undo(mixed)).toBe(mixed);
  });
});

describe('marquee selection', () => {
  it('includes partially crossed cards, excluding gaps and adjacent edges', () => {
    const card = { left: 12, top: 12, width: 180, height: 210 };
    expect(intersects({ left: 0, top: 0, width: 12, height: 60 }, card)).toBe(false);
    expect(intersects({ left: 0, top: 0, width: 13, height: 60 }, card)).toBe(true);
    expect(intersects({ left: 60, top: 222, width: 50, height: 5 }, card)).toBe(false);
    expect(intersects({ left: 60, top: 221, width: 50, height: 5 }, card)).toBe(true);
  });
});
