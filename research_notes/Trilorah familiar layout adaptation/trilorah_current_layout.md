# Trilorah's current main-window layout architecture (codebase map)

All sources are files in `C:\Users\Tomcs\development\trilorah2` at commit 9f72859 (main, clean tree). Links are repo-relative paths; `:N` is a line number. Line numbers in `src/design/screens/Live.tsx` are from the 5,748-line file as read on 2026-11-30.

## 1. What UI framework / renderer stack is used, and which Electron (Chromium) version?

### Takeaway
React 19.2 + Zustand 5 + Tailwind CSS 4 (via the Vite plugin) on Electron 39.2.7, built with Vite 7 and TypeScript 5.9. Styling is a mix of Tailwind utility classes, inline `style` objects carrying CSS custom properties, and plain per-feature `.css` files; there are no CSS modules and no docking/splitter library in the dependency list.

### Cited Findings
- `react` 19.2.3, `react-dom` 19.2.3, `zustand` 5.0.9, `motion` ^13.4.0 (animation), `electron-store` 11.0.2, `better-sqlite3` 12.5.0 are runtime dependencies — [package.json:37-61](../../package.json)
- `electron` 39.2.7, `tailwindcss` 4.1.18, `@tailwindcss/vite` 4.1.18, `vite` 7.3.0, `@vitejs/plugin-react` 5.1.2, `vite-plugin-electron` 0.29.0, `typescript` 5.9.3, `vitest` ^3.2.4 are dev dependencies — [package.json:62-82](../../package.json)
- No layout/dock/splitter package (e.g. react-resizable-panels, golden-layout, dockview, allotment, react-grid-layout, flexlayout) appears anywhere in dependencies or devDependencies — [package.json:37-82](../../package.json)
- Tailwind 4 is loaded CSS-first: `@import "tailwindcss";` plus an `@theme` block defining `--color-paper`, `--color-ink`, `--color-accent`, `--color-hairline`, `--color-surface`, fonts and radii — [src/index.css:1-36](../../src/index.css)
- The renderer entry imports `index.css`, `ui/tokens.css` and `design/sandbox.css`, forces `document.documentElement.dataset.theme = 'dark'`, and calls `trackDensity()` — [src/main.tsx:5-21](../../src/main.tsx)
- A token system of `--tri-*` custom properties exists with three density tiers selected by `[data-density='compact'|'comfortable'|'touch']` (e.g. `--tri-topbar-h` 41/46/53px, `--tri-gap` 4/4/5px, `--tri-rail-w: 20%`) — [src/ui/tokens.css:198,242,278,714-778](../../src/ui/tokens.css)
- Density tier is chosen from window width only: `<=1366` compact, `<1920` comfortable, else touch; written to `<html data-density>` on resize — [src/ui/density.ts:24-44](../../src/ui/density.ts)
- Modern CSS already in use in shipping layout code: CSS subgrid (`grid-rows-subgrid`), container query units (`100cqw`) with `containerType: 'inline-size'`, `@container` rules, and animated `grid-template-rows: 0fr -> 1fr` — [src/design/screens/Live.tsx:5592,5635,4462,4728-4729,5709-5715](../../src/design/screens/Live.tsx); [src/design/screens/stockSearch.css:37-59](../../src/design/screens/stockSearch.css)
- Several separate renderer entry points exist besides the main window: `console.main.tsx`, `design.main.tsx`, `sender.main.tsx`, `timerapp.main.tsx`, `empty-preview.main.tsx`, and `output.tsx` (953 lines, the projector output window) — file listing of [src/](../../src)
- Zustand stores (all small): `appStore` (88 lines), `liveStore` (88), `operatorRunStore` (23), `catchStore`, `notificationStore`, `scriptureFindStore`, `scriptureMemoryStore`, `songListeningStore`, `autoAdvanceStore`, `practiceStore`, `libraryNavigation` — [src/stores/](../../src/stores)

### Inferences
- Electron 39 bundles a Chromium 14x build (my recollection is Chromium 142; this is NOT stated in the codebase). In practice everything recent is available: subgrid, container queries, `:has()`, CSS nesting, View Transitions, anchor positioning, `grid-template-areas` animation. Since the app is single-engine, there is no cross-browser constraint on a CSS-grid-areas-based layout schema.
- Because the app already expresses layout with CSS custom properties on the root grid (`--tri-rail-w`, `--tri-topbar-h`, `--stage-scale`), a schema that writes variables / `grid-template-areas` fits the existing idiom better than introducing a docking library.

### Gaps
- The exact Chromium version of Electron 39.2.7 is not recorded in the repo; confirm against Electron's release notes if a specific CSS feature is in doubt.
- I did not inspect `vite.config.ts` beyond confirming the `react()` and `tailwindcss()` plugins (lines 34-37).

