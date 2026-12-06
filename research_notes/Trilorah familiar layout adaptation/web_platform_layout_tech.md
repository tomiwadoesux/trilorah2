# Web-platform and front-end advances for a schema-driven, re-arrangeable Electron app shell (state: 30 Nov 2026)

Verification legend used throughout:
- **[V]** = confirmed against the cited page during this research session (Nov 2026).
- **[M]** = from the researcher's prior knowledge (training data to mid-2026); the cited URL is the canonical primary source but was NOT re-fetched this session. Treat version numbers as high-confidence but re-check before publishing.
- **[U]** = unverified / conflicting; do not state as fact.

Runtime baseline that makes everything below concrete: current stable Electron is **45 (Chromium M156, released 20 Oct 2026)**; supported lines are 43 (M150), 44 (M152), 45 (M156) [V]. Every CSS/DOM feature below that shipped in Chromium <= 150 is available on all supported Electron lines.

---

## 1. CSS / HTML / JS platform features: what shipped, in which Chromium, and why it matters for a re-arrangeable shell

### Takeaway
By Chromium 147+ (Electron 42+) the platform natively covers the three hard parts of a re-arrangeable shell: (1) moving a live panel in the DOM without resetting it (`moveBefore()`, Chrome 133), (2) animating panels between two arrangements independently and concurrently (element-scoped view transitions, Chrome 147, plus nested groups), and (3) letting each panel restyle itself for whatever slot it lands in (container size/style/scroll-state queries, subgrid, anchor positioning). Because Electron pins Chromium, Baseline status is irrelevant to shipping; all of these can be used unconditionally once the Electron major is high enough.

### Cited Findings

