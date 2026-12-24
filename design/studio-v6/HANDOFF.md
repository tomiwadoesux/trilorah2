# Trilorah Studio v6 · Design handoff

Use v6 as the current design reference. The user is moving to another agent. No app migration has been requested yet. Keep the earlier versions for comparison.

## Start here

- In the original workspace, open `outputs/Trilorah-Studio-v6.html`. The editable files are in `work/studio-v6/`. The older unversioned HTML is an earlier study.
- In the portable ZIP, open `Trilorah-Studio-v6.html` in a desktop browser. The editable files and bundled dependencies are in `source/`. See `Schedule.png` and `Verses.png` for quick previews.
- The prototype opens on Live with Schedule selected. Click Verses to expand the Bible text. The URL fragment `#live` opens directly on Verses. Dark mode and Classic controls are the initial appearance.
- The design is saved on disk. Runtime changes, including added cues, are in memory and reset on reload. The sample Live controls affect only this window. The Electron app's default has not been changed. Several secondary buttons are illustrative, including Dashboard, Mobile and file actions. Listening uses sample text.

## Preserve the operator workflow

- Give Live the largest monitor, on the right. Keep an exact output border, with the print continuing outside it. Other output ratios are simulated. Operator light and dark appearance must leave the audience artwork alone.
- Keep Live, Songs, Slides, Media and Themes in the top navigation with Dashboard. Verses and Schedule share the library header. Saved and History are in the Verses menu. Media is content for display, separate from theme artwork.
- In Schedule, keep a narrow list of references on the left alongside the order. The sample continues from Psalm 23 to 24. Clicking a reference prepares it. The plus appends to the service and dragging inserts at a chosen position. Neither adding nor reordering should replace Ready or Live. Songs, slides and media also have Add to schedule. Full verse text returns in Verses.
- Ready and Go live sit under the library. Keep the two strongest matches with the words heard, a small Now and Next summary, and Listening on the far right. At 1600 × 920 the left pane is 38%, the bottom strip is 145 px and the 16:9 output is 960 × 540.
- Ready is independent. Looking up a verse, selecting a match or applying a theme stages it. Only an explicit send puts it on Live. Stepping Live keeps Ready intact. Avoid overwriting manual choices with incoming speech. Use the selected Bible for display. For real speech, preserve full-word masking with a gray rectangle and a centered strike extending past both edges. Never reveal the first letters.
- Shift+Enter sends once. Hold Space to inspect Ready. Double Space clears or restores text. Double plus or minus steps Live. Ctrl+Z undoes Live changes in the main views and schedule edits in Schedule. The on-screen Undo by the monitor targets Live. D switches appearance. Esc closes a preview.
- Keep the classic colorful pixel icons, raised square controls, Geist text, very little rounding, single dividers and fine dot matrix. Keep the Field Studies SVG patterns, gradients and paper grain. Themes uses a top inspector, large editable preview and small Live monitor. Only a subset of the proposed editor is implemented.

## Editing and verification

The portable source has its own build script. Unzip first and run `node source/build.cjs` from the unpacked folder. It uses Node built-ins and writes `Trilorah-Studio-v6.html` in that folder. Save a copy before experimenting. The original local build instead uses other files in the workspace and the sibling application repository.

- `window.html`, `rail.html` and `compact.css` define the layout. `detail.css` and `detail.cjs` handle the classic controls.
- `compact.js` handles the verse list and insertion. `service.js` manages order. `projector.js` manages staging and sending. `viewer.js` handles navigation. `themes.js` handles theme drafts and shortcuts.
- The included `test.cjs` uses Playwright and Chrome if available. The original verification covered all six views in both modes, drag, add, undo, aspect ratios, keyboard control and the independence of Ready and Live. The original workspace also has all 12 full-resolution screenshots in `outputs/Trilorah-Studio-v6.zip`.
- For future Electron work, the separate local repo is `~/Documents/ai-preacher-assistant`. Read its AGENTS.md and check the working tree for existing edits. Inspect `src/main.tsx`, `src/App.tsx`, `src/design/screens/action/`, `src/ui/MaskedSpeech` and `src/lib/speechMask` before integration. The portable ZIP contains the design prototype only.

The user prefers brief, direct answers and actual screenshots for layout decisions. Keep working controls across iterations.