## 2. What are the top-level regions/panels of the main operator window, and where do they sit?

### Takeaway
The whole app is one screen: `App` -> `LiveHost` -> `LiveScreen`/`LiveBody` in a single 5,748-line file. In the default "operator" view it is a two-column layout: a left rail (about 20% width) holding transcript/catches on top and run-of-show underneath, and a right column holding a side-by-side PREVIEW | LIVE stage on top with a tabbed library browser (verses, themes, songs, slides, media) underneath. A thin header row spans the top.

### Cited Findings

Component chain
- `App` renders only `<LiveHost />` inside a `flex h-screen flex-col` wrapper; the old top row of tabs is removed and "Nothing switches tabs any more" — [src/App.tsx:156-177](../../src/App.tsx)
- `LiveHost` measures its box with a `ResizeObserver` and feeds `{w, h, tier, full: true}` to `ArtboardProvider`, then renders `LiveScreen`; the same screen is drawn at fixed sizes in a design sandbox — [src/screens/LiveHost.tsx:18-50](../../src/screens/LiveHost.tsx)
- `LiveScreen` (4760) -> `RunDragBridge` (4783) -> `LiveBody` (4807) which holds all layout JSX — [src/design/screens/Live.tsx:4760-4807](../../src/design/screens/Live.tsx)
- The previous UI still exists as legacy files (`src/screens/Live.tsx` 1,024 lines, `Bible.tsx`, `Songs.tsx`, `Schedule.tsx`, `Themes.tsx`, `Settings.tsx`, etc.); the product map says "The design directory contains the active desktop UI. Legacy route registry entries are not authoritative." — [docs/product-guide/product-map.json (entrypoints.note)](../../docs/product-guide/product-map.json); [src/App.tsx:9-11](../../src/App.tsx)

Regions (operator view), with position
| Region | Component / file:line | Position on screen |
|---|---|---|
| View switcher (operator / dashboard / profile / settings / console) | `ViewTabs` — Live.tsx:3237, rendered 5518-5523; list `VIEWS` at 573 | Header row, left cell (above the rail, same width as rail) |
| Header controls: status orb + suggested actions, notification centre, phone/mobile menu, clock, product guide button | `OrbActions`, `NotificationCenter`/`StatusOrb` (2852), `MobileMenu`, `DigitalClockBento` (3450), `ProductGuide` — rendered 5524-5539 | Header row, right cell (above the stage) |
| Left rail container (resizable split) | `OperatorRail` — [src/design/screens/OperatorRail.tsx:18-142](../../src/design/screens/OperatorRail.tsx), used at Live.tsx:5595-5633 | Left column, full height below header |
| Transcript / caught verses card + catch actions | `CatchesTranscript` (2801) or `CatchPeek`, `CatchActions` (2786) — passed as `transcript` prop at 5612-5631 | Left rail, TOP half |
| Listening control | `ListeningSign` (3608) — passed as `listen` prop at 5632 | Left rail, top of the lower half, above the run |
| Run of show (service schedule) | `RunOfService` inside `Panel title="run of show (N)"` — 5598-5610; implementation in [src/design/screens/run.tsx](../../src/design/screens/run.tsx) and [src/design/screens/run/RunRail.tsx](../../src/design/screens/run/RunRail.tsx) (539 lines) | Left rail, BOTTOM half |
| Stage: PREVIEW box | `Stage` (4171) -> first `StageBox label="preview"` at 4481 (includes `PreviewScreenPicker`, `MicPicker`) | Right column, top row, LEFT half |
| Stage: LIVE box | second `StageBox label="live"` at 4595 | Right column, top row, RIGHT half |
| Stage/library divider | `.stage-resizer` button — 4666-4699 | Horizontal handle between stage and library |
| Library tab strip | `LibraryTabs` (260); `TABS` = verses, themes, songs, slides, media at 197-203 | Right column, bottom, a narrow VERTICAL column at the left edge of the browser |
| Library browser panel | `Panel` at 5665-5694 switching `ScripturesBrowser` (1509), `ThemesEditor` (611), `SongsBrowser` (2252), `SlidesBrowser`, `MediaBrowser` (933) | Right column, bottom, fills remaining width |
| Transcript strip (conditional) | `LiveTranscript` in `.tri-strip-rise` — 5706-5733 | Foot of the right column only; appears only when a catch has taken over the rail's transcript card |
| Overlays | `AutoAdvance`, `CatchSignals` — 5743-5744 | Outside the grid |

