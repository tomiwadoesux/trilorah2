import type { ConsoleItem, ControlSnapshot, ControlVerse } from '../../../shared/control/schema';
import { passageReference, passageVersion, samePassage } from '../../../shared/control/passage';
import { verseToText } from '../../../shared/scriptureText';
import { versionCredit } from '../../../shared/bibleVersions';

export type ReadoutLine = { label: string; name: string; version?: string; quiet?: boolean };

function fromEngine(item: ControlVerse | null): ConsoleItem | null {
  if (!item) return null;
  return { name: passageReference(item)!, version: passageVersion(item),
    text: item.chapter ? verseToText(item.text) : item.text };
}

/** Use one snapshot per render. A service preference cannot tell us which
 * translation supplied the words that were actually delivered. */
export function consoleReadout(snap: ControlSnapshot | null, content: string) {
  const external = !!snap && snap.target !== 'trilorah';
  const desk = external ? undefined : snap?.desk;
  const live = desk ? desk.live : fromEngine(snap?.live ?? null);
  const held = !external && snap?.screen && snap.screen !== 'live' ? snap.screen : null;
  const wall: ReadoutLine = !snap ? { label: 'Screen', name: 'Disconnected', quiet: true }
    : held ? { label: 'Screen', name: held, quiet: true }
    // These adapters report their last successful send. They cannot see edits in the other app.
    : live ? { label: external ? 'Sent' : 'Live', name: live.name, version: live.version }
    // The other app's screen cannot be read; what is known is that nothing of ours has gone there yet.
    : external ? { label: 'Sent', name: 'Nothing yet', quiet: true }
    : !desk && content ? { label: 'Live', name: content }
    : { label: 'Screen', name: 'Clear', quiet: true };

  // The engine retains the promoted preview for reading and navigation.
  const preview = snap?.preview ?? null;
  // An explicitly empty desktop preview must also override an old catch.
  const ready = desk ? desk.ready : samePassage(preview, snap?.live ?? null) ? null : fromEngine(preview);
  const cue = ready ? {
    label: external && !preview?.chapter && !ready.text ? 'Search' : 'Ready',
    name: ready.name, version: ready.version,
  } : null;
  const reading = ready ?? (held ? null : live);
  const detail = reading?.text ? [reading.text, reading.credit || versionCredit(reading.version)].filter(Boolean).join(' · ') : '';
  return { wall, cue, detail, liveItem: held ? null : live, readyItem: ready };
}