**A. Moving panels without losing state**
- `Element.moveBefore(movedNode, referenceNode)` moves a node without remove+reinsert, preserving: CSS animation/transition state, `<iframe>` loading state, `:focus`/`:active`, fullscreen state, popover open state, and `<dialog>` modal state. [V] — [MDN: Element.moveBefore()](https://developer.mozilla.org/en-US/docs/Web/API/Element/moveBefore)
- MDN explicitly notes `<video>`/`<audio>` play state is NOT in the list because media elements already keep play state across any remove/reinsert; the big win is iframes (MDN's demo: a YouTube embed keeps playing with `moveBefore()` but resets with `insertBefore()`/`prepend()`). [V] — [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Element/moveBefore)
- Constraints: same document only; cannot move between connected and disconnected trees; throws `HierarchyRequestError` in those cases (MDN recommends try/catch falling back to `insertBefore`). Custom elements get `connectedMoveCallback()` instead of disconnected/connected callbacks. MutationObserver still records a remove + add. [V] — [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Element/moveBefore)
- MDN lists `moveBefore()` as "Limited availability" (not Baseline) as of this session. [V] — [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Element/moveBefore)
- Shipped in Chrome 133 (Feb 2025). [M] — [Chrome for Developers: Preserve state during DOM mutations with moveBefore()](https://developer.chrome.com/blog/movebefore-api)

**B. Animating between arrangements**
- Same-document View Transitions (`document.startViewTransition()`): Chrome 111 (Mar 2023). [M] — [Chrome for Developers: Same-document view transitions](https://developer.chrome.com/docs/web-platform/view-transitions/same-document)
- `view-transition-class` and transition types (`:active-view-transition-type()`): Chrome 125; cross-document view transitions (`@view-transition { navigation: auto }`): Chrome 126. [M] — [Chrome for Developers: View transitions update I/O 2024](https://developer.chrome.com/blog/view-transitions-update-io24)
- `view-transition-name: match-element` (auto-generates a unique name per element, removing the need to hand-name every panel): Chrome 137. [M] — [Chrome for Developers: View transitions in 2025](https://developer.chrome.com/blog/view-transitions-in-2025)
- Nested view transition groups (`view-transition-group`, `::view-transition-group-children()`), which keep clipping and 3D/overflow hierarchy during a transition: Chrome 140. [M] — [Chrome for Developers: View transitions in 2025](https://developer.chrome.com/blog/view-transitions-in-2025)
- **Element-scoped view transitions** (`Element.startViewTransition()`) shipped to Stable in **Chrome 147** (Chrome blog post dated 27 Mar 2026); available for testing behind the Experimental Web Platform features flag from Chrome 140. [V] — [Chrome for Developers: Chrome 147 enables concurrent and nested view transitions with element-scoped view transitions](https://developer.chrome.com/blog/element-scoped-view-transitions)
- Scoped transitions can run concurrently (several subtrees at once) and nested (an outer transition swapping two lists while inner per-item transitions still run); the rest of the page stays interactive while they run; they fix layering problems with `position: fixed` content. [V] — [same](https://developer.chrome.com/blog/element-scoped-view-transitions)
- Defaults in 147: scope root participates in the transition; nested pseudo-elements are auto-contained via nested groups; `::view-transition-group-children()` clips when the scope root clips overflow; the browser auto-applies `contain: layout` and `view-transition-scope: all` on the scope root during the transition. [V] — [same](https://developer.chrome.com/blog/element-scoped-view-transitions)
- Interop 2026 (published 12 Feb 2026) keeps View Transitions as a focus area: same-document improvements, `blocking="render"`, `<link rel="expect">`, `:active-view-transition-type()`, cross-document transitions. [V] — [web.dev: Interop 2026](https://web.dev/blog/interop-2026)
- `@starting-style` and `transition-behavior: allow-discrete` (entry/exit animation to and from `display: none` / top layer): Chrome 117; Baseline newly available Aug 2024. [M] — [Chrome for Developers: Four new CSS features for smooth entry and exit animations](https://developer.chrome.com/blog/entry-exit-animations)
- `interpolate-size: allow-keywords` and `calc-size()` (animate to/from `auto`, `min-content`, `fit-content`): Chrome 129; Chromium-only as of mid-2026. [M] — [Chrome for Developers: Animate to height: auto](https://developer.chrome.com/docs/css-ui/animate-to-height-auto)
- `grid-template-columns` / `grid-template-rows` are interpolable (track sizes animate when track counts match): Chrome 107. `grid-template-areas` itself is a discrete (non-interpolable) property. [M] — [web.dev: CSS animated grid layouts](https://web.dev/articles/css-animated-grid-layouts); [MDN: grid-template-areas](https://developer.mozilla.org/en-US/docs/Web/CSS/grid-template-areas)
- Scroll-driven animations (`animation-timeline: scroll()/view()`): Chrome 115; still an Interop 2026 focus area because cross-browser support is incomplete. [M for version] — [Chrome for Developers: Scroll-driven animations](https://developer.chrome.com/docs/css-ui/scroll-driven-animations); [V for Interop] — [web.dev: Interop 2026](https://web.dev/blog/interop-2026)

**C. Panels that adapt to whatever slot they land in**
- Container size queries (`@container`, `container-type`, `cqi` units): Chrome 105; Baseline 2023. [M] — [MDN: CSS container queries](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_containment/Container_queries)
- Container **style** queries on custom properties (`@container style(--slot: bottom)`): Chrome 111. Still an Interop 2026 focus area ("Container style queries"). [M for version] — [Chrome for Developers: Style queries](https://developer.chrome.com/docs/css-ui/style-queries); [V for Interop] — [web.dev: Interop 2026](https://web.dev/blog/interop-2026)
- Container **scroll-state** queries (`container-type: scroll-state`; `@container scroll-state(stuck: top | snapped: x | scrollable: bottom)`): Chrome 133. [M] — [Chrome for Developers: CSS scroll-state()](https://developer.chrome.com/blog/css-scroll-state-queries)
- Subgrid (`grid-template-rows/columns: subgrid`): Chrome 117 (Sep 2023); Baseline 2023. [M] — [web.dev: CSS subgrid](https://web.dev/articles/css-subgrid)
- CSS anchor positioning (`anchor-name`, `position-anchor`, `position-area`, `anchor()`, `position-try-fallbacks`, `anchor-size()`): Chrome 125 (May 2024), with renames/additions through 129. [M] — [Chrome for Developers: Introducing the CSS anchor positioning API](https://developer.chrome.com/blog/anchor-positioning-api)
- Anchor positioning remains an Interop focus area in 2026 (tests carried over from 2025). [V] — [web.dev: Interop 2026](https://web.dev/blog/interop-2026)
- `@scope` (Chrome 118), CSS nesting (Chrome 112, relaxed syntax 120; Baseline 2023), `:has()` (Chrome 105; Baseline Dec 2023), `@property` (Chrome 85; Baseline Jul 2024). [M] — [MDN: @scope](https://developer.mozilla.org/en-US/docs/Web/CSS/@scope); [MDN: CSS nesting](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_nesting); [MDN: :has()](https://developer.mozilla.org/en-US/docs/Web/CSS/:has); [MDN: @property](https://developer.mozilla.org/en-US/docs/Web/CSS/@property)
- `reading-flow` / `reading-order` (make keyboard focus order and accessibility-tree order follow the visual grid/flex order instead of DOM order): Chrome 137. [M] — [Chrome for Developers: Use CSS reading-flow for logical sequential focus navigation](https://developer.chrome.com/blog/reading-flow)
- CSS `if()` (inline conditionals on `style()`, `media()`, `supports()` queries): Chrome 137. [M] — [Chrome for Developers: CSS conditionals with the new if() function](https://developer.chrome.com/blog/if-article)
- CSS custom functions `@function`: Chrome 139. [M] — [Chrome for Developers: CSS custom functions](https://developer.chrome.com/blog/css-custom-functions) (URL slug not re-checked)
- `sibling-index()` / `sibling-count()`: Chrome 138. [M] — [MDN: sibling-index()](https://developer.mozilla.org/en-US/docs/Web/CSS/sibling-index)
- Typed `attr()` (e.g. `grid-area: attr(data-slot type(<custom-ident>))`): Chrome 133; an Interop 2026 focus area. [M for version] — [Chrome for Developers: CSS attr() gets an upgrade](https://developer.chrome.com/blog/advanced-attr); [V for Interop] — [web.dev: Interop 2026](https://web.dev/blog/interop-2026)
- `field-sizing: content` (auto-growing inputs/textareas/selects): Chrome 123. [M] — [MDN: field-sizing](https://developer.mozilla.org/en-US/docs/Web/CSS/field-sizing)

**D. Overlays, menus and transient UI (the chrome around panels)**
- Popover API (`popover`, `popovertarget`, top layer, light dismiss): Chrome 114; Baseline 2024. [M] — [MDN: Popover API](https://developer.mozilla.org/en-US/docs/Web/API/Popover_API)
- `popover="hint"` (tooltip-class popover that does not close open `auto` popovers): Chrome 133. Interop 2026 "Dialogs and popovers" covers `popover="hint"`, `<dialog closedby>`, and `:open`. [M for version] — [Chrome for Developers: popover=hint](https://developer.chrome.com/blog/popover-hint); [V for Interop] — [web.dev: Interop 2026](https://web.dev/blog/interop-2026)
- Invoker commands (`command` / `commandfor` on buttons; built-ins such as `show-modal`, `close`, `toggle-popover`, plus custom `--my-command` dispatched as a `command` event): Chrome 135. [M] — [Chrome for Developers: Introducing command and commandfor](https://developer.chrome.com/blog/command-and-commandfor)
- `<dialog closedby="any|closerequest|none">` (declarative light dismiss) and `dialog.requestClose()`: Chrome 134. [M] — [MDN: HTMLDialogElement.closedBy](https://developer.mozilla.org/en-US/docs/Web/API/HTMLDialogElement/closedBy)
- Interest invokers (`interestfor`; hover/focus/long-press "show interest" trigger for hint popovers): Chrome 142. [M] — [Chrome for Developers: Interest invokers](https://developer.chrome.com/blog/interest-invokers) (slug not re-checked)
- Customizable `<select>` (`appearance: base-select`, `::picker(select)`, `<selectedcontent>`): Chrome 135. [M] — [Chrome for Developers: The select element can now be customized with CSS](https://developer.chrome.com/blog/a-customizable-select)
- CSS carousels (`::scroll-button()`, `::scroll-marker`, `::scroll-marker-group`): Chrome 135. [M] — [Chrome for Developers: Carousels with CSS](https://developer.chrome.com/blog/carousels-with-css)

**E. Masonry / grid lanes (status is contested)**
- The CSSWG settled the syntax as `display: grid-lanes` in CSS Grid Level 3 (W3C Working Draft 21 Jan 2026). [V via search listing] — [W3C: CSS Grid Layout Module Level 3](https://www.w3.org/TR/2026/WD-css-grid-3-20260121)
- WebKit (22 Jan 2026): Chromium had an older-syntax masonry prototype behind a flag in Chrome/Edge 140 (Jul 2025) and "Edge engineers are now updating it to the finalized syntax"; no Chromium ship date given. Firefox had it in Nightly only, with old syntax. [V] — [WebKit: When will CSS Grid Lanes arrive?](https://webkit.org/blog/17758/when-will-css-grid-lanes-arrive-how-long-until-we-can-use-it/)
- Chrome's own post on the flagged prototype: [Chrome for Developers: Brick by brick: Help us build CSS Masonry](https://developer.chrome.com/blog/masonry-update) [V via search listing]
- Third-party blogs claim Safari 26.4 shipped grid-lanes unflagged in March 2026 and that Chrome/Firefox were "expected later in 2026". [U — non-primary sources] — [buildmvpfast.com](https://www.buildmvpfast.com/blog/css-grid-lanes-native-masonry-2026); [dev.to](https://dev.to/bean_bean/css-grid-lanes-masonry-layout-is-here-a-complete-guide-for-2026-4686)
- MDN now has a "Grid lanes layout" guide. [V via search listing] — [MDN: Grid lanes](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Grid_layout/Grid_lanes)

**F. Interop 2026 as a signal of what is stabilising**
- Interop 2026's 20 focus areas (12 Feb 2026) include: anchor positioning, container style queries, dialogs and popovers, scroll-driven animations, view transitions, `attr()`, `contrast-color()`, custom highlights, media pseudo-classes (`:playing`, `:paused`, `:muted`, `:buffering`...), Navigation API, scoped custom element registries, scroll snap, `shape()`, `zoom`, WebTransport, WebRTC, IndexedDB `getAllRecords()`, fetch uploads/ranges, JSPI, web compat. Investigation areas: accessibility testing, JPEG XL, mobile testing, WebVTT. [V] — [web.dev: Interop 2026](https://web.dev/blog/interop-2026)

### Inferences
- **A practical "preset switch" recipe on Electron 42+**: (1) keep every panel as a stable DOM node keyed by panel id; (2) on preset change, call `shell.startViewTransition(() => { set data-preset / CSS custom properties; moveBefore() any panel that must change parent })`; (3) give each panel `view-transition-name: match-element` so old and new boxes are morphed automatically. This is native FLIP with no animation library. Scoped transitions (147) mean the live-output preview or a running timer outside the scope root is never frozen or snapshotted.
- **`moveBefore()` is the key enabler for React portals to re-parent panels**: a panel containing an `<iframe>`/`<webview>`-like preview, an open popover, a focused text field or a mid-flight CSS animation survives being moved from the "left dock" container to the "bottom dock" container. For plain `<video>` the benefit is smaller than commonly assumed (MDN says media play state already survives reinsertion). React itself does not call `moveBefore` for cross-parent moves, so a re-parenting layer (reverse-portal pattern: render each panel into a detached-but-connected host element and `moveBefore` the host) is needed. (No source found this session on React's `moveBefore` adoption status; see Gaps.)
- **If the layout stays a single CSS grid, re-parenting is not needed at all**: panels can remain flat siblings and only `grid-area` changes. Then `moveBefore` matters only for tab-grouping (two panels sharing one slot) and for nested splits.
- **`reading-flow: grid-rows` (137) is the accessibility fix for the flat-siblings approach**: when a preset visually moves "Schedule" from left to right without changing DOM order, tab order would otherwise be wrong.
- **Container queries make panels slot-agnostic**: a Library panel can be written once and switch between a tall list (side dock) and a horizontal shelf (bottom dock) by `@container (aspect-ratio > 2/1)` or by `@container style(--dock: bottom)`, with the shell only setting `--dock` on the slot. This removes per-preset component variants.
- **Typed `attr()` + `if()` allow the preset to be expressed almost purely as attributes**: e.g. `<section data-slot="left">` with `grid-area: attr(data-slot type(<custom-ident>))`. Useful but optional; a tiny JS mapper is more debuggable.
- **Grid track sizes animate but `grid-template-areas` does not**: so presets with the same track count can be animated with a plain CSS transition on `grid-template-columns/rows`; presets that change topology need view transitions.
- **Masonry/grid-lanes is not needed for a docking shell** (it is for thumbnail/media shelves) and its Chromium status is unsettled; do not depend on it.
- Anchor positioning + popover + invoker commands remove most JS for panel menus, "move panel to..." pickers, and drop-zone indicators tethered to panel headers.

### Gaps
- **Chromium ship version of `display: grid-lanes`**: not confirmed. chromestatus.com did not render for the fetch tool; caniuse data seen stops at Chrome 139. Needs a manual check of chromestatus / Chrome release notes for M148–M156.
- Exact Baseline dates as of late 2026 for: anchor positioning, `@scope`, invoker commands, same-document view transitions, `moveBefore()` (MDN says limited availability [V]; whether Safari has shipped it was not confirmed). My recollection is that same-document view transitions and `@scope` became Baseline newly available in late 2025 and anchor positioning in early 2026, but this was not re-verified.
- All **[M]** version numbers above were not re-fetched; they are from prior knowledge of Chrome release notes.
- Whether React (19.x/20) uses `moveBefore()` internally for reorders or re-parenting was not researched.
- "Overscroll" item from the brief: I did not find or verify a specific new 2025–2026 overscroll feature (candidates: the `overscroll-area` / overscroll-gesture proposals); no source, so nothing is claimed.
- `<permission>` / `<geolocation>` elements and HTML-in-canvas: see section 7; ship status not verified this session.

---

## 2. Electron specifics: Chromium mapping, WebContentsView, multi-window, floating panels into OS windows

### Takeaway
Electron ships a new major every 8 weeks on even Chromium milestones and supports only the latest three; as of 30 Nov 2026 that is Electron 43/44/45 = Chromium 150/152/156. Everything in section 1 up to and including element-scoped view transitions (M147) is therefore available on any supported Electron. For floating a panel into its own OS window, same-origin `window.open` child windows (the technique docking libraries use for "popouts") and `WebContentsView` on a `BaseWindow` are the two routes; neither can use `moveBefore()` because it is same-document only.

### Cited Findings
- Electron release schedule (releases.electronjs.org, fetched this session; dagger = tentative) [V] — [Electron Releases: Schedule](https://releases.electronjs.org/schedule):

| Electron | Stable date | Chromium | Node | EOL |
|---|---|---|---|---|
| 33 | 14 Oct 2024 | M130 | 20.18.0 | 28 Apr 2025 |
| 34 | 14 Jan 2025 | M132 | 20.18.1 | 23 Jun 2025 |
| 35 | 3 Mar 2025 | M134 | 22.14.0 | 2 Sep 2025 |
| 36 | 28 Apr 2025 | M136 | 22.14.0 | 27 Oct 2025 |
| 37 | 23 Jun 2025 | M138 | 22.16.0 | 15 Jan 2026 |
| 38 | 2 Sep 2025 | M140 | 22.18.0 | 10 Mar 2026 |
| 39 | 27 Oct 2025 | M142 | 22.20.0 | 5 May 2026 |
| 40 | 15 Jan 2026 | M144 | 24.11.1 | 1 Jul 2026 |
| 41 | 10 Mar 2026 | M146 | 24.14.0 | 24 Aug 2026 |
| 42 | 5 May 2026 | M148 | 24.15.0 | 20 Oct 2026 |
| 43 | 29 Jun 2026 | M150 | 24.17.0 | 5 Jan 2027† |
| 44 | 24 Aug 2026 | M152 | 24.18.1 | 2 Mar 2027† |
| 45 | 20 Oct 2026 | M156 | 24.22.0 | 27 Apr 2027† |
| 46 | 5 Jan 2027† | M160 | 26.13.1 | 22 Jun 2027† |
| 47 | 2 Mar 2027† | M164 | 26.13.1 | 17 Aug 2027† |

- Note the schedule shows a jump from M152 (Electron 44) to M156 (Electron 45) and then M160/M164, i.e. Electron appears to have moved from every-2nd to every-4th Chromium milestone starting with 45 while keeping an ~8-week cadence. [V — as shown on the schedule page; the reason (presumably a faster Chromium cadence) was not verified] — [Electron Releases: Schedule](https://releases.electronjs.org/schedule)
- Electron's policy: "Electron targets Chromium even-number versions", 8-week majors, and "the latest three stable major versions are supported". [V] — [Electron docs: Electron Releases / timelines](https://www.electronjs.org/docs/latest/tutorial/electron-timelines)
- Electron 40.0.0: Chromium 144.0.7559.60, Node 24.11.1, V8 14.4. Electron 43: Chromium 150.0.7871.46, V8 15.0, Node 24.17.0. [V via search result] — [Electron blog: Electron 40.0.0](https://www.electronjs.org/blog/electron-40-0); [Electron blog: Electron 43](https://electronjs.org/blog/electron-43-0)
- `WebContentsView` and `BaseWindow` were introduced in Electron 30 (Apr 2024); `BrowserView` is deprecated in their favour. A `BaseWindow` hosts a tree of `View`s; each `WebContentsView` is a separate web contents (own renderer) positioned with `setBounds()`. [M] — [Electron blog: Migrating from BrowserView to WebContentsView](https://www.electronjs.org/blog/migrate-to-webcontentsview); [Electron docs: WebContentsView](https://www.electronjs.org/docs/latest/api/web-contents-view)
- For same-origin content opened with `window.open`, Electron creates the child window in the same process so the parent can access the child window's DOM directly; `webContents.setWindowOpenHandler` controls creation and can override `BrowserWindow` options. [M] — [Electron docs: Opening windows from the renderer](https://www.electronjs.org/docs/latest/api/window-open)
- Document Picture-in-Picture API (`documentPictureInPicture.requestWindow()`; an always-on-top window containing arbitrary HTML, not only video): Chrome 116. [M] — [Chrome for Developers: Picture-in-Picture for any Element](https://developer.chrome.com/docs/web-platform/document-picture-in-picture)
- dockview documents "popout windows" as moving groups into a separate browser window; rc-dock documents "popup panel as new browser window". [V via search result] — [dockview docs](https://dockview.dev/docs/overview/introduction); [rc-dock README](https://cdn.jsdelivr.net/npm/rc-dock@4.0.2/README.md)

### Inferences
- **Minimum Electron for the full section-1 toolkit is 42 (M148)**, the first major at or above Chromium 147 (element-scoped view transitions). Electron 42 is already EOL (20 Oct 2026), so in practice target 43+ (M150). Everything else (moveBefore 133, scroll-state queries 133, command/commandfor 135, reading-flow 137, if() 137, sibling-index 138, @function 139, nested VT groups 140, interest invokers 142) is covered by Electron 39+.
- **Three ways to float a panel into an OS window, with trade-offs**:
  1. `window.open('about:blank')` + React portal into the child document (what dockview/FlexLayout/rc-dock popouts do). Single React tree, shared state, cheap. But the DOM node must be adopted into another document, so `moveBefore()` cannot be used and iframes/animations reset; styles must be copied into the child document.
  2. A second `BrowserWindow`/`WebContentsView` loading the same app at a route like `#/panel/preview`. Fully isolated renderer, robust for a live output/stage display, but state must be synchronised over IPC/BroadcastChannel.
  3. `WebContentsView`s inside one `BaseWindow` for heavy panels (e.g. a web-page or video output preview). The view is composited natively above the DOM, so CSS view transitions, popovers and anchor-positioned overlays cannot draw over it and cannot animate it; bounds must be driven from JS on every layout change. Poor fit for an animated, re-arrangeable shell; reserve for content that must be process-isolated.
- For a church-presentation app, the audience/stage outputs are already separate windows; the *operator* shell is best kept as one document (grid + moveBefore + scoped view transitions), with popout (route 1 or 2) offered only for a second operator monitor.

### Gaps
- Whether Document Picture-in-Picture works inside Electron (and since which version) was not verified; Electron historically lacked some Chrome-browser-level features. No source found this session.
- Why Electron 45+ moved to M156/M160/M164 (4-milestone steps) was not confirmed from an Electron blog post.
- Electron 41 and 42 exact Chromium patch versions not retrieved (milestones are from the schedule table).

---

## 3. Docking / panel layout libraries (state as of 2026)

### Takeaway
Four libraries have a first-class serialisable JSON layout model that a "preset" generator could emit: **dockview** (grid tree + floating + popout groups), **FlexLayout** (row/tabset/tab tree plus four border docks), **rc-dock** (dockbox/floatbox/windowbox), and **Lumino** (split-area/tab-area tree). dockview is the most actively developed and broadest (React/Vue/Angular/vanilla, zero deps, MIT core) but now has a proprietary enterprise tier; FlexLayout's model is the closest literal match to "left/right/bottom borders around a centre". Pure splitters (react-resizable-panels, allotment) and dashboard grids (react-grid-layout) are simpler to drive from a hand-written preset schema if drag-docking is not required.

### Cited Findings
- **dockview** (mathuo/dockview): ~3.6k GitHub stars; 3,949 commits; "zero dependency layout manager supporting tabs, groups, grids and splitviews"; packages for vanilla TS (`dockview`/`dockview-core`), React (`dockview-react`, peer React 16.8–19), Vue 3 (`dockview-vue`), Angular (`dockview-angular`, peer >= 21.0.6). Most packages MIT; **`dockview-enterprise` is proprietary under a commercial licence**. Features listed: tabs, groups, drag-and-drop docking, floating groups, popout windows, serialization/deserialization. [V] — [GitHub: mathuo/dockview](https://github.com/mathuo/dockview)
- dockview serialisation is `api.toJSON()` / `api.fromJSON()`; npm versions observed on CDNs range up to **8.6.0** (so at least major 8 exists by late 2026; 4.x–7.x also seen). [V via search result] — [dockview docs](https://dockview.dev/docs/overview/introduction); [unpkg dockview@8.6.0 README](https://unpkg.com/dockview@8.6.0/README.md)
- dockview's serialised shape is `{ grid: { root: { type: 'branch'|'leaf', data, size }, width, height, orientation }, panels: { [id]: { id, contentComponent, title, params } }, activeGroup, floatingGroups?, popoutGroups? }`. [M — from prior reading of docs; not re-fetched] — [dockview docs: Saving state](https://dockview.dev/docs/core/state/save)
- **FlexLayout** (caplin/FlexLayout, npm `flexlayout-react`): ~1.4k stars, 216 forks, 759 commits, MIT, ESM-only, "only dependency is React". Model JSON has four top-level elements: `global`, `layout`, `borders`, `subLayouts`. `layout` is a tree of `row` > `tabset` > `tab` with `weight`s; `borders` holds up to four border nodes (`top|bottom|left|right`) that can split or overlay the layout with an autohide option. Tabs can pop out into floating panels or new browser windows (`enablePopout`). Tabs dock to tabsets or frame edges by drag. Docs path references v0.11. [V] — [GitHub: caplin/FlexLayout](https://github.com/caplin/FlexLayout)
- FlexLayout minimal model (verbatim from README): `{"global":{},"borders":[],"layout":{"type":"row","weight":100,"children":[{"type":"tabset","weight":50,"children":[{"type":"tab","name":"One","component":"placeholder"}]},{"type":"tabset","weight":50,"children":[{"type":"tab","name":"Two","component":"placeholder"}]}]}}`. [V] — [GitHub: caplin/FlexLayout](https://github.com/caplin/FlexLayout)
- **rc-dock** (ticlo/rc-dock): React dock layout; `saveLayout()` / `loadLayout()`; can be used as a controlled layout (app owns state); supports popup panel as a new browser window; version 4.0.2 observed. [V via search result] — [rc-dock README](https://cdn.jsdelivr.net/npm/rc-dock@4.0.2/README.md)
- rc-dock `LayoutData` = `{ dockbox, floatbox?, windowbox?, maxbox? }` where boxes contain `{ mode: 'horizontal'|'vertical', children: [ box | panel{ tabs:[{id}] } ] }`; Apache-2.0. [M] — [GitHub: ticlo/rc-dock](https://github.com/ticlo/rc-dock)
- **Golden Layout** (golden-layout/golden-layout): MIT; v2 is a TypeScript rewrite; `LayoutConfig` JSON tree of `row`/`column`/`stack`/`component`; `saveLayout()`/`loadLayout()`; popout windows; no first-party React binding in v2 (framework integration via "virtual components"/`bindComponentEvent`). Last 2.x release (2.6.0) dates from 2022; maintenance is sparse. [M — maintenance status not re-checked in 2026] — [GitHub: golden-layout/golden-layout](https://github.com/golden-layout/golden-layout)
- **react-mosaic** (nomcopter/react-mosaic, originally Palantir): Apache-2.0; tiling-window-manager model, layout is a binary tree `{ direction: 'row'|'column', first, second, splitPercentage }` with leaf = window id; drag to re-tile; no tabs/floating/popout in the classic (v6) model. [M] — [GitHub: nomcopter/react-mosaic](https://github.com/nomcopter/react-mosaic)
- **react-resizable-panels** (bvaughn): MIT; group/panel/separator splitter primitives; nested groups; layouts persist as arrays of sizes (autosave id); collapsible panels; no docking, tabs or drag re-arrangement. Used by shadcn/ui "Resizable". [M] — [GitHub: bvaughn/react-resizable-panels](https://github.com/bvaughn/react-resizable-panels)
- **allotment** (johnwalley/allotment): MIT; React split-pane derived from VS Code's split view code; splitter only (min/max/preferred size, snap), no docking. [M] — [GitHub: johnwalley/allotment](https://github.com/johnwalley/allotment)
- **Lumino** (jupyterlab/lumino): BSD-3-Clause; framework-agnostic widget toolkit behind JupyterLab; `DockPanel.saveLayout()` / `restoreLayout()` with `ILayoutConfig { main: AreaConfig }` where an area is `{ type: 'tab-area', widgets, currentIndex }` or `{ type: 'split-area', orientation, children, sizes }`. JupyterLab wraps this in `ILayoutRestorer`, which persists main/left/right/down areas by widget id and re-instantiates widgets through registered commands. [M] — [Lumino API: DockPanel](https://lumino.readthedocs.io/en/latest/api/classes/widgets.DockPanel-1.html); [JupyterLab API: ILayoutRestorer](https://jupyterlab.readthedocs.io/en/stable/api/interfaces/application.ILayoutRestorer.html)
- **VS Code grid/splitview**: internal `SerializableGrid`/`GridView`/`SplitView` (MIT, in microsoft/vscode `src/vs/base/browser/ui/grid`), not published as a standalone package. Public JSON surface is the editor-area layout: command `vscode.setEditorLayout` takes `{ orientation: 0|1, groups: [{ groups: [...], size: 0.5 }, { size: 0.5 }] }`. Workbench parts (sidebar, panel, auxiliary bar) are fixed named slots whose position is a setting (`workbench.sideBar.location: left|right`, `workbench.panel.defaultLocation: bottom|left|right|top`). [M] — [VS Code docs: Built-in commands (vscode.setEditorLayout)](https://code.visualstudio.com/api/references/commands); [VS Code docs: Custom layout](https://code.visualstudio.com/docs/configure/custom-layout)
- **react-grid-layout** (react-grid-layout/react-grid-layout): MIT; draggable/resizable dashboard grid; layout is a flat array `[{ i, x, y, w, h, minW, static }]` per breakpoint; serialisable; no docking/tabs/splitters. [M] — [GitHub: react-grid-layout](https://github.com/react-grid-layout/react-grid-layout)

Comparison (JSON model generatable from presets?):

| Library | Licence | React | JSON model | Float | Popout window | Drag-dock | Fit for preset generation |
|---|---|---|---|---|---|---|---|
| dockview | MIT core + proprietary enterprise [V] | yes (16.8–19) [V] | grid tree + panels map | yes [V] | yes [V] | yes [V] | Good; tree is verbose but regular |
| FlexLayout | MIT [V] | yes (React-only) [V] | row/tabset/tab + 4 borders [V] | yes [V] | yes [V] | yes [V] | Best literal match to "centre + left/right/bottom docks" |
| rc-dock | Apache-2.0 [M] | yes | dockbox/floatbox/windowbox [M] | yes | yes [V] | yes | Good; controlled mode [V] |
| Golden Layout | MIT [M] | no first-party [M] | row/column/stack [M] | no | yes | yes | Model fine; maintenance risk [M] |
| react-mosaic | Apache-2.0 [M] | yes | binary tree [M] | no | no | re-tile | Simple to generate; no tabs |
| react-resizable-panels | MIT [M] | yes | sizes only [M] | no | no | no | You own the tree; ideal with own schema |
| allotment | MIT [M] | yes | sizes only | no | no | no | Same as above |
| Lumino | BSD-3 [M] | no (own widgets) | split-area/tab-area [M] | no | no | yes | Good model; heavy to adopt in React |
| VS Code grid | MIT, not packaged [M] | no | nested groups + sizes | no | (aux windows) | yes | Idea source, not a dependency |
| react-grid-layout | MIT [M] | yes | x/y/w/h array [M] | n/a | no | drag in grid | Dashboards, not docks |

### Inferences
- **If user-driven drag-docking is in scope**, dockview or FlexLayout are the realistic choices. FlexLayout's `borders` (left/right/bottom/top tab strips around a main `layout`) map almost one-to-one onto how ProPresenter/EasyWorship-style apps are arranged (library at bottom, schedule at left, preview/live at right), so a preset is a small JSON object. dockview's model is a pure split tree, so "bottom library" is expressed as a vertical branch whose second child is the library leaf — still easy to generate.
- **If only curated presets are in scope (no free drag-docking)**, a docking library is overkill: a hand-rolled preset schema rendered with CSS grid (+ react-resizable-panels or allotment for the splitters) gives full control of animation (docking libraries generally re-mount or absolutely position panels, which fights view transitions and container queries), keeps bundle and a11y under control, and avoids the dockview enterprise-licence question.
- Docking libraries position panels with absolute/inline pixel layout computed in JS; none of the libraries above were found (this session) to use `moveBefore()` or view transitions natively, so smooth preset-to-preset animation would have to be added around `fromJSON()`. (No source confirming or denying; see Gaps.)
- dockview's lineage is VS Code's splitview/gridview concepts, and allotment is explicitly derived from VS Code's split view; the VS Code grid is thus the common ancestor of the React ecosystem's best splitters.

### Gaps
- Latest release versions/dates and last-commit dates for every library were NOT retrievable (GitHub pages returned without release metadata). dockview "8.6.0" is the highest version seen on unpkg, date unknown. FlexLayout latest version unknown (docs path says v0.11).
- Stars/maintenance for rc-dock, Golden Layout, react-mosaic, react-resizable-panels, allotment, Lumino, react-grid-layout not verified in 2026; all rows marked [M].
- Whether react-mosaic v7 (n-ary tree with tabs) and react-grid-layout v2 (TypeScript/hooks rewrite) have shipped stable was not verified; I recall both being in progress around late 2025.
- What `dockview-enterprise` contains (which features are paywalled) was not determined — important licensing check before adopting.
- Whether any docking library supports `moveBefore()`/view-transition-based animated layout changes: no source found.

---

## 4. Constrained UI schemas / server-driven UI: catalog + schema + validation patterns

### Takeaway
Every 2025–2026 generative-UI system converges on the same three-part design: a **catalog** (closed vocabulary of host-registered components with typed props), a **schema/grammar** (how a UI spec is structured, usually a flat id-referenced node list for streamability), and **validation + repair** before render; the model never emits code, only data that references catalog entries. For Trilorah the transferable idea is: the app registers a fixed catalog of panels and a fixed set of named slots, and a preset is a small validated JSON document that only assigns catalog panels to slots and sizes.

### Cited Findings
- **Vercel json-render** (vercel-labs/json-render; open source, announced early 2026, InfoQ coverage Mar 2026): "The AI can only use components defined in your catalog." The **schema** defines the JSON structure/grammar and validation rules of a UI spec; the **catalog** defines the vocabulary — components, actions, functions. Each catalog entry defines a component type, its props as a **Zod schema**, and whether it accepts children. The catalog provides methods for prompt generation, JSON Schema export (usable with LLM structured-output APIs) and spec validation. Vercel's CEO described it as "experimental for now". [V via search results] — [GitHub: vercel-labs/json-render](https://github.com/vercel-labs/json-render); [InfoQ: Vercel json-render](https://www.infoq.com/news/2026/03/vercel-json-render); [The New Stack](https://thenewstack.io/vercels-json-render-a-step-toward-generative-ui/); [DeepWiki: Catalog API](https://deepwiki.com/vercel-labs/json-render/4.2-catalog-api)
- Criticism noted in coverage: commenters asked why a new system is needed when JSON Schema/OpenAPI already describe structures. [V via search result] — [InfoQ](https://www.infoq.com/news/2026/03/vercel-json-render)
- **Vercel AI SDK generative UI**: the model calls typed tools (Zod input schemas); the client maps each tool invocation/result part to a React component; the earlier RSC `streamUI` approach is no longer the recommended path. [M] — [AI SDK docs: Generative User Interfaces](https://ai-sdk.dev/docs/ai-sdk-ui/generative-user-interfaces)
- **Google A2UI**: the client app maintains a "catalog" of trusted, pre-approved UI components and agents can only request components from that catalog; v0.9 added catalog negotiation (agents advertise supported catalogs) and was redesigned to be embedded in a model's prompt rather than relying on structured output. [V via search results] — [A2UI spec v0.9](https://a2ui.org/specification/v0.9-a2ui/); [Google Developers Blog: A2UI v0.9](https://developers.googleblog.com/en/a2ui-v0-9-generative-ui/)
- **A2UI 1.0** published 11 Nov 2026: first stable version; agents can "place and configure only the components you register"; adds bidirectional function calls, accessibility support, metadata extensions; TypeScript/Dart/Python agent SDKs that generate skills, translate messages and **correct errors**; data and child binding happen server-side so sensitive values never reach the model; renderers for React, Angular, Lit, Flutter, SwiftUI, and Jetpack Compose (Compose still 0.9.1). Adopters named: Atlassian (Jira), Alation, ByteDance (Lynx), Gemini Notebook, Gemini Enterprise. Web and Flutter renderers run inside MCP Apps. [V] — [Google Developers Blog: A2UI 1.0](https://developers.googleblog.com/en/a2ui-1-0-generative-ui)
- A2UI + MCP Apps (June 2026 post): three combination patterns, including serving A2UI over MCP (host renders natively, bypassing the iframe) and running MCP Apps inside A2UI components. [V via search result] — [Google Developers Blog: A2UI + MCP Apps](https://developers.googleblog.com/en/a2ui-and-mcp-apps/)
- **MCP Apps** (SEP-1865; announced 21 Nov 2025; spec version dated 2026-01-26 marked Stable; extension id `io.modelcontextprotocol/ui`): servers expose UI as resources under the `ui://` scheme containing bundled HTML/JS; a tool points at one via `_meta.ui.resourceUri`; MIME type `text/html;profile=mcp-app`; hosts render it in a **sandboxed iframe** and talk to it over a JSON-RPC postMessage bridge. This is the opposite philosophy to catalogs: arbitrary HTML, isolated by sandbox rather than constrained by schema. [V via search results] — [MCP: SEP-1865](https://modelcontextprotocol.io/seps/1865-mcp-apps-interactive-user-interfaces-for-mcp); [MCP blog: MCP Apps](https://blog.modelcontextprotocol.io/posts/2025-11-21-mcp-apps/); [ext-apps spec 2026-01-26](https://raw.githubusercontent.com/modelcontextprotocol/ext-apps/main/specification/2026-01-26/apps.mdx)
- **MCP-UI** (community project that preceded and fed into MCP Apps): `UIResource` objects (`ui://` URIs; raw HTML, external URL, or remote-DOM) rendered by a client `UIResourceRenderer`. [M] — [mcpui.dev](https://mcpui.dev/)
- **Adaptive Cards** (Microsoft): host-agnostic card JSON validated against a versioned JSON Schema (`"$schema": "http://adaptivecards.io/schemas/adaptive-card.json"`, `"version"`); a closed element set (TextBlock, ColumnSet, Container, Input.*, Action.*); the *host* controls look via a separate `HostConfig`; `fallback` and `requires` fields give graceful degradation when a renderer lacks a feature; a templating language separates layout from data. [M] — [adaptivecards.io](https://adaptivecards.io/); [Microsoft Learn: Adaptive Cards](https://learn.microsoft.com/en-us/adaptive-cards/)
- **Airbnb "Ghost Platform" server-driven UI**: the response contains **sections** (typed data + a `SectionComponentType` naming the client renderer), **screens**, and **actions**; each screen has a **layout** that declares named **placements** (e.g. main, floating footer, sidebar) and lists which section ids go into each placement, with different layouts per form factor/breakpoint. Unknown section types are simply not rendered. [M] — [Airbnb Tech Blog: A Deep Dive into Airbnb's Server-Driven UI System](https://medium.com/airbnb-engineering/a-deep-dive-into-airbnbs-server-driven-ui-system-842244c5f5)
- **JSON Forms** (EclipseSource): strict split between **data schema** (JSON Schema) and **UI schema** (layout tree: `VerticalLayout`, `HorizontalLayout`, `Group`, `Categorization`, `Control` with JSON-pointer `scope`); renderers are chosen by ranked "tester" functions, so custom renderers override defaults without changing the schema; validation via AJV. [M] — [jsonforms.io: UI Schema](https://jsonforms.io/docs/uischema)
- **Puck** (measuredco/puck; MIT React visual editor): a `config.components` catalog where each component declares `fields`, `defaultProps` and `render`; page state is plain JSON `{ root, content: [{ type, props }], zones }`; newer `slot` fields allow nested regions; `resolveData`/permissions hooks constrain edits. [M] — [Puck docs](https://puckeditor.com/docs)
- **Builder.io Mitosis**: write components once in a JSX subset, compile to React/Vue/Svelte/Solid/Angular/Qwik etc. via a JSON intermediate representation; solves cross-framework component portability, not runtime layout. [M] — [mitosis.builder.io](https://mitosis.builder.io/)
- **Open UI** (W3C community group): researches and specifies missing built-in controls; the incubator behind popover, invoker commands, customizable select, interest invokers and exclusive accordions. [M] — [open-ui.org](https://open-ui.org/)
- LangChain also documents a generative-UI front-end pattern (search listing only). [V listing only] — [LangChain docs: Generative UI](https://docs.langchain.com/oss/javascript/langchain/frontend/generative-ui)

### Inferences
- **Proposed transfer to a "layout preset schema"** (synthesis of json-render catalog + Airbnb placements + Adaptive Cards fallback + JSON Forms testers):
  - *Catalog*: closed enum of Trilorah panel ids (`schedule`, `library`, `preview`, `live`, `media`, `editor`, `notes`...), each declaring min size, allowed slots, and whether it may be tabbed with others.
  - *Slots*: closed enum of named placements (`left`, `right`, `bottom`, `top`, `center`, optional `left-top`/`left-bottom` splits) — Airbnb's "placements".
  - *Preset document*: `{ version, name, mirrors?: 'easyworship'|'propresenter'|..., slots: { left: { panels: ['schedule'], size: 0.22 }, ... }, hidden: [...] }`.
  - *Validation*: Zod/JSON Schema with `additionalProperties: false`; semantic checks (every required panel placed exactly once; sizes sum sensibly; min sizes respected); on failure, fall back to default preset (Adaptive Cards `fallback` idea) or run a repair pass (A2UI SDK "correct errors").
  - *Prompting*: export the schema as JSON Schema for strict structured output (json-render's approach) so an LLM proposing a preset from a screenshot can only return catalog ids and slot names.
- A flat, id-referenced structure (A2UI-style) is preferable to deep nesting for LLM generation and diffing, but a layout with <= 8 panels is small enough that a two-level `slots -> panels[]` object is simpler and equally robust.
- MCP Apps' sandboxed-HTML approach is the wrong model for app *layout* (it is for embedding third-party UI), but its existence means "panel provided by an extension" could later be a sandboxed slot occupant.
- Mitosis and Open UI are not directly applicable to the preset problem.

### Gaps
- json-render's exact spec shape (flat `elements` map with `root` key vs nested) and current version/stability at Nov 2026 not verified from the README this session.
- A2UI 1.0 catalog/schema file format details were not in the announcement; the 1.0 spec itself was not opened.
- "OpenUI" may also refer to a 2026 open-source generative-UI language from Thesys (I recall a compact non-JSON "OpenUI Lang" with claimed token savings), but I could not verify this in the session; treat as unconfirmed.
- MCP Apps: a secondary source says it was folded into the 2026-07-28 MCP specification's extensions framework; not confirmed from a primary source.
- Airbnb, JSON Forms, Puck, Adaptive Cards details are [M], not re-fetched.

---

## 5. Layout description models: which best expresses "schedule left, preview/live right, library bottom"?

### Takeaway
For curated presets, **named slots rendered through `grid-template-areas`** is the most direct, human-readable and LLM-friendly model: the preset literally draws the layout as an ASCII grid. For user-rearrangeable layouts, a **split tree with tab groups** (i3/sway containers = Lumino split-area/tab-area = dockview branch/leaf = FlexLayout row/tabset) is the industry-standard model and can represent everything grid areas can. Constraint solvers (Cassowary/kiwi) and Yoga are more power than a panel shell needs.

### Cited Findings
- `grid-template-areas` assigns named areas via strings, e.g. `"schedule preview live" "library library library"`; items opt in with `grid-area: schedule`. Areas must be rectangular; the property is not interpolable (discrete animation). [M] — [MDN: grid-template-areas](https://developer.mozilla.org/en-US/docs/Web/CSS/grid-template-areas)
- FlexLayout's model = main `layout` tree (rows of tabsets of tabs) + up to four `borders` (top/bottom/left/right). [V] — [GitHub: caplin/FlexLayout](https://github.com/caplin/FlexLayout)
- Lumino/JupyterLab model = recursive `split-area { orientation, children, sizes }` / `tab-area { widgets, currentIndex }`, restored by `ILayoutRestorer` keyed by widget ids across named shell areas (main, left, right, down/bottom). [M] — [Lumino DockPanel](https://lumino.readthedocs.io/en/latest/api/classes/widgets.DockPanel-1.html); [JupyterLab ILayoutRestorer](https://jupyterlab.readthedocs.io/en/stable/api/interfaces/application.ILayoutRestorer.html)
- i3/sway model: a tree of containers, each with a layout mode `splith | splitv | tabbed | stacking`; the tree is exported as JSON (`i3-msg -t get_tree`) and can be restored with `append_layout` from a JSON file using placeholder windows matched by "swallows" criteria. [M] — [i3 User's Guide: tree](https://i3wm.org/docs/userguide.html#_tree); [i3: Layout saving](https://i3wm.org/docs/layout-saving.html)
- Binary space partition (bspwm, react-mosaic): every internal node splits its rectangle in two with a direction and ratio; leaves are windows. [M] — [GitHub: baskerville/bspwm](https://github.com/baskerville/bspwm); [GitHub: nomcopter/react-mosaic](https://github.com/nomcopter/react-mosaic)
- VS Code: fixed workbench "parts" (activity bar, primary side bar, secondary side bar, panel, editor area) whose positions are settings, plus a nested editor grid described by `{ orientation, groups: [{ groups, size }] }`. [M] — [VS Code docs: Custom layout](https://code.visualstudio.com/docs/configure/custom-layout); [VS Code API commands](https://code.visualstudio.com/api/references/commands)
- Cassowary is the incremental linear-constraint solver behind Apple Auto Layout; `kiwi.js` (lume/kiwi) is a maintained fast TypeScript implementation. Constraints are expressed as linear equalities/inequalities with strengths (required/strong/medium/weak). [M] — [GitHub: lume/kiwi](https://github.com/lume/kiwi); [Cassowary overview (UW)](https://constraints.cs.washington.edu/cassowary/)
- Yoga (Meta): embeddable flexbox layout engine used by React Native; computes box layout from a style tree; no notion of named regions or docking. [M] — [yogalayout.dev](https://www.yogalayout.dev/)

### Inferences
- **Recommended two-layer model**: (1) author-facing *preset* = named slots (closed enum) -> ordered panel list + fractional size, optionally with an ASCII `areas` template for the shell; (2) runtime = compile the preset to either `grid-template-areas`/tracks (curated mode) or to a split tree for a docking library (free mode). The slot model is what the VS Code and JupyterLab shells actually use at the top level (named parts/areas), with a split tree only inside the centre.
- "Schedule left, preview/live right, library bottom" as grid areas:
  `grid-template-areas: "schedule preview live" "schedule library library"` (library under the outputs) or `"schedule preview live" "library library library"` (full-width library) — the difference between the two is exactly the kind of thing that distinguishes competitor layouts, and it is one string edit.
- The same layout as a split tree: `split(v)[ split(h)[ schedule | split(h)[preview | live] ] , library ]` vs `split(h)[ schedule | split(v)[ split(h)[preview|live], library ] ]`. Trees are unambiguous and resizable at every edge but are harder for humans (and LLMs) to "see"; grids are easier to see but cannot express non-rectangular spans or independent nested ratios without subgrids.
- Grid areas cannot express tab groups; add `panels: [...]` (array > 1 = tabbed) per slot.
- Constraint solvers suit free-form canvases (slide editors) rather than docked panels; adopting kiwi for the shell would add a solver with no user-visible benefit. It may be relevant to Trilorah's *slide* editor, which is outside this brief.
- i3's "placeholder + swallow criteria" restore mechanism is a neat precedent for presets that reference panels which may not exist in the current build/licence tier: unmatched placeholders are dropped rather than failing the whole layout.

### Gaps
- No published comparative study was found on which layout representation LLMs produce most reliably (ASCII grid vs split tree vs absolute rectangles); the recommendation is engineering judgement.
- All sources in this section except FlexLayout are [M].

---

## 6. LLM-driven layout mapping from screenshots / accessibility trees

### Takeaway
Fine-grained GUI grounding (find a specific small icon on a 4K professional-app screenshot) is still hard — best published specialist models were around 60% on ScreenSpot-Pro in early 2026 — but that benchmark measures a far harder task than Trilorah needs. Coarse region mapping (identify 5–8 large panels and their approximate rectangles) is not directly benchmarked; it should be treated as feasible-but-unproven and always passed through schema validation plus human confirmation. For the handful of known competitor apps, hand-authored presets are more reliable than any model.

### Cited Findings
- ScreenSpot-Pro (paper posted Apr 2025): 1,581 instructions, each on a unique high-resolution screenshot, across 23 professional applications in 5 industry categories; at launch the best existing grounding model scored only **18.9%**; the authors' training-free ScreenSeekeR method reached **48.1%**. [V via search results] — [arXiv 2504.07981: ScreenSpot-Pro](https://arxiv.org/abs/2504.07981v1)
- Microsoft OmniParser V2 (Feb 2025): OmniParser + GPT-4o reached an average **39.6** on ScreenSpot-Pro versus GPT-4o's raw **0.8**; V2 cut latency ~60% versus V1 by shrinking the icon-caption model's input. OmniParser converts a screenshot into structured elements (bounding boxes + captions) that any LLM can consume. [V via search result] — [Microsoft Research: OmniParser V2](https://www.microsoft.com/en-us/research/articles/omniparser-v2-turning-any-llm-into-a-computer-use-agent/); [arXiv 2408.00203: OmniParser](https://arxiv.org/pdf/2408.00203)
- Tencent POINTS-GUI-G-8B (Feb 2026) self-reports **59.9** on ScreenSpot-Pro, crediting higher training resolution and capping inference resolution below ~2000x2000. [V via search result] — [arXiv 2602.06391](https://arxiv.org/abs/2602.06391)
- GUI-G2-7B self-reports **47.5%** on ScreenSpot-Pro. [V via search result; cited within] — [arXiv 2509.24133 (coarse-to-fine framework paper listing comparisons)](https://arxiv.org/html/2509.24133v1)
- The official ScreenSpot-Pro leaderboard exists and was last updated 10 Nov 2026, but its score table could not be extracted by the fetch tool. [V for existence/date only] — [GUI grounding leaderboard](https://gui-agent.github.io/grounding-leaderboard)
- Interop 2026 lists "Accessibility testing: producing consistent accessibility trees across browsers" as an investigation area — accessibility trees are becoming a more reliable structured description of web UIs. [V] — [web.dev: Interop 2026](https://web.dev/blog/interop-2026)

### Inferences
- ScreenSpot-style accuracy counts a hit only if a predicted point lands inside a small target element; panel-level segmentation (rectangles covering 10–40% of the screen with obvious borders and headings like "Schedule", "Preview", "Live") is a much lower-resolution task, so real-world reliability should be substantially higher than these numbers — but there is **no benchmark evidence** for that claim; it must be validated on Trilorah's own set of competitor screenshots (ProPresenter, EasyWorship, MediaShout, OpenLP, Proclaim...).
- Most robust pipeline: (a) for native Windows apps, prefer the **UI Automation accessibility tree** (pane names + bounding rectangles) over pixels when available; (b) otherwise screenshot -> multimodal LLM with **strict structured output** constrained to the preset schema of section 4 (slot enum + Trilorah panel enum + confidence), asking "which Trilorah panel is the functional equivalent of each region" rather than asking for pixel coordinates; (c) snap proposed rectangles to the nearest valid slot arrangement; (d) show the user a preview and let them accept/adjust. The LLM's job becomes classification into ~6 slots, not coordinate regression, which sidesteps the weakest capability.
- Since the set of competitor apps is small and stable, ship hand-made presets ("EasyWorship-like", "ProPresenter-like") and reserve the LLM path for "match my current app" on unknown software. This also avoids any dependence on capturing another vendor's UI at runtime.
- The coarse-to-fine findings (cap resolution, zoom into candidates) suggest downscaling 4K screenshots to ~1500–2000 px for region-level mapping loses nothing.

### Gaps
- No 2026 ScreenSpot-Pro / ScreenSpot-v2 / OSWorld numbers for frontier general models (Claude, GPT-5.x, Gemini 3.x) or for computer-use agents were retrieved; the leaderboard page did not render. Numbers above are self-reported in papers and not necessarily comparable.
- No benchmark or paper was found that measures **panel/region-level layout extraction** from desktop app screenshots (as opposed to element grounding). This is the most relevant missing evidence.
- UI-TARS, OS-Atlas, Aria-UI, SeeClick, UGround and similar grounding models were not researched this session; no figures are given for them.
- No evidence gathered on whether worship-software UIs (often owner-drawn/Qt/WPF) expose useful accessibility trees.

---

## 7. Under-appreciated ("lowkey") 2025–2026 platform additions relevant to an app shell

### Takeaway
The quiet wins are not layout properties but *state-preservation and declarative-behaviour* primitives: `moveBefore()`, element-scoped view transitions, `reading-flow`, invoker commands, `popover=hint` + interest invokers, scroll-state container queries, and typed `attr()`. Together they remove most of the JavaScript that docking libraries were written to provide (FLIP animation, focus-order repair, tooltip/menu managers, sticky-header detection).

### Cited Findings
- `moveBefore()` preserves iframe, focus, popover, modal-dialog, fullscreen and animation state across a DOM move; same-document only. [V] — [MDN: Element.moveBefore()](https://developer.mozilla.org/en-US/docs/Web/API/Element/moveBefore)
- Element-scoped view transitions: Stable in Chrome 147; concurrent + nested; rest of page stays interactive. [V] — [Chrome for Developers](https://developer.chrome.com/blog/element-scoped-view-transitions)
- Interop 2026 adds media pseudo-classes (`:playing`, `:paused`, `:seeking`, `:buffering`, `:stalled`, `:muted`, `:volume-locked`) as a focus area — style a preview panel's chrome from the video's own state without JS listeners. [V] — [web.dev: Interop 2026](https://web.dev/blog/interop-2026)
- Interop 2026 adds **scoped custom element registries** (same tag name, different definitions per shadow root) — relevant if third-party/extension panels ship their own web components. [V] — [web.dev: Interop 2026](https://web.dev/blog/interop-2026)
- Interop 2026 adds CSS `zoom` (scales element *and* its layout impact) — useful for scaled live-output previews, unlike `transform: scale()`. [V] — [web.dev: Interop 2026](https://web.dev/blog/interop-2026)
- Interop 2026 adds Custom Highlight API (style text ranges without extra DOM — e.g. search hits in lyrics/scripture lists), `contrast-color()`, `shape()`, typed `attr()`, Navigation API `precommitHandler`. [V] — [web.dev: Interop 2026](https://web.dev/blog/interop-2026)
- `reading-flow` (Chrome 137) fixes tab/reading order after visual re-ordering. [M] — [Chrome for Developers: reading-flow](https://developer.chrome.com/blog/reading-flow)
- Scroll-state container queries (Chrome 133): style descendants when a container is `stuck`, `snapped`, or `scrollable` in a direction — e.g. shadows on a panel header only when content is scrolled beneath it, with zero JS. [M] — [Chrome for Developers: CSS scroll-state()](https://developer.chrome.com/blog/css-scroll-state-queries)
- Invoker commands (Chrome 135) and interest invokers (Chrome 142): declarative button-to-dialog/popover wiring and hover-intent triggers. [M] — [Chrome for Developers: command and commandfor](https://developer.chrome.com/blog/command-and-commandfor)
- `interpolate-size: allow-keywords` (Chrome 129): one line on `:root` makes collapsing/expanding panels to `auto` animatable. [M] — [Chrome for Developers: Animate to height: auto](https://developer.chrome.com/docs/css-ui/animate-to-height-auto)
- CSS carousels `::scroll-marker` / `::scroll-button()` (Chrome 135): browser-generated, accessible paging controls for a scroller — a candidate for slide-thumbnail strips. [M] — [Chrome for Developers: Carousels with CSS](https://developer.chrome.com/blog/carousels-with-css)
- `<permission>` element (origin trial from Chrome 126) evolved into capability-specific elements; `<geolocation>` element shipped in Chrome 144 (Jan 2026). Declarative, user-activated permission prompts. Low relevance to an Electron shell, where permissions are handled by the main process `setPermissionRequestHandler`. [M — ship version not re-verified] — [Chrome for Developers: Introducing the geolocation HTML element](https://developer.chrome.com/blog/geolocation-html-element)
- HTML-in-canvas (WICG proposal: `layoutsubtree` attribute on `<canvas>`, `drawElementImage()` for 2D, `texElementImage2D()` for WebGL) lets real, accessible, interactive DOM be drawn into canvas/WebGL. Potentially very relevant to a presentation app (render slide DOM into a WebGL compositor for transitions/effects). [M — experimental; flag/origin-trial status in M150–M156 NOT verified] — [GitHub: WICG/html-in-canvas](https://github.com/WICG/html-in-canvas)
- Document Picture-in-Picture (Chrome 116): always-on-top mini-window with arbitrary DOM — conceptually a "floating confidence monitor". [M] — [Chrome for Developers: Document Picture-in-Picture](https://developer.chrome.com/docs/web-platform/document-picture-in-picture)

### Inferences
- A shell built in late 2026 on Electron 43+ can drop: FLIP libraries (view transitions), focus-order managers (`reading-flow`), tooltip/menu positioning libraries (anchor positioning + popover), auto-height animation hacks (`interpolate-size`), resize observers for responsive panels (container queries), and intersection observers for sticky shadows (scroll-state queries).
- CSS `zoom` being standardised is quietly important for presentation software: scaled slide previews laid out at true output resolution then zoomed keep text metrics identical to the live output while occupying the scaled box in layout.
- HTML-in-canvas is the feature to watch for the *output* pipeline rather than the shell; it should not be depended on until its ship status in the targeted Chromium is confirmed.

### Gaps
- HTML-in-canvas status (flag vs origin trial vs shipped) in Chromium 150–156 not verified.
- `<geolocation>`/`<permission>` ship details not re-verified; Electron behaviour for these elements unknown.
- "Overscroll" novelty from the brief: nothing verified (see section 1 Gaps).
- Whether Electron exposes Document PiP: unverified (see section 2 Gaps).