- The code comment fixes the two-column arrangement as an owner decision: "Two columns, per the owner's drawing... The drawing is the spec" — [src/design/screens/Live.tsx:5483-5494](../../src/design/screens/Live.tsx)
- Preview and live halves are "equal by construction (basis-1/2 on both)" — [src/design/screens/Live.tsx:4475-4480](../../src/design/screens/Live.tsx)
- Library tabs were deliberately placed "down the left of the browser rather than across the top" to save height — [src/design/screens/Live.tsx:205-211](../../src/design/screens/Live.tsx)
- Transcript strip sits "Under the right-hand column only: the owner does not want it under the rail" — [src/design/screens/Live.tsx:5697-5705](../../src/design/screens/Live.tsx)
- Non-operator views replace both columns with one full-width area (`col-span-2 row-span-3`): `DashboardBento`, `ProfileView`, `SettingsSurface` (own nine-page rail), `ConsoleView` — [src/design/screens/Live.tsx:5541-5565](../../src/design/screens/Live.tsx)
- There is no separate inspector panel and no standalone slide-grid region; themes editing and slide lists live inside the library browser tabs, and the run rail has its own grid/list toggle — [src/design/screens/Live.tsx:5671-5693](../../src/design/screens/Live.tsx); [src/design/screens/run/RunRail.tsx:394-400](../../src/design/screens/run/RunRail.tsx)
- The main BrowserWindow uses the default OS frame (no `frame: false`), opens at min(1400, workArea) x min(900, workArea) centred on the display under the cursor; no minWidth/minHeight set — [electron/main.ts:2205-2226](../../electron/main.ts)
- Other windows: projector output windows (frameless, `output.html`) at main.ts:2153-2185; a floating always-on-top console window (400x780, frameless) at 525-545; a sender window at 2257; a design sandbox window at 2342 — [electron/main.ts](../../electron/main.ts)

ASCII of the operator view (derived from the JSX above):
```
+-----------+-------------------------------------------------+
| ViewTabs  | orb/actions            mobile  clock  guide     |  header row (--tri-topbar-h)
+-----------+------------------------+------------------------+
| transcript|        PREVIEW         |          LIVE          |  stage row (auto, 16:9 driven)
| / catches |                        |                        |
+-----------+------------------------+------------------------+
| listen    |tabs| library browser (verses/themes/songs/      |  browser row (1fr, floor ~190px)
| run of    |    |  slides/media)                             |
| show      |    +--------------------------------------------+
|           |    | (transcript strip, conditional)            |
+-----------+----+--------------------------------------------+
  rail = clamp(160px, 20%, 300px)
```

### Inferences
- The identifiable re-arrangeable units are roughly eight: view switcher, header controls, transcript/catches, listen control, run of show, preview, live, library (tab strip + browser). They are already separate React components or are passed as named slot props (`run`, `transcript`, `listen` on `OperatorRail`), which is a head start for slot-based placement.
- The competitor layouts differ mainly on (a) schedule left vs. right, (b) preview/live side-by-side on top vs. stacked on the right, (c) library at bottom vs. left. Trilorah's current arrangement is closest to EasyWorship's (schedule left, preview+live top, library bottom); that comparison is my inference, not a codebase fact.

### Gaps
- `SlidesBrowser` definition line was not located in my grep (it is used at Live.tsx:5681; it may be imported from `presentations.tsx`).
- I did not read `Stage` (4171-4712) in full; the exact contents of each StageBox's control row (go live, clear, black, slide pager) are not enumerated here.
- `DashboardBento` tiles (`src/design/screens/dashboard/*`, about 20 tiles) were listed but not read.

## 3. How is the layout composed, and is any layout state already persisted?

### Takeaway
Layout is hardcoded JSX with CSS Grid (plus subgrid) and flex, sized by CSS custom properties set inline on the root grid. There are two hand-rolled resizers (rail split, stage height) and neither persists; active view and library tab are plain `useState`. Only the run rail's grid/list choice and some content-level items are persisted, in `localStorage`.

