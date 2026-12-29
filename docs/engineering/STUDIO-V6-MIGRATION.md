# Studio v6 → the app: gap map and migration order

> **2026-12-24.** The owner approved the v6 Live screen for its layout only. Every component inside it is being redesigned on a canvas first, and the app is built from what is decided there: see [STUDIO-V6-DECISIONS.md](STUDIO-V6-DECISIONS.md). Phase 1 below waits on those decisions.

Written 2026-12-24 from the handoff in `design/studio-v6/` (HANDOFF.md, `Trilorah-Studio-v6.html`, `source/`) against the app as it runs today (`src/screens/LiveHost.tsx` → `src/design/screens/Live.tsx`, 5 767 lines). Pictures: `artifacts/studio-v6-migration/` (current app at 2800×1676, every v6 view at 1600×920, and the December sandbox FieldDesk the v6 HTML grew out of).

The engine side (`electron/`, `shared/`, stores, `src/lib`) does not change. This is a renderer migration. Everything below stays true to the owner rule that nothing reaches the wall without a press.

## What v6 changes, surface by surface

### Shell

| | Today | v6 |
|---|---|---|
| Navigation | Left operator rail: operator · dashboard · profile · settings · console. Top strip: Review storage, Go live hint, orb, mobile, clock, guide. | One top toolbar: wordmark · "Sunday service" menu · **Live · Songs · Slides · Media · Themes · Dashboard** · Mobile · Settings · Shortcuts · light/dark · clock · full screen. |
| Appearance | Dark only (`dataset.theme = 'dark'` in `main.tsx`). | Light and Dark operator modes; the audience artwork never changes with them. |
| Controls | Plain ground, gradient `tri-surface` buttons, 6/10 radii, bordered list groups. | Classic colourful pixel icons, raised square controls (`detail.css`), almost no rounding, single dividers, fine dot matrix, Geist + Geist Mono. |

Songs, Slides, Media and Themes were folded into library tabs when the nav was retired (2026-10-06). v6 brings them back as top-level views. Dashboard, Settings and Mobile keep the views that exist today behind the new buttons. **Open:** where Profile and Console live in v6 (it has no slot for either).

### Live view

| | Today | v6 |
|---|---|---|
| Pictures | Two: a preview picture (middle) and the live picture (right), both the same size. | One large **Live output** monitor on the right (38 % left pane, exact output border, print continues outside it, F27 / ratio picker, theme chip, enlarge). Ready is a thumbnail in the dock; hold Space to enlarge it. |
| Transport | screens · audio · ‹ › · clear · go live under the preview; clear · restore · show qr · display over the live picture. | Under the monitor: ‹ Psalm 23:1 KJV › · Undo (Ctrl Z) · Clear text · Blackout · QR code. |
| Library | Tabs verses · themes · songs · slides · media in a rail; verses is a Reference / Scripture text table from Genesis 1 with "type a book name". | Library header shared by **Verses** (menu: Verses · Saved · History) and **Schedule**. Verses: search a reference, range or phrase; chapter heading with version select and ‹ ›; numbered rows with + (append to schedule) and bookmark; Live / Ready tags; Shift+click selects a range; Enter prepares. |
| Schedule in Live | Run of show in the left column (sections, items, import). | Narrow reference rail (Psalm 23:1 … 24:6, + appends, drag inserts) beside the order (times, durations, kind icons, Live / Ready badges, drag to reorder, Undo reorder, Import · Save · Add item). |
| Dock | Catches column on the right (pills, +N), "what the preacher says" + search song / find reference + START LISTENING in the left column, status orb in the top strip. | 145 px strip: **Ready** (thumb, title, ‹ ›, Go live ⇧↵, clear) · **Matches** (two strongest with the words heard) · **Schedule** (Now / Next) · **Listening** (wave, masked transcript, Find reference · Find song, mic picker). |
| Keys | Operator typing model in `useOperatorTyping`. | Shift+Enter sends once; Space held = inspect Ready; Space twice = clear / restore; ++ / −− step Live; Ctrl Z undoes Live (schedule edits in Schedule); D = appearance; Esc closes. `action/useOperatorKeys.ts` already implements most of this. |
| Masking | `MaskedSpeech` + `lib/speechMask` (untracked, Dec 21). | Same rule: grey rectangle, centred strike past both edges, never the first letters. Already in the tree. |

**Open:** the status orb (`SvgOrbsPill`) has no place in v6; the Listening card's wave takes its job. The catches card with CatchPeek is replaced by Matches.

