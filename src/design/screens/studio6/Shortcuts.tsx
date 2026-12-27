import { useEffect, useRef } from 'react';
import { X } from './icons';
import { switchScreen } from '../../../screens/screenChoice';

const GROUPS = [
  ['Ready', 'ready', [
    ['Search by reference or phrase', 'Type or /'],
    ['Choose a row', '↑  ↓'],
    ['Prepare it', 'Enter'],
    ['Previous or next in Ready', '←  →'],
    ['Select a range', 'Shift + click'],
    ['Enlarge Ready', 'Hold Space'],
    ['Back out, then remove from Ready', 'Esc'],
  ]],
  ['Live', 'live', [
    ['Send Ready once', 'Shift + Enter'],
    ['Next live verse', '++ or =='],
    ['Previous live verse', '−−'],
    ['Clear or restore the words', 'Space twice'],
    ['Undo the last live change', 'Ctrl Z or ⌘ Z'],
    ['These keys', '?'],
  ]],
] as const;

export function Shortcuts({ close }: { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} className="keys" aria-labelledby="s6-keys-title" onCancel={(e) => { e.preventDefault(); close(); }} onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div>
        <header><h2 id="s6-keys-title">Keys</h2><button className="plain" onClick={close} aria-label="Close"><X /></button></header>
        <p>Live steps from what is on the wall. Ready waits until you send it. A pair of taps is two short presses within a third of a second; a held key never repeats.</p>
        <div className="keymap">
          {GROUPS.map(([title, tone, rows]) => (
            <section key={title}>
              <h3 className={tone}>{title}</h3>
              {rows.map(([label, key]) => <div key={label}><span>{label}</span><kbd>{key}</kbd></div>)}
            </section>
          ))}
        </div>
        <footer>
          <span>Songs, Slides, Media and Themes are still on the classic screen. Ctrl+Shift+Alt+L (⌘ on a Mac) swaps between the two from either screen.</span>
          <button className="plain" onClick={() => switchScreen('classic')}>Classic screen</button>
        </footer>
      </div>
    </dialog>
  );
}
