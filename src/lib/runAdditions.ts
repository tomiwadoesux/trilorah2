import type { RunSegment } from '../../shared/operatorRun';
import { applyRunDrop, type RunCarry } from '../../shared/runCards';

interface Addition {
  before: RunSegment[];
  after: RunSegment[];
  count: number;
}

/** Undo belongs to consecutive library additions only. Every other run edit,
 * including an external service change, replaces the snapshot and invalidates
 * the chain. Never overwrite a newer edit just to undo an older drop. */
export function createRunAdditions() {
  const history: Addition[] = [];
  function latest(current: RunSegment[]) {
    const top = history.at(-1);
    return top?.after === current ? top : undefined;
  }
  return {
    count: (current: RunSegment[]) => latest(current)?.count ?? 0,
    drop(before: RunSegment[], target: string | null, items: RunCarry[], key: () => string) {
      const after = applyRunDrop(before, target, items, key);
      if (after === before) return before;
      if (!latest(before)) history.length = 0;
      if (items.every(i => i.source === 'media' && !i.dragItem && !i.dragSegmentKey && !i.dragType)) {
        history.push({ before, after, count: items.length });
        if (history.length > 20) history.shift();
      } else history.length = 0;
      return after;
    },
    undo(current: RunSegment[]) {
      const entry = latest(current);
      if (!entry) return current;
      history.pop();
      return entry.before;
    },
  };
}
