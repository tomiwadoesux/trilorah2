import { useEffect, useState } from 'react';
import ConsoleView from '../design/screens/Console';
import { SettingsSurface } from '../design/screens/Settings';
import { MicPicker } from '../components/MicPicker';

/**
 * Trilorah Listen's one screen: the Console, with the audio input beside it
 * and the settings behind one button. No wall, no media, no songs tab — the
 * church's own presentation app is the screen, chosen in the Console's
 * screen picker. The engine behind it is the whole engine; this file only
 * decides what is on view.
 */
const INK = '#E5F3F2';
const FAINT = 'rgba(229,243,242,0.52)';
const LINE = 'rgba(229,243,242,0.12)';
const ACCENT = '#E4D87A';

export function ListenShell() {
  const [settings, setSettings] = useState(false);
  // The page's own title wins over the window's: say which edition this is in the title bar and the taskbar.
  useEffect(() => { document.title = 'Trilorah Listen'; }, []);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, background: '#010806', color: INK }}>
      <header style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 16px', borderBottom: `1px solid ${LINE}` }}>
        <span style={{ fontSize: 12, letterSpacing: '0.16em', textTransform: 'uppercase' }}>Trilorah <span style={{ color: ACCENT }}>Listen</span></span>
        <span style={{ fontSize: 11, color: FAINT }}>hears the preacher, finds the verse, puts it on the app you already use</span>
        <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
          <MicPicker compact />
          <button type="button" onClick={() => setSettings((v) => !v)} aria-pressed={settings}
            style={{ font: 'inherit', fontSize: 11, letterSpacing: '0.1em', textTransform: 'uppercase', cursor: 'pointer', padding: '7px 12px', borderRadius: 8, color: settings ? '#010806' : INK, background: settings ? ACCENT : 'transparent', border: `1px solid ${LINE}` }}>
            {settings ? 'back to the console' : 'settings'}
          </button>
        </span>
      </header>
      <main style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
        {settings
          ? <div className="min-h-0 h-full overflow-hidden"><SettingsSurface pageId="S-10b" /></div>
          : <ConsoleView wall={false} />}
      </main>
    </div>
  );
}