### Cited Findings
- Root operator grid is inline-styled: `gridTemplateColumns: 'var(--tri-rail-w) minmax(0, 1fr)'`, `gridTemplateRows: 'var(--tri-topbar-h) minmax(0, auto) minmax(BROWSER_FLOOR, 1fr) auto'`, with `--tri-rail-w: clamp(160px, 20%, 300px)`, `--tri-gap: 5px` — [src/design/screens/Live.tsx:5495-5516](../../src/design/screens/Live.tsx)
- Responsive behaviour is class toggles computed in JS from the measured artboard: `operator-compact` (h<650 or w<1100), `operator-short` (h<=560), `operator-tight` (h<=460), and `--stage-control-rows` 2 when w<1200 — [src/design/screens/Live.tsx:5501-5512](../../src/design/screens/Live.tsx)
- Both columns span rows and use subgrid so "the rail's lower panel and the browser have to keep starting on the same line" — a cross-column alignment constraint baked into the grid — [src/design/screens/Live.tsx:5567-5594](../../src/design/screens/Live.tsx)
- Stage height is computed purely in CSS from its own width (16:9): `STAGE_HEIGHT = calc(((100cqw - gap)/2 - 2*gap) * 9/16 * var(--stage-scale) + ...)`; the formula assumes exactly two equal side-by-side pictures — [src/design/screens/Live.tsx:4726-4729](../../src/design/screens/Live.tsx)
- An invisible `StageSizer` holds the stage row open at natural size so the rail's split line does not move when the library is raised — [src/design/screens/Live.tsx:4731-4749](../../src/design/screens/Live.tsx)
- Stage resizer: `const [stageScale, setStageScale] = useState(STAGE_SCALE_MIN)` with range 0.55 to 1; press toggles, drag sets any value; state is component-local, not saved — [src/design/screens/Live.tsx:4392-4400,4713-4715,4666-4699](../../src/design/screens/Live.tsx)
- Rail resizer: `OperatorRail` keeps `share` (motion value) and `settled` (`useState(.5)`), writes `gridTemplateRows` directly to the DOM during drag, has spring release, keyboard support (arrows/Home/End), ARIA separator (20-80%); nothing is written to storage — [src/design/screens/OperatorRail.tsx:15-71,81-130](../../src/design/screens/OperatorRail.tsx); helpers in [src/lib/elasticRail.ts](../../src/lib/elasticRail.ts)
- The rail WIDTH (column split between rail and right column) has no resizer; it is the fixed clamp above — [src/design/screens/Live.tsx:5509,5513](../../src/design/screens/Live.tsx)
- Active view and library tab are local state: `useState<ViewMode>('operator')` at 5162, `useState(0)` for `tab` at 4811 — [src/design/screens/Live.tsx:4811,5162](../../src/design/screens/Live.tsx)
- Run rail layout (grid vs list) IS persisted: `localStorage` key `trilorah_run_layout` — [src/design/screens/run/RunRail.tsx:394-400](../../src/design/screens/run/RunRail.tsx)
- Other renderer `localStorage` keys (content/prefs, not layout): `trilorah_theme_layout` (slide theme, despite the name), `trilorah_theme_display`, `trilorah_custom_presentation_decks` — [src/lib/triClient.ts:15-19](../../src/lib/triClient.ts); `trilorah.aurora` (app accent glow) — [src/ui/aurora.ts:3](../../src/ui/aurora.ts), [src/design/screens/Settings.tsx:259,378](../../src/design/screens/Settings.tsx); media folders and library — [src/design/screens/mediaFolders.ts:48-56](../../src/design/screens/mediaFolders.ts), [src/design/screens/mediaLibrary.ts:66-91](../../src/design/screens/mediaLibrary.ts); output/transcript picker choices — [src/design/screens/dashboard/OutputsTile.tsx:45-53](../../src/design/screens/dashboard/OutputsTile.tsx), [src/design/screens/transcript/LiveTranscript.tsx:30-38](../../src/design/screens/transcript/LiveTranscript.tsx)
- The run of show uses a dual-write pattern that a layout preset could copy: fast `localStorage` (`RUN_KEY`) plus durable `window.api.setSetting('operatorRunV1', run)` into electron-store, with save-error notifications — [src/stores/operatorRunStore.ts:8-15](../../src/stores/operatorRunStore.ts)
- Main window bounds are not persisted (recomputed and centred each launch); the console window's bounds ARE persisted via `setSetting('consoleWindowBounds', w.getBounds())` — [electron/main.ts:2205-2213,525-549](../../electron/main.ts); [electron/data/settings.ts:198](../../electron/data/settings.ts)
- Guide/automation hooks are attached to regions by attribute, independent of position: `data-guide-area="operator"`, `data-guide="run"`, `data-guide="rail-resizer"`, `data-guide="stage-resizer"`, `data-library-workspace`, `data-drop-segment` — [src/design/screens/Live.tsx:5497,5598,5635,4668](../../src/design/screens/Live.tsx); [src/design/screens/OperatorRail.tsx:82](../../src/design/screens/OperatorRail.tsx)

### Inferences
- Difficulty drivers for a schema-driven layout, in order: (1) `LiveBody` is one very large component in a 5.7k-line file whose regions share closures (`say`, `projector`, `previewTheme`, `setTab`, `setView`), so regions must first be lifted into self-contained components or a context; (2) the stage's height formula and `StageSizer` assume preview and live are side-by-side in one row above the library; a stacked preview-over-live arrangement (ProPresenter/OpenLP style) needs a different sizing rule; (3) the subgrid row-alignment between rail and right column is specific to this arrangement; (4) density/compact class thresholds are tuned to this arrangement.
- Easier parts: there is no third-party layout library to fight; the root grid is already driven by inline CSS variables, so swapping `grid-template-columns/areas` per preset is mechanically simple; mirroring the rail left/right is nearly a one-line change (column order) apart from the header's two cells; drag-and-drop targets and the product guide locate regions by `data-*` attributes rather than by position.
- Persisting pane sizes would be new work but small: two numbers (`stageScale`, rail `share`) plus a preset id, saved with the existing `setSetting` IPC.

