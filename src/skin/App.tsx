import { useEffect, useState } from 'react';
import { Btn, Fader, Field, Group, Lcd, Led, List, Orb, Panel, Slot, Splitter, TitleStrip, Tray, Well, WinButtons } from './kit';
import { SculptedWindow, type SculptedState } from './sculpted';

/*
 * The chassis lab. One long page:
 *   1. the kit, every primitive at once (the Logika proof)
 *   2. a frame per screen Trilorah has, in the new chrome, with reserved
 *      slots where the owner's sketches land
 *   3. frames for screens Trilorah does not have yet
 * The finish (skin) and the ground (background) switch live, top of the nav.
 */

const SKINS = ['onyx', 'steel', 'corporate', 'industrial'] as const;
const GROUNDS = ['flat', 'vignette', 'grain', 'image'] as const;
type Skin = (typeof SKINS)[number];
type Ground = (typeof GROUNDS)[number];

const SECTIONS = [
  ['kit', 'Kit'],
  ['sculpted', 'Sculpted'],
  ['live', 'LIVE'],
  ['dashboard', 'Dashboard'],
  ['profile', 'Preacher'],
  ['settings', 'Settings'],
  ['songs', 'Songs & Bible'],
  ['notes', 'Notes & Schedule'],
  ['console', 'Terminal kit'],
  ['new', 'Not built yet'],
  ['outside', 'Stays clean'],
] as const;

export function ChassisLab() {
  const [skin, setSkin] = useState<Skin>(() => (localStorage.getItem('ch-skin') as Skin) || 'onyx');
  const [ground, setGround] = useState<Ground>(() => (localStorage.getItem('ch-ground') as Ground) || 'flat');
  useEffect(() => {
    document.documentElement.dataset.skin = skin;
    localStorage.setItem('ch-skin', skin);
  }, [skin]);
  useEffect(() => {
    document.documentElement.dataset.ground = ground;
    localStorage.setItem('ch-ground', ground);
  }, [ground]);

  return (
    <div className="ch-ground">
      <div className="lab">
        <nav className="lab__nav">
          <h1>Trilorah · chassis</h1>
          <a href="?hardware">Hardware study</a>
          <a href="?operator">Operator rehearsal</a>
          <a href="?console">Console rehearsal</a>
          <a href="?directions&all">Four console studies</a>
          {SECTIONS.map(([id, label]) => (
            <a key={id} href={`#${id}`}>{label}</a>
          ))}
          <Group legend="finish">
            <div className="lab__col">
              {SKINS.map(s => (
                <Btn key={s} lit={s === skin} pressed={s === skin} style={{ justifyContent: 'flex-start', textAlign: 'left' }}>
                  <span onClick={() => setSkin(s)} style={{ display: 'block', width: '100%' }}>{s}</span>
                </Btn>
              ))}
            </div>
          </Group>
          <Group legend="ground">
            <div className="lab__col">
              {GROUNDS.map(g => (
                <Btn key={g} lit={g === ground} pressed={g === ground}>
                  <span onClick={() => setGround(g)} style={{ display: 'block', width: '100%' }}>{g}</span>
                </Btn>
              ))}
            </div>
          </Group>
          <p className="lab__label" style={{ marginTop: 10 }}>
            every frame has a grip at its bottom-right corner · drag it to test the chrome at other sizes
          </p>
        </nav>

        <main className="lab__main">
          <KitSection />
          <SculptedSection />
          <LiveSection />
          <DashboardSection />
          <ProfileSection />
          <SettingsSection />
          <SongsSection />
          <NotesSection />
          <ConsoleSection />
          <NewSection />
          <OutsideSection />
        </main>
      </div>
    </div>
  );
}

function Section({ id, title, blurb, children }: { id: string; title: string; blurb: string; children: React.ReactNode }) {
  return (
    <section className="lab__section" id={id}>
      <h2>{title}</h2>
      <p>{blurb}</p>
      {children}
    </section>
  );
}

function Frame({ title, note, children, width = '100%', height }: { title: string; note?: string; children: React.ReactNode; width?: string | number; height?: number }) {
  return (
    <div className="lab__col" style={{ width, maxWidth: '100%' }}>
      <div className="lab__frame" style={{ height }}>
        <TitleStrip>{title}</TitleStrip>
        {children}
      </div>
      {note ? <span className="lab__frame-note">{note}</span> : null}
    </div>
  );
}

/* ------------------------------------------------------------- sculpted */
const SC_STATES: [SculptedState, string][] = [['off', 'off'], ['listening', 'listening'], ['catch', 'caught'], ['live', 'live']];

