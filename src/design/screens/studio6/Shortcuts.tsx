import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Kbd, KbdGroup } from '@/components/ui/kbd';
import { switchScreen } from '../../../screens/screenChoice';

const GROUPS = [
  ['Ready', 'text-[var(--ready)]', [
    ['Search by reference or phrase', ['Type', 'or', '/']],
    ['Choose a row', ['↑', '↓']],
    ['Prepare it', ['Enter']],
    ['Previous or next in Ready', ['←', '→']],
    ['Select a range', ['Shift', '+', 'click']],
    ['Enlarge Ready', ['Hold', 'Space']],
    ['Back out, then remove from Ready', ['Esc']],
  ]],
  ['Live', 'text-[var(--live)]', [
    ['Send Ready once', ['Shift', '+', 'Enter']],
    ['Next live verse', ['++', 'or', '==']],
    ['Previous live verse', ['−−']],
    ['Clear or restore the words', ['Space', 'twice']],
    ['Undo the last live change', ['Ctrl Z', 'or', '⌘ Z']],
    ['These keys', ['?']],
  ]],
] as const;

/** A word between keys ("or", "+", "twice") is not a key. */
const JOINERS = new Set(['or', '+', 'twice', 'Hold', 'Type', 'click']);

/*
 * The operator's keys, on shadcn's Dialog and Kbd (the markup is Tailwind's,
 * since a dialog sits outside the Studio sheet's scope). The copy is the
 * owner's from the first version.
 */
export function Shortcuts({ open, close }: { open: boolean; close: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent className="dark sm:max-w-xl" aria-describedby="s6-keys-note">
        <DialogHeader>
          <DialogTitle>Keys</DialogTitle>
          <DialogDescription id="s6-keys-note">Live steps from what is on the wall. Ready waits until you send it. A pair of taps is two short presses within a third of a second; a held key never repeats.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-x-7 gap-y-1.5">
          {GROUPS.map(([title, tone, rows]) => (
            <section key={title}>
              <h3 className={'mt-1.5 mb-2 text-xs font-semibold tracking-wide ' + tone}>{title}</h3>
              {rows.map(([label, keys]) => (
                <div key={label} className="flex items-center justify-between gap-3 border-t border-border py-1.5 text-sm">
                  <span>{label}</span>
                  <KbdGroup>{keys.map((k, i) => (JOINERS.has(k) ? <span key={i} className="text-xs text-muted-foreground">{k}</span> : <Kbd key={i}>{k}</Kbd>))}</KbdGroup>
                </div>
              ))}
            </section>
          ))}
        </div>
        <DialogFooter className="items-center justify-between gap-4 border-t border-border pt-3 sm:justify-between">
          <span className="text-xs text-muted-foreground">Songs, Slides, Media and Themes are still on the classic screen. Ctrl+Shift+Alt+L (⌘ on a Mac) swaps between the two from either screen.</span>
          <Button variant="outline" size="sm" onClick={() => switchScreen('classic')}>Classic screen</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