### Gaps
- I did not read [src/design/screens/liveHeader.css](../../src/design/screens/liveHeader.css) (stage-resizer and header rules, ~390+ lines) or [src/design/screens/operatorRail.css](../../src/design/screens/operatorRail.css) in full; there may be position-dependent selectors (e.g. `.operator-compact` rules) that assume the current arrangement.
- I did not verify how [src/design/screens/drag.tsx](../../src/design/screens/drag.tsx) (946 lines, drag layer between library, run and stage) computes drop targets; it likely uses live element bounds, but that is unconfirmed.
- Whether the product guide's cursor choreography (product map: "Registered tab/control clicks with live bounds") has any hardcoded positions was not checked.

## 4. Is there an existing concept of workspaces, presets, themes, or per-user settings a "layout preset" could plug into?

### Takeaway
There is no workspace/layout-preset concept for the operator UI. There IS a general key-value settings store (electron-store, exposed over `get-settings` / `get-setting` / `set-setting` IPC and mirrored in `appStore.settings`), a Settings view with an "Appearance" page, and "themes"/"looks" that apply to projected slides rather than to the app layout.

### Cited Findings
- Settings persist in `electron-store` with a typed `defaults` object (about 300 lines of keys); accessors `getAllSettings`, `getSetting`, `setSetting` — [electron/data/settings.ts:1-12,262-309](../../electron/data/settings.ts)
- IPC: `ipcMain.handle('get-settings')`, `'get-setting'`, `'set-setting'` — [electron/main.ts:3703-3704,3767-3773](../../electron/main.ts); the renderer loads them once at start into `appStore` via `api.getSettings()` — [src/App.tsx:120-121](../../src/App.tsx)
- Existing UI-appearance-type keys: `accentId: 'green'` (settings.ts:106), `consoleWindowBounds` (198); slide-look keys such as `textTransition`, `defaultFontFamily`, `looks: Look[]` (named looks a song can use) — [electron/data/settings.ts:25-40,106,198](../../electron/data/settings.ts)
- Settings pages (ids used for navigation): S-10a Church, S-10b Audio & speech, S-10c Language, S-10d Preacher AI, S-10f Displays & output, S-10g Appearance, S-10k API keys, S-10l Account & cloud, S-10n Projector text, S-10m Privacy & data — [src/design/screens/Settings.tsx:62-213](../../src/design/screens/Settings.tsx)
- The Appearance page currently hosts `GradientLab` and the `appAurora` choice (stored in localStorage `trilorah.aurora`) — [src/design/screens/Settings.tsx:259,378,400](../../src/design/screens/Settings.tsx)
- "Themes" in the UI means projector slide themes (`ThemesEditor`, `previewTheme`/`liveTheme`, `DEFAULT_THEME`), not app chrome — [src/design/screens/Live.tsx:611,4818-4826,5671-5677](../../src/design/screens/Live.tsx)
- The app theme is fixed: `dataset.theme = 'dark'` — [src/main.tsx:20](../../src/main.tsx); the UI inventory lists dark mode as foundation item F-02 "provisional" and density modes as F-05 — [design/UI-INVENTORY.md:24-27](../../design/UI-INVENTORY.md)
- "Views" (`operator`, `dashboard`, `profile`, `settings`, `console`) are the nearest thing to workspaces but are distinct screens, not arrangements of the same panels — [src/design/screens/Live.tsx:573-582,5541-5565](../../src/design/screens/Live.tsx)
- A design sandbox draws the same screen on named artboards (fixed sizes with a density tier) through `ArtboardProvider`/`useArtboard`, so layout variants can be previewed at multiple window sizes without running the engine — [src/screens/LiveHost.tsx:6-17](../../src/screens/LiveHost.tsx); [src/design/screens/artboard.tsx](../../src/design/screens/artboard.tsx); `npm run design` — [package.json:11](../../package.json)
- Cloud sync and device sessions exist (`electron/cloud/cloudSync.ts`, `deviceSession.ts`, Supabase client) — file listing of [electron/cloud/](../../electron/cloud)

### Inferences
- The lowest-friction plug-in point is a new settings key (e.g. `operatorLayout: { preset, railSide, stageScale, railShare }`) in `electron/data/settings.ts` defaults, read through `appStore.settings`, with a control on the S-10g Appearance page. Settings are per-install (per machine), not per operator/user profile.
- The `.tri` package format already carries "looks" between machines (commit 091ae45 message: "looks that travel in a .tri"); a layout preset could travel the same way, but that would be a design choice, not something present today.