function SculptedSection() {
  // ?sc=listening (or catch / live) opens the lab with the status glass lit
  const [state, setState] = useState<SculptedState>(() => {
    const q = new URLSearchParams(location.search).get('sc');
    return SC_STATES.some(([v]) => v === q) ? (q as SculptedState) : 'off';
  });
  return (
    <Section id="sculpted" title="Sculpted" blurb="The main window as one moulded piece with glass set into it, traced from the reference: a curved top edge with the visor cut through it, horns and ears at both ends, the status glass on the left, the window keys on the right. Drawn from the real width and height, so the ends keep their shape and only the middle grows. The first one is at the reference's own size for checking; drag the others wider or narrower. The state switch lights the status glass.">
      <div className="lab__row" style={{ gap: 6, alignItems: 'center' }}>
        <span className="lab__label">status glass</span>
        {SC_STATES.map(([s, label]) => (
          <Btn key={s} lit={s === state} pressed={s === state}>
            <span onClick={() => setState(s)} style={{ display: 'block', width: '100%' }}>{label}</span>
          </Btn>
        ))}
      </div>
      <div className="lab__col" style={{ gap: 28 }}>
        <div className="lab__col">
          <span className="lab__label">at the reference's own size · 374px</span>
          <div className="sc-demo" id="sc-ref" style={{ width: 374, minWidth: 374, resize: 'none' }}><SculptedWindow material="satin" title="PLAY_SCREEN // V.88" state={state}>screen</SculptedWindow></div>
        </div>
        <div className="lab__col">
          <span className="lab__label">pale satin · sage glass</span>
          <div className="sc-demo"><SculptedWindow material="satin" title="TRILORAH // LIVE" state={state}>sermon screen</SculptedWindow></div>
        </div>
        <div className="lab__col">
          <span className="lab__label">onyx · green glass</span>
          <div className="sc-demo"><SculptedWindow material="onyx" title="TRILORAH // LIVE" state={state}>sermon screen</SculptedWindow></div>
        </div>
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ 1. kit */
function KitSection() {
  return (
    <Section id="kit" title="Kit" blurb="Every primitive the whole app is built from. Bevels are fixed pixels; bodies are gradients, so each piece stretches. Switch the finish on the left: the geometry never changes, only the tokens.">
      <div className="lab__row">
        <Panel title="Panel · title strip · screws" screws style={{ width: 300 }}>
          <span className="lab__label">window keys · normal · hover · pressed</span>
          <div className="lab__row" style={{ gap: 10, alignItems: 'center' }}>
            <WinButtons /><WinButtons state="hover" /><WinButtons state="down" />
          </div>
          <span className="lab__label">buttons</span>
          <div className="lab__row" style={{ gap: 6 }}>
            <Btn>Normal</Btn><Btn pressed>Pressed</Btn><Btn lit>Lit</Btn><Btn primary>Go live</Btn>
          </div>
          <span className="lab__label">tray</span>
          <Tray><Btn sq>◀</Btn><Btn sq pressed>■</Btn><Btn sq lit>▶</Btn><Btn sq>▶▶</Btn><Btn sq>⏏</Btn></Tray>
          <span className="lab__label">field</span>
          <Field placeholder="search scripture or song…" />
          <span className="lab__label">meters</span>
          <Led level={0.72} />
          <Led level={0.5} tone="warn" />
          <Led level={0.9} tone="live" />
          <span className="lab__label">faders</span>
          <Fader label="Boldness" value={0.62} />
          <Fader label="Shadow" value={0.3} />
        </Panel>

        <Panel title="LCD · list · group" style={{ width: 320 }}>
          <Lcd>
            <div className="ch-lcd__big">JOHN 3:16</div>
            <div className="ch-lcd__dim">for God so loved the world that he gave…</div>
          </Lcd>
          <List numbered selected={2} rows={[
            { text: 'Romans 8:28', meta: 'said' },
            { text: 'Psalm 23:1', meta: 'said' },
            { text: 'John 3:16', meta: 'on wall' },
            { text: 'Amazing Grace', meta: 'song' },
          ]} />
          <Group legend="trust">
            <Fader label="Auto" value={0.8} display="80%" />
          </Group>
        </Panel>

        <Panel title="Orb · well" style={{ width: 300 }}>
          <div className="lab__row" style={{ alignItems: 'center', gap: 18 }}>
            <Orb state="off" /><Orb state="listening" /><Orb state="catch" /><Orb state="live" />
            <span className="lab__label">off · listening · catch · live</span>
          </div>
          <Slot n={1} what="hero orb: glass dome + LED ring. this CSS dome is the fallback; shader replaces it." minHeight={80} />
          <Well label="preview" />
          <Well live label="live" />
        </Panel>

        <Panel title="Splitter · groove" style={{ width: 260, height: 220 }}>
          <div className="lab__row" style={{ flex: 1, gap: 0, flexWrap: 'nowrap' }}>
            <div className="ch-sunken" style={{ flex: 1, borderRadius: 2 }} />
            <Splitter />
            <div className="ch-sunken" style={{ flex: 1, borderRadius: 2 }} />
          </div>
          <Splitter horizontal />
          <div className="ch-sunken" style={{ height: 40, borderRadius: 2 }} />
          <div className="ch-groove" />
        </Panel>

        <div className="lab__col" style={{ width: 300 }}>
          <Slot n={2} what="display pill: verse reference + rolling transcript. LCD above is the stand-in." minHeight={90} />
          <Slot n={3} what="screen well bezel: do side controls live in the bezel?" minHeight={90} />
          <Slot n={7} what="panel chrome: corner piece + edge tile, drawn at two widths." minHeight={90} />
          <Slot n={9} what="dialog frame + dropdown" minHeight={90} />
        </div>
      </div>
    </Section>
  );
}

/* ----------------------------------------------------------------- 2. LIVE */
function LiveSection() {
  return (
    <Section id="live" title="LIVE" blurb="The operator screen. One hero orb, one hero display (the WMP9 law). Preview and live pictures sit in screen wells; catches are the left panel with the transcript strip rising only during a catch; the song dock below.">
      <Frame title="Trilorah — LIVE" note="drag the corner: wells keep 16:9, panels stretch, the toolbar wraps">
        {/* toolbar */}
        <div className="ch-raised" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 10px', borderRadius: 3, flexWrap: 'wrap' }}>
          <Tray><Btn pressed>Operator</Btn><Btn>Dashboard</Btn><Btn>Preacher</Btn></Tray>
          <Lcd style={{ flex: 1, minWidth: 160, padding: '4px 10px', minHeight: 26 }}>
            <span className="ch-lcd__dim">audio · </span>quietfox<span className="ch-lcd__dim"> · moonshine · 00:41:12</span>
          </Lcd>
          <Led level={0.66} style={{ width: 90 }} />
          <Btn>Remote</Btn><Btn>Audio</Btn>
          <Slot n={1} what="orb + ring" style={{ minHeight: 44, width: 150, padding: 4 }} />
          <Orb state="listening" size={36} />
        </div>

        <div style={{ display: 'flex', gap: 0, flex: 1, minHeight: 320 }}>
          {/* catches */}
          <Panel title="Catches" style={{ flex: '0 0 300px' }}>
            <Field placeholder="search scripture · type a story…" />
            <List selected={1} rows={[
              { text: 'Romans 8:28', meta: '2m' },
              { text: 'John 3:16', meta: 'staged' },
              { text: 'Psalm 23:1–3', meta: '9m' },
              { text: 'Isaiah 40:31', meta: '14m' },
            ]} />
            <Lcd style={{ minHeight: 44 }}>
              <span className="ch-lcd__dim">… and we know that all things work together for good to them that </span>love God
            </Lcd>
            <Slot n="catch strip" what="the strip that rises during a catch (gold LED chase around the bezel)" minHeight={60} />
          </Panel>
          <Splitter />
          {/* stage */}
          <Panel title="Stage" grow>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="lab__col">
                <Well label="preview · John 3:16" />
                <Tray><Btn sq>‹</Btn><Btn sq>›</Btn><Btn>Clear</Btn><Btn primary>Go live</Btn></Tray>
              </div>
              <div className="lab__col">
                <Well live label="live · Romans 8:28" />
                <Tray><Btn>Blank</Btn><Btn>Logo</Btn><Btn lit>QR</Btn></Tray>
              </div>
            </div>
            <Slot n={3} what="stage side controls (useSideControls) in this chrome" minHeight={50} />
          </Panel>
        </div>

        {/* song dock */}
        <Panel title="Song dock">
          <div className="lab__row" style={{ alignItems: 'center' }}>
            <Tray><Btn sq>◀</Btn><Btn sq lit>▶</Btn><Btn sq>■</Btn></Tray>
            <Lcd style={{ flex: 1, minHeight: 26, padding: '4px 10px' }}>Amazing Grace · verse 2 of 4</Lcd>
            <Fader label="Lyric size" value={0.55} />
          </div>
        </Panel>
      </Frame>
    </Section>
  );
}

/* ------------------------------------------------------------ 3. dashboard */
function DashboardSection() {
  const card = (title: string, blurb: string, body?: React.ReactNode) => (
    <Panel title={title} key={title}>
      <p style={{ margin: 0, color: 'var(--ch-text-dim)', fontSize: 11 }}>{blurb} <span style={{ color: 'var(--ch-accent)' }}>→</span></p>
      {body}
    </Panel>
  );
  return (
    <Section id="dashboard" title="Dashboard" blurb="The bento, as machined panels. Icon, title, blurb, the green arrow door. Readiness becomes an LED cluster; outputs becomes a bank of tiny monitors.">
      <Frame title="Trilorah — Dashboard">
        <div className="lab__grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
          {card('Readiness', 'Mic, Bible, displays. Everything the service needs, checked.', (
            <div className="lab__col">
              <Fader label="Mic" value={1} display="ok" />
              <Fader label="Bible" value={1} display="ok" />
              <Fader label="Displays" value={0.5} display="1/2" />
            </div>
          ))}
          {card('Outputs', 'Each screen and the job it does.', <Slot what="floor plan: miniature of each job per screen, as a monitor bank" minHeight={80} />)}
          {card('Preachers', 'Who is speaking, how well we hear them.', (
            <List rows={[{ text: 'Pastor Adeyemi', meta: '92%' }, { text: 'Rev. Okafor', meta: '81%' }, { text: 'Guest', meta: '—' }]} />
          ))}
          {card('Connected', 'OBS, vMix, Stream Deck, cloud.', (
            <List rows={[{ text: 'OBS Studio', meta: 'on' }, { text: 'Stream Deck', meta: 'on' }, { text: '+ add', meta: '' }]} />
          ))}
          {card('Schedule', 'Today’s run of service.', <List numbered rows={[{ text: 'Opening prayer' }, { text: 'Worship' }, { text: 'Sermon — Pastor Adeyemi' }]} />)}
          {card('Themes & wall', 'How scripture looks on the wall.', <Well label="theme · plain dark" />)}
          <Slot n="dash" what="any new tile you bring" minHeight={120} />
          <Slot n="badge" what="card icon slot: 32px emblem per card (SVG, or generated)" minHeight={120} />
        </div>
      </Frame>
    </Section>
  );
}

/* -------------------------------------------------------------- 4. profile */
function ProfileSection() {
  return (
    <Section id="profile" title="Preacher profile & voice training" blurb="The trust meter is a VU meter. Training rounds get a tape-deck moment. Sounds-like, vocabulary and ignored-tails are plain kit panels.">
      <Frame title="Trilorah — Pastor Adeyemi">
        <div style={{ display: 'flex', gap: 0, minHeight: 300 }}>
          <Panel title="Trust" style={{ flex: '0 0 220px' }}>
            <div className="lab__row" style={{ gap: 6, justifyContent: 'center' }}>
              {[0.9, 0.7, 0.85, 0.6, 0.95, 0.5].map((l, i) => <Led key={i} vertical level={l} />)}
            </div>
            <Fader label="Auto mode" value={0.8} display="80%" />
            <Slot n={4} what="one meter style for level, trust, timer" minHeight={60} />
          </Panel>
          <Splitter />
          <Panel title="Voice training" grow>
            <Lcd><div className="ch-lcd__big">ROUND 3 · 00:42</div><div className="ch-lcd__dim">read Psalm 23 at your sermon pace</div></Lcd>
            <Tray><Btn sq>●</Btn><Btn sq>■</Btn><Btn>Next passage</Btn><Btn lit>Moonshine</Btn></Tray>
            <Slot n="shelf" what="Bible shelf visual in this chrome (book spines: generated strip, optional)" minHeight={90} />
          </Panel>
          <Splitter />
          <Panel title="Teaching" style={{ flex: '0 0 260px' }}>
            <Group legend="sounds like"><List rows={[{ text: 'Habakkuk → "have a cook"' }, { text: 'Philemon → "file a man"' }]} /></Group>
            <Group legend="vocabulary"><List rows={[{ text: 'Adeyemi' }, { text: 'Redeemed Chapel' }]} /></Group>
            <Group legend="ignored tails"><List rows={[{ text: '"amen somebody"' }]} /></Group>
          </Panel>
        </div>
      </Frame>
    </Section>
  );
}

/* ------------------------------------------------------------- 5. settings */
function SettingsSection() {
  return (
    <Section id="settings" title="Settings (Cloud and Themes folded in)" blurb="Pure kit, the Logika proof: a list nav on the left, group boxes on the right, plain buttons at the foot. Themes gets the skin picker.">
      <Frame title="Trilorah — Settings">
        <div style={{ display: 'flex', gap: 0, minHeight: 300 }}>
          <Panel style={{ flex: '0 0 180px' }}>
            <List selected={0} rows={[{ text: 'Church' }, { text: 'Listening' }, { text: 'Wall & themes' }, { text: 'Cloud' }, { text: 'Outputs' }, { text: 'Trust' }, { text: 'About' }]} />
          </Panel>
          <Splitter />
          <Panel title="Church" grow>
            <Group legend="name">
              <Field value="Redeemed Chapel, Lagos" />
            </Group>
            <Group legend="bible">
              <div className="lab__row" style={{ gap: 6 }}>
                <Btn pressed>KJV</Btn><Btn>NKJV</Btn><Btn>NIV</Btn><Btn>ESV</Btn>
              </div>
            </Group>
            <Group legend="wall">
              <Fader label="Boldness" value={0.6} /><Fader label="Shadow" value={0.3} /><Fader label="Size" value={0.5} />
            </Group>
            <div className="lab__row" style={{ justifyContent: 'flex-end', gap: 6, marginTop: 'auto' }}>
              <Btn>Cancel</Btn><Btn primary>Apply</Btn>
            </div>
          </Panel>
        </div>
      </Frame>
    </Section>
  );
}

/* -------------------------------------------------------- 6. songs & bible */
function SongsSection() {
  return (
    <Section id="songs" title="Songs editor & Bible search" blurb="Lists and wells. The song editor is a text well beside a live preview; Bible search is a field, a result list and a preview well.">
      <div className="lab__row">
        <Frame title="Songs" width="48%">
          <div style={{ display: 'flex', gap: 0, minHeight: 240 }}>
            <Panel style={{ flex: '0 0 170px' }}><Field placeholder="find a song…" /><List selected={0} rows={[{ text: 'Amazing Grace' }, { text: 'How Great Thou Art' }, { text: 'Way Maker' }]} /></Panel>
            <Splitter />
            <Panel title="Amazing Grace" grow>
              <Lcd style={{ flex: 1, fontSize: 12 }}>Amazing grace, how sweet the sound<br />that saved a wretch like me…</Lcd>
              <Tray><Btn>Verse</Btn><Btn>Chorus</Btn><Btn lit>Bridge</Btn><Btn>Import lyrics</Btn></Tray>
            </Panel>
          </div>
        </Frame>
        <Frame title="Bible" width="48%">
          <div style={{ display: 'flex', gap: 0, minHeight: 240 }}>
            <Panel grow>
              <Field value="love never fails" />
              <List selected={0} rows={[{ text: '1 Corinthians 13:8', meta: 'KJV' }, { text: '1 Corinthians 13:4', meta: 'KJV' }, { text: 'Psalm 136:1', meta: 'KJV' }]} />
            </Panel>
            <Splitter />
            <Panel style={{ flex: '0 0 46%' }}><Well label="preview" /><Btn primary>Stage it</Btn></Panel>
          </div>
        </Frame>
      </div>
    </Section>
  );
}

/* ----------------------------------------------------- 7. notes & schedule */
function NotesSection() {
  return (
    <Section id="notes" title="Notes, recap & schedule" blurb="Recap as an LCD readout, schedule as a numbered list with a lit current row, import dialog as a kit dialog with question cards.">
      <div className="lab__row">
        <Frame title="Recap" width="48%">
          <Panel><Lcd style={{ minHeight: 120 }}><div className="ch-lcd__big">SUNDAY · 09:41</div><div className="ch-lcd__dim">7 scriptures · 2 songs · 41 minutes</div></Lcd><Tray><Btn>Copy</Btn><Btn>PDF</Btn><Btn lit>Share QR</Btn></Tray></Panel>
        </Frame>
        <Frame title="Run of service" width="48%">
          <Panel><List numbered selected={2} rows={[{ text: 'Call to worship', meta: '09:00' }, { text: 'Hymn — Amazing Grace', meta: '09:06' }, { text: 'Sermon — Pastor Adeyemi', meta: '09:30' }, { text: 'Altar call', meta: '10:15' }]} /><Tray><Btn>Scan</Btn><Btn>Paste</Btn><Btn>Open .tri</Btn></Tray></Panel>
        </Frame>
        <Frame title="Import" width="360px">
          <Panel>
            <p style={{ margin: 0 }}>Found 214 songs and 3 schedules in <b>EasyWorship</b>. Bring them in?</p>
            <Group legend="question"><p style={{ margin: 0, fontSize: 11 }}>Is “Sun AM” your Sunday service?</p><div className="lab__row" style={{ gap: 6 }}><Btn>No</Btn><Btn primary>Yes</Btn></div></Group>
            <Slot n={9} what="dialog frame: your sketch replaces this plain panel" minHeight={40} />
          </Panel>
        </Frame>
      </div>
    </Section>
  );
}

/* --------------------------------------------------------------- 8. console */
function ConsoleSection() {
  return (
    <Section id="console" title="Terminal kit" blurb="The original terminal study. Try the sculpted console in the rehearsal.">
      <a className="ch-btn" data-lit="" style={{ display: 'inline-block', lineHeight: '28px', marginBottom: 10, cursor: 'pointer' }}
        href="?console">Open console rehearsal</a>
      <Frame title="Trilorah Console" width="520px">
        <Panel>
          <Lcd style={{ minHeight: 110, fontSize: 12 }}>
            <div className="ch-lcd__dim">› show John 3:16</div>
            <div>ok · staged to preview</div>
            <div className="ch-lcd__dim">› go</div>
            <div>ok · live on projector 1</div>
          </Lcd>
          <Field placeholder="type a command…" />
          <Tray><Btn>Go</Btn><Btn>Clear</Btn><Btn>Blank</Btn><Btn lit>Listen</Btn></Tray>
        </Panel>
      </Frame>
    </Section>
  );
}

/* --------------------------------------------------------- 9. not built yet */
function NewSection() {
  const chips: Array<[string, string]> = [['onyx', '#7dff4b'], ['steel', '#2f6fd6'], ['corporate', '#ff7a1a'], ['industrial', '#ffb020']];
  return (
    <Section id="new" title="Not built yet" blurb="Screens Trilorah does not have: the skin picker, first run, the service gate, update and about. Space held for each.">
      <div className="lab__row">
        <Frame title="Skin picker" width="420px">
          <Panel>
            <div className="lab__row" style={{ gap: 8 }}>
              {chips.map(([name, c]) => (
                <span key={name} className="lab__chip ch-raised" style={{ borderRadius: 2 }}>
                  <i style={{ background: c }} /> {name}
                </span>
              ))}
            </div>
            <Slot n="skins" what="finish chips as physical swatches; live preview from the kit, not thumbnails" minHeight={80} />
          </Panel>
        </Frame>
        <Frame title="First run" width="420px">
          <Panel><Slot n="hero" what="the one hero moment: a powered-off chassis that lights up" minHeight={140} /></Panel>
        </Frame>
        <Frame title="Service gate / sign in" width="360px">
          <Panel><Field placeholder="church email" /><Field placeholder="code from your email" /><Btn primary>Unlock</Btn></Panel>
        </Frame>
        <Frame title="About / update" width="360px">
          <Panel>
            <div className="lab__row" style={{ alignItems: 'center' }}>
              <Slot n="badge" what="app emblem (generate: 1 image)" style={{ width: 72, minHeight: 72, padding: 4 }} />
              <div className="lab__col"><b>Trilorah 0.5.0</b><span className="lab__label">up to date</span></div>
            </div>
          </Panel>
        </Frame>
        <Frame title="Space for what you bring" width="100%" height={260}>
          <Slot what="anything else: drop a frame here" style={{ flex: 1 }} />
        </Frame>
      </div>
    </Section>
  );
}

/* ----------------------------------------------------------- 10. stays clean */
function OutsideSection() {
  return (
    <Section id="outside" title="Stays clean" blurb="Not skinned: projector output, congregation QR page, phone remote, /mic, website, Sender, Stage Timer. Readability on a wall and on a phone wins. The phone remote may take the Onyx palette (black, green LED) with no bevels.">
      <div className="lab__row">
        <Frame title="Projector output" width="300px"><Well label="untouched · scripture on the wall" /></Frame>
        <Frame title="Phone remote" width="200px"><div className="ch-sunken" style={{ height: 180, borderRadius: 3, display: 'grid', placeItems: 'center', color: 'var(--ch-text-dim)', fontSize: 10 }}>black ground · green accents · no chrome</div></Frame>
      </div>
    </Section>
  );
}