### Songs · Slides · Media · Themes

| View | Today | v6 |
|---|---|---|
| Songs | `SongsBrowser` / `SongSheet` / lyric dock inside the library tab. | Full view: search, Listen · Find online · Add song, All songs / Scheduled list with slide counts, song sheet of sections with a Ready tag, Edit · Add to schedule, drag to reorder, Add slide. |
| Slides | `Presentations` tab (import decks). | Decks list (All decks / Scheduled, PPTX / PDF with counts), grid of slide thumbnails, Import slides · Quick slide, Edit · Add to schedule. |
| Media | `MediaLibraryCards` tab, pictures / videos, stock search. | All media · Photos · Videos, Newest first, Select, grid with durations, On this device · Import media, selected bar with Add to schedule · Prepare, video transport. |
| Themes | `ThemesEditor` + `MediaBrowser` backgrounds inside the library tab; many controls (face, weight, shadow, width, alignment, case, spacing). | Full view: Field Studies print picker (Flow · Tide · Echo · Cycle · Drift · Shift), Print / Path / Paper, Typeface / Size / Contrast, Randomize · Reset · Apply to Ready, large editable preview, small Live monitor, Back to Live. HANDOFF.md says only a subset of the editor is implemented: today's controls fold into this inspector. |

### The wall

v6's output is a Field Studies plate with serif text and a "PSALM 23:1 · KJV" caption. The plate renderer exists in TypeScript at `web/src/app/brand/generators/field/` (PaperScreen imports it from there). For the projector it has to move under `shared/` so `output.tsx` can draw it, and the plates become a theme family alongside the media backgrounds the app has today.

## What is already in React

The previous agent built two sandbox studies before switching to plain HTML. Both are untracked and only `design.html` loads them:

- `src/design/screens/action/` (Dec 21): `transport.ts` is the Ready / Live / undo / clear / black state machine, `useOperatorKeys.ts` the key model, `readings.ts` a fixture Bible, `Stage.tsx` the monitor + Ready row drawn with the app's `SlideCanvas`. ~1 000 lines, no engine.
- `src/design/screens/studio/` (FieldDesk, Dec): Live · Schedule · Themes on top of `action/`, Field Studies look. ~2 100 lines, no engine.

v6 is the next iteration of FieldDesk, so the React studies are the right skeleton, but they hold rehearsal state. The real screen reads `useLiveStore` / `useAppStore` and the engine-facing components that `Live.tsx` already wires: `ScripturesBrowser`, `SongsBrowser`, `MediaBrowser`, `ThemesEditor`, `Presentations`, `ScriptureCatches`, `LiveTranscript`, `MicPicker`, `MobileMenu`, QR, the dashboard, profile, settings and console views.

## Approach

Not a rewrite inside `Live.tsx`. A new screen beside it, swapped in through `LiveHost` the way `screens/Live` was swapped for `design/screens/Live` (the comment in `App.tsx` calls that import swap "the whole rollback"). Each phase lands in the real app, screenshot-checked at 1600 × 920 against the v6 HTML.

0. **Checkpoint.** The working tree has 326 changed files from earlier passes. Commit it as is so the migration diff reads on its own.
1. **Shell + Live view**, wired to the engine: top toolbar, Library (Verses + Schedule rail), Live monitor + transport, the dock (Ready · Matches · Schedule · Listening), the key model, masking. Sunday-critical, so first and alone.
2. **Schedule view** on the run-of-show store: order, import / save, references rail.
3. **Songs view.** 4. **Slides view.** 5. **Media view.** Each re-skins the engine-facing browser it replaces.
6. **Themes view + the wall**: inspector layout, Field Studies plates under `shared/`, output renderer.
7. **Dashboard · Settings · Mobile · Shortcuts behind the toolbar**, light mode, classic-control polish, the Profile and Console decision.
8. **Retire `design/screens/Live.tsx`** once a service has run on the new screen.

## Decisions needed before phase 1

- The orb: drop it for the Listening wave, or keep it somewhere.
- Profile: under Dashboard and Settings, or a toolbar slot. Console: settled
  2026-12-27 — the floating console was rebuilt in the s6 look
  (`studio6/StudioConsole.tsx`) and opens from a toolbar button; the in-app
  workspace console view keeps its green terminal look for now.
- Light mode: in phase 1 or phase 7.
- The big preview picture: v6 drops it for the Ready thumbnail + hold-Space peek. Confirm.
- Anything in v6 itself that should change before it is built.