### Gaps
- Whether any settings sync to the cloud account (so a layout could follow a user between PCs) was not checked in `electron/cloud/cloudSync.ts`.
- Preacher "profiles" exist (`activePreacherId`, `listPreacherProfiles`) but are about the preacher's speech, not the operator's UI; I found no operator/user profile concept, though I did not search exhaustively.

## 5. What import/detection code already knows about other apps?

### Takeaway
A library finder (`electron/importers/finder.ts`) scans fixed, per-app folders for seven apps and returns a typed `FoundLibrary[]` with an `app` field (`'easyworship' | 'openlp' | 'propresenter' | 'mediashout' | 'videopsalm' | 'songbeamer' | 'opensong'`). It is surfaced in the run rail's import dialog via the `tri-find-foreign` IPC. Separately, the controller subsystem can list running apps and has per-app targets. Neither currently records "the app this church came from" as a setting.

### Cited Findings
- `FoundApp` union type and `FoundLibrary` interface (id, app, name, location, summary, files, media) — [shared/foreignImport.ts:30-31](../../shared/foreignImport.ts)
- `knownRoots()` lists the folders checked per app: EasyWorship `C:\Users\Public\Documents\Softouch\EasyWorship` and `Documents\Softouch\EasyWorship` (Windows only); OpenLP `%AppData%\openlp\data\songs` (Win), `~/Library/Application Support/openlp/data/songs` (mac), `~/.local/share/openlp/songs` (Linux); ProPresenter `Documents\ProPresenter` plus `%ProgramData%` and `%AppData%\RenewedVision\ProPresenter`; MediaShout `Documents\MediaShout 7`, `Documents\MediaShout`, `%AppData%\MediaShout` (Windows only); VideoPsalm, SongBeamer, OpenSong under Documents — [electron/importers/finder.ts:43-60](../../electron/importers/finder.ts)
- `scanLibraries()` detection rules: EasyWorship = a profile folder containing `v6.1\Databases\Data\Songs.db` and `SongWords.db` (plus media in `Resources\Images|Videos`); OpenLP = `songs.sqlite`; ProPresenter = any `.pro/.pro6/.pro6x/.proplaylist/.probundle` up to depth 6; MediaShout = any `.ssc/.sc7/.ssc7/.db/.sqlite` up to depth 4; it returns a plain-words summary such as "223 songs, 48 pictures and videos" — [electron/importers/finder.ts:92-147](../../electron/importers/finder.ts)
- Header comment states the locations "were checked on a PC with the apps installed (2026-11-29)" and that "Nothing is read beyond a song count and file names; nothing is changed" — [electron/importers/finder.ts:1-19](../../electron/importers/finder.ts)
- Per-format importers: `easyworship.ts` (142 lines), `openlp.ts` (118), `propresenter.ts` (156), `generic.ts` (300), `text.ts` (180), `archive.ts`, orchestrated by `foreignImport.ts` (437) — [electron/importers/](../../electron/importers)
- Renderer exposure: `triFindForeign`, `triInspectForeign`, `triInspectForeignPaths`, `triAnswerForeign` — [electron/preload.ts:41-44](../../electron/preload.ts)
- The only UI caller: the import dialog's "find on this computer" button, which holds results in component state (`useState<FoundLibrary[] | null>`) and offers "review and import" per library with a guide id `tri-import-found-${library.app}` — [src/design/screens/run/TriPackageActions.tsx:218-229,339-347](../../src/design/screens/run/TriPackageActions.tsx)
- Second signal, running apps: `controller-apps` IPC lists top-level windows of other apps (name, bundle/exe, pid) through the inspector — [electron/main.ts:4916-4922](../../electron/main.ts); [electron/preload.ts:441](../../electron/preload.ts)
- Third signal, live APIs: ProPresenter discovery knocks on local ports with `GET /version`; OpenLP Remote API on port 4316; settings keys `proPresenterApiHost/Port`, `openLpApiHost/Port` — [controller/README.md (propresenter/, openlp/ sections)](../../controller/README.md); [controller/propresenter/discover.ts](../../controller/propresenter/discover.ts); [electron/data/settings.ts:58-64](../../electron/data/settings.ts)
- Shipped control recipes name further apps and exact builds, e.g. `{"id": "EasyWorship.exe", "name": "EasyWorship", "version": "7.4.2.12"}`; recipes exist for easyworship, mediashout, pewbeam, presenter, proclaim, zionworx — [controller/recipes/shipped/easyworship.json](../../controller/recipes/shipped/easyworship.json); [controller/recipes/shipped/](../../controller/recipes/shipped)
- A design/plan document for the import feature exists at repo root — [FOREIGN-IMPORT.md](../../FOREIGN-IMPORT.md)

