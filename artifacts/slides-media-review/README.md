# Projection fonts · December 12, 2026

Open [Themes](http://127.0.0.1:5185/artifacts/slides-media-review/index.html?fonts) on the local review server below. Choose **Bold for projection** and compare the line breaks in the sample verse. To try a chorus, open a song, return to Themes and adjust Boldness. The fixture has no connection to a physical screen.

## UI checklist findings

1. **Preview and Live stay separate.** A sample song stayed in Archivo 900 on Live while Preview switched to Bitter 800. The slider and Reset changed only Preview. Settings warns that font choices there take effect immediately.
2. **Readability depends on the line.** The same verse wraps sooner in Lexend than in Roboto Condensed. The six typefaces loaded in the built projector window with external font requests blocked. Check a long slide on the room's projector before the service.
3. **Selection stays visible.** The active font has a border, an underline and a pressed state. The names fit at window widths from 1024 to 1920 pixels. Keyboard selection and reloading the saved draft worked in the browser fixture.

![Psalm 23 in the six bundled fonts, captured from the projector renderer](projection-fonts.png)

# Desktop media interactions · December 12, 2026

Run `node_modules/.bin/vite --config artifacts/slides-media-review/vite.config.mts` and open [Media](http://127.0.0.1:5185/artifacts/slides-media-review/index.html?media). This local review uses the real operator screen, sample files and a separate browser origin. Microphone enumeration is disabled in this fixture. It has no desktop engine or projector connection.

## UI Checklist Review

### Top 3 Priorities

1. **Protect live output.** Click a thumbnail to preview it. Select several others from a gap, by checkbox or with Shift-click and Command/Ctrl-click. The preview stays marked separately. Dropping a group over Live has no effect. Dropping one picture on Live still changes its background in the desktop app.
2. **Make the destination clear.** Drag the group onto a section or use Add to run. The badge counts the items and the caption names the destination. Escape cancels. After an addition, Undo removes that batch until an intervening run edit.
3. **Keep keyboard commands local.** Check Shift+F10 and Escape on a focused card. Search with Command/Ctrl+F, then press Down Arrow to reach the first result. Select all in search highlights text. Select all in the grid selects the filtered cards.

### Findings by Category

- **Getting started and layout** — The selection count and commands occupy the hint row. No horizontal overflow in Media at widths of 1024, 1280, 1536 and 1920 pixels. The existing Operator label in the main header is tight at 1024 pixels.
- **Typography, color and style** — The green selection outline is paired with a check mark. Preview and Live retain text labels. The drag caption now has an opaque background and flips near the window edge.
- **Imagery and elements** — The review covers landscape and portrait samples, long names, poster fallback, right-click targeting, keyboard focus return, group drops in Grid and List, autoscroll, cancellation, Undo and persistence after reload.
- **Tactics** — The browser uses the in-window context menu. An isolated Electron check built native menus and exercised menu command callbacks. Native popup appearance, real video playback and physical outputs were outside that check.

### Summary

The production build and 86 focused tests passed. The full suite also reported four existing failures in the WEB Bible data checksum, two guide walkthrough expectations and a scripture lesson length check. The product map version still trails the package version. No release baseline was refreshed.

![Three marked pictures and a separate preview](media-selection.png)
![Dropping pictures into a section](media-drop.png)

## Earlier Slides and Media review · October 26, 2026

This browser fixture renders the actual Live screen with sample content on a separate local origin, without the Electron bridge. It does not import into the operator's library or change projector output. The video fixtures exercise card appearance and selection, not playback; their posters are bundled sample pictures.

Run `node_modules/.bin/vite --config artifacts/slides-media-review/vite.config.mts` from the repository root, then open `http://127.0.0.1:5185/artifacts/slides-media-review/index.html`.

## UI Checklist Review

### Top 3 Priorities

1. Addressed: Slides page controls stage the chosen page without sending it live. Searching keeps the inspected deck visible.
2. Addressed: Media names, type labels and actions remain visible without hovering. Thumbnails preserve portrait and landscape proportions.
3. Addressed: New card captions and preview details have minimum text sizes so compact density does not reduce metadata to 9px.

### Findings by Category

**Getting Started — PASS**
- The side panel is limited to preview and page navigation. Existing Slides toolbar and search remain in place; Songs code was compared byte for byte with the pre-edit backup.

**Typography — PASS for changed components**
- Media titles use at least 12px and metadata at least 11px. The side preview title uses at least 13px. Two-line media names and full accessible labels handle long filenames.

**Layout — PASS at reviewed sizes**
- Reviewed at 1280×720, 1024×768 and 800×700. The library grid reduces its column count; the preview remains usable. No horizontal overflow in the Slides workspace at the default size.

**Color — PASS**
- A neutral preview badge distinguishes selection; the existing yellow color is reserved for live state. Status is also expressed in text.

**Style — PASS**
- Shared radii, icons and density tokens are used. Scoped styles leave Songs and theme cards unchanged.

**Imagery — PASS**
- Full image proportions are retained. Video cards show a play marker; a missing poster shows an explicit fallback. Real playback and native presentation conversion were not exercised in this fixture.

**Elements — 1 pre-existing finding**
- New card and preview controls have accessible labels, focus outlines and disabled boundaries. Keyboard media selection, first/last page boundaries and partially rendered decks were exercised.
- The existing deck-thumbnail pager still announces “previous verse” / “next verse.” This belongs to the shared SlideThumb pager and was outside the requested side-preview change. The new panel uses slide-specific labels.

**Tactics — PASS within scope**
- Checked search persistence, long captions, portrait photos, empty preview, video poster fallback and partially prepared presentations.

### Validation

- `npm run typecheck`: passed.
- `git diff --check`: passed.
- `node scripts/check-product-map.mjs --anchors`: passed; existing unrelated lesson coverage warnings remain.
- Focused test run: 52 passed, 2 failed. Media preview (11), presentation import (21) and product-guide (10) tests passed. Guide walkthrough tests passed 10 of 12.
- The two walkthrough failures concern existing output clear/restore instructions and the final action in other guide lessons. Their task records are identical to the pre-edit backup; this change modifies only `media.import-preview-local` and `slides.import-deck`.

### Summary

The requested side preview and local picture/video cards are implemented and browser-reviewed. Native file conversion, real video playback and release availability require their usual desktop checks. Screenshots contain sample content.

![Slides preview](slides-preview.png)
![Picture cards](media-pictures.png)
![Video cards](media-videos.png)
