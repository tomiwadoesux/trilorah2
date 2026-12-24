import type { ConsoleDesk, ConsoleItem } from '../../../shared/control/schema';
import { verseToText } from '../../../shared/scriptureText';
import type { LiveItem } from '../../design/screens/projector';
import { liveKey } from '../../lib/liveKey';

function monitorItem(item: LiveItem | null, page: number): ConsoleItem | null {
  if (!item) return null;
  if (item.source !== 'scripture') {
    return { name: item.label, text: item.lines?.join('\n') ?? item.text ?? '' };
  }
  const slide = item.slides?.[page];
  const reference = item.reference || item.label;
  // The current page can be one verse within a much longer reading.
  const name = slide && slide.total > 1
    ? reference.replace(/:\d+(?:[-–]\d+)?$/, ':' + slide.verseStart +
        (slide.verseEnd !== slide.verseStart ? '–' + slide.verseEnd : ''))
    : reference;
  const lines = slide?.lines.map((line, index) => {
    const text = verseToText(line.text);
    return index && line.version ? line.version + ' · ' + text : text;
  });
  return {
    name, reference,
    version: slide?.lines[0]?.version?.trim() || item.version?.trim() || undefined,
    text: lines?.join('\n') ?? verseToText(item.text ?? ''),
    credit: slide?.credit,
  };
}

export function consoleDesk(live: LiveItem | null, preview: LiveItem | null, slide: number, revision: string): ConsoleDesk {
  // A send leaves its own copy in the preview box. It is still the same
  // reading as the operator pages through it.
  const same = liveKey(live) === liveKey(preview);
  return { revision, live: monitorItem(live, slide), ready: same ? null : monitorItem(preview, 0) };
}

// The popup only receives a boolean. Media paths, full readings and page
// positions stay in the operator window. A cue change never replaces Undo.
export function consoleHistory() {
  type Frame = { item: LiveItem; slide: number };
  let current: Frame | null = null;
  let previous: Frame | null = null;
  let restoring: Frame | null = null;
  return {
    observe(item: LiveItem | null, slide: number) {
      if (liveKey(item) !== liveKey(current?.item)) {
        previous = !item || (restoring && liveKey(item) === liveKey(restoring.item)) ? null : current;
        restoring = null;
      }
      current = item ? { item, slide } : null;
      return !!previous;
    },
    async undo(send: (item: LiveItem) => Promise<void>, setSlide: (index: number) => void) {
      if (!previous || restoring) throw new Error('No previous output to restore.');
      const frame = previous;
      restoring = frame;
      try {
        await send(frame.item);
        if (frame.slide) setSlide(frame.slide);
      } catch (err) {
        restoring = null;
        throw err;
      }
    },
  };
}