### Inferences
- "We know which app you came from" can be derived today from `scanLibraries()` output (`library.app`) at the moment the user presses "find on this computer", or at import time. Persisting it is new: add a setting (e.g. `cameFromApp`) written when a found library is imported, then offer the matching layout preset.
- The finder is a pure function of injected roots (`knownRoots(env, home, platform)` -> `scanLibraries(roots, countSongs)`), so calling it at first run to pre-select a layout is cheap and already testable.
- EasyWorship and MediaShout detection is Windows-only; ProPresenter and OpenLP are covered on macOS too.

### Gaps
- I did not read the `tri-find-foreign` handler in `electron/main.ts`, so I cannot confirm whether it stores anything; no `cameFrom`-style key appeared in the settings defaults I read (first 80 lines plus greps), but the full 309-line defaults object was not read end to end.
- I did not read `foreignImport.ts` to see whether a file picked by hand (not via the finder) is classified by source app.
- No evidence was found of first-run onboarding that asks "which software do you use now"; `docs/content-launch/onboarding/` exists but was not opened.

## 6. Is there native / Windows code already (HWND, native addons, PowerShell, UI Automation)?

### Takeaway
Yes, substantial: a 968-line PowerShell UI Automation driver for Windows and a 674-line Swift accessibility twin for macOS, wrapped by a TypeScript recipe runner, used to operate other presentation apps. It reads other apps' UI trees (names, roles, window classes, positions) and can post window messages directly to controls. Native Node addons in use are for data/audio, not windowing.

### Cited Findings
- `controller/windows/trilorah-inspect.ps1` (968 lines): commands `check`, `apps`, `see <app> [--depth N]`, `find`, `press`, `type`, `menu`, `focus`, `key`, `watch`, plus a long-lived `serve` mode over stdin JSON lines; selectors `name:`, `role:`, `id:`, `path:`, `class:`, `within:`, `which:leftmost|rightmost|topmost|bottommost` — [controller/windows/trilorah-inspect.ps1:1-37](../../controller/windows/trilorah-inspect.ps1); [controller/README.md](../../controller/README.md)
- It is DPI-aware and uses UI Automation shipped with Windows 10/11 and PowerShell 5.1 "so a church installs nothing"; apps running as administrator are invisible to it (UIPI) — [controller/README.md (windows/ section)](../../controller/README.md); [controller/windows/trilorah-inspect.ps1:6-9](../../controller/windows/trilorah-inspect.ps1)
- "The message door": `press --action message` / `type --message` post clicks/keys to a control's own window handle without moving the pointer or focusing the app; works because every EasyWorship (Delphi) control is its own window — [controller/README.md (message door paragraph)](../../controller/README.md)
- macOS twin: `controller/macos/inspect.swift` (674 lines) built to `bin/trilorah-inspect` by `scripts/build-inspect.sh` — [controller/macos/inspect.swift](../../controller/macos/inspect.swift); [scripts/build-inspect.sh](../../scripts/build-inspect.sh)
- TypeScript side: `controller/recipes/inspect.ts` (264 lines, spawns and supervises the inspector server), `runner.ts` (190), `schema.ts` (228), `teach.ts` (160), `targets.ts` (144), `store.ts` (68), `host.ts` (185) — [controller/recipes/](../../controller/recipes)
- Recipes record real window-class names of competitor UI regions, e.g. EasyWorship `TsdImageButton` "Scriptures"/"Songs" tabs, `TFrame_SearchLocateBar`, `TFrame_LivePreview`, `TsdSpeedButton` "Go Live"/"Clear" — [controller/recipes/shipped/easyworship.json](../../controller/recipes/shipped/easyworship.json)
- IPC surface for it: `controller-apps`, `controller-check`, `controller-watch`, `controller-watch-cancel`, `controller-recipes`, `controller-save-recipe` — [electron/preload.ts:440-451](../../electron/preload.ts); [electron/main.ts:4916-4932](../../electron/main.ts)
- Native Node addons present: `better-sqlite3` (rebuilt with `electron-rebuild`), `onnxruntime-node`, `grandi` (NDI), `whisper-node` — [package.json:20,42,46,55,57](../../package.json)
- Trilorah's own window placement code: `electron/output/moveWindow.ts` (26 lines) for moving output windows between displays — [electron/output/moveWindow.ts](../../electron/output/moveWindow.ts)
- Other `spawn`/`execFile` users: ASR (`deepgram.ts`, `offlineRuntime.ts`, `whisperLocal.ts`), `media/mediaImport.ts`, `media/pptxConverter.ts`, `controller/propresenter/discover.ts` — grep over `electron/`, `controller/`
- Engineering plan for this subsystem — [docs/engineering/TRILORAH-APP-CONTROL-PLAN.md](../../docs/engineering/TRILORAH-APP-CONTROL-PLAN.md)

### Inferences
- The inspector's `see <app> --depth N` already returns another app's UI tree with element positions. That is a ready-made mechanism to measure where a user's EasyWorship/MediaShout panels actually sit (schedule left or right, preview/live arrangement) on their own machine, should "detect their arrangement" ever be wanted rather than shipping static per-app presets.
- No HWND-embedding or window-reparenting of other apps exists; all native interaction is observe/press/type from outside.

### Gaps
- I did not read the PowerShell script past its header, so whether `see` output includes bounding rectangles for every element (versus only on request) is unconfirmed; the README's mention of `which:leftmost|…` and DPI-aware clicking implies positions are read.
- No C/C++/Rust native addon of the project's own was found (`node-gyp`, `koffi`, `ffi-napi` greps returned nothing in source), but I did not search `build/` or packaged resources.

## 7. Which docs describe the product map or UI?

### Takeaway
There is a numbered UI inventory, a machine-readable product map, a UI review checklist skill, and brand/tone docs. The product map itself warns it can be stale (reviewed 2026-10-18 at package version 0.4.11; the app is now 0.4.18).

### Cited Findings
- `design/UI-INVENTORY.md` (490 lines): numbered foundations F-01..F-15, primitives C-xx, screens S-xx with states; note it describes "10 tabs" and a light palette, which predates the current single-screen dark UI — [design/UI-INVENTORY.md:1-27](../../design/UI-INVENTORY.md)
- `docs/product-guide/product-map.json`: schemaVersion 1, reviewedOn 2026-10-18, packageVersion 0.4.11, entrypoints `src/App.tsx`, `src/screens/LiveHost.tsx`, `src/design/screens/Live.tsx`; task families with ids such as `audio.choose-input`, `media.import-preview-local`, `navigation.open-library`, `outputs.assign`, `remote.pair`; statuses `wired` / `partial` / `unverified` — [docs/product-guide/product-map.json](../../docs/product-guide/product-map.json)
- Other product-guide files: `README.md`, `MESSENGER-PLAN.md`, `offline-bibles-ui-review.md`, `source-snapshot.json` — [docs/product-guide/](../../docs/product-guide)
- Project instructions require: reading `.agents/product-marketing.md` for audience/positioning before reader-facing copy; treating articles and the product map as "starting points, not proof of current behaviour"; updating help/brief/product-map when behaviour changes; and running the UI Design Checklist before the final push — [AGENTS.md](../../AGENTS.md)
- UI review checklist skill — [.agents/skills/sn-ui-checklist/SKILL.md](../../.agents/skills/sn-ui-checklist/SKILL.md)
- Audience/positioning — [.agents/product-marketing.md](../../.agents/product-marketing.md); tone — [docs/content-launch/TONE.md](../../docs/content-launch/TONE.md); website briefs — [docs/content-launch/WEBSITE-WRITING.md](../../docs/content-launch/WEBSITE-WRITING.md)
- Engineering docs: `docs/engineering/TRILORAH-APP-CONTROL-PLAN.md`, `docs/engineering/GLASS-BLOCK-STUDY.md` — [docs/engineering/](../../docs/engineering)
- Root-level planning docs relevant to migration: `FOREIGN-IMPORT.md`, `BUILD-MAP.md`, `CHURCH_PRESENTATION_FEATURES_PLAN.md`, `IDEAS-BACKLOG.md`, `TRI-FORMAT-RESEARCH.md` — repo root listing
- `docs/content-launch/future-features/` (17 files) and `docs/content-launch/onboarding/` exist — [docs/content-launch/](../../docs/content-launch)
- Design-review screenshots of the import flow: `artifacts/foreign-import/choose-source.png`, `review.png`, `question.png`, `imported.png`, `failure.png` — [artifacts/foreign-import/](../../artifacts/foreign-import)

### Inferences
- A layout-preset feature would trigger the AGENTS.md obligations: a product-map entry, help/brief updates, and the UI checklist review; any public claim like "looks like EasyWorship" should be checked against `.agents/product-marketing.md` and the legal notes (`docs/legal/`) since it names competitor products.

### Gaps
- I did not open `.agents/product-marketing.md`, `sn-ui-checklist/SKILL.md`, `BUILD-MAP.md`, `IDEAS-BACKLOG.md`, `CHURCH_PRESENTATION_FEATURES_PLAN.md` or `docs/content-launch/future-features/*`; any of them may already mention familiar-layout or migration-comfort ideas. A grep for "layout" / "familiar" / "EasyWorship" across those files would settle it.
- `design/UI-INVENTORY.md` was read only to line 60; its screen list (S-01..S-11) beyond what `AppShell.tsx` references was not reviewed.
