# Trilorah — future console

**Parked for later.** The last selection was the **compact Silver Remote** with the raised Listening dial. Keep the active console independent while exploring this design. The file called `silver-monitor.html` is the latest revision.

## Give this to the next agent

> Read `design/future-console/README.md`. Open `previews/silver-monitor.html` in that folder and continue the compact Silver Remote from a copy of `originals/silver-monitor.html`. Keep the archived originals intact. Leave the working console, main desk and projected slides alone unless I ask for integration.

Open [the archive](index.html) or [the latest interactive remote](previews/silver-monitor.html) directly in a browser. The demos use sample text, simulated microphones and simulated screens. They can run with Trilorah closed. They never send anything to a projector.

## What to preserve

- **One glance.** The operator can tell what’s on the wall, what’s ready, whether the mic is listening and what the next press will do. Give the entire glass to Live until a distinct item is staged. Keep Go live disabled until then. After sending, clear Ready. Never fill it automatically.
- **The desk owns the content.** Mirror the actual reference, words, edition and credit for each item. Keep the compact face free of a permanent version badge or picker. Show the edition with the full text. A translation selected elsewhere for a later verse must never relabel what was already sent. Manual search stays in the main app.
- **A fixed right-hand control bank.** Undo and Clear on top, full-width Go live in the middle, Prev and Next underneath. Align the two columns. Keep the controls in place while the glass expands. Prev and Next stage adjacent passages in the Trilorah flow. Go live sends the staged item. Keep Clear / Restore distinct from Undo.
- **A raised mic dial.** Let the circle protrude above the left shoulder while remaining attached to the casting. Listening opens input selection, levels, stop and resume. Future real input changes must stay in sync with the desk. Stopping listening only affects Trilorah.
- **Find reference** beside the mic uses recent speech. Try the Joseph example, choose a Genesis passage, review Ready, then Go live. A catch by itself must never project. The three-dot menu holds Catches, Screen, Activity, Appearance and Close. Only offer Song or Follow for destinations that support them.
- **Motion and finish.** Brushed silver, charcoal glass, warm yellow for Live and Trilorah green for Ready and listening. Dark titanium is the alternate. Keep the sculpted key edges, recessed seams and tactile press travel. The earlier button study used roughly 9 px outer and 4 px inner corners. Extend the glass and metal together to read a passage or transcript. Check the first frames for a square edge. Keep keyboard focus, the brief bezel light, mic feedback and reduced motion.

## Quick check

1. On a fresh open, the main sample has John 3:16 live with nothing staged. Tap the verse to expand the frame and switch to Transcript. Collapse it.
2. Next stages John 3:17. Go live promotes it. Undo brings back John 3:16.
3. Open Listening, switch inputs, stop, then resume. Try Find reference and stage Genesis 37:28. The wall should stay on John 3:16.
4. Under the three dots, switch from Main screen to Hall screen. The sample there is Psalm 23:1 in ASV. Return to Main to see its own state.

## Which file is which

Each of the nine [editable originals](originals/) has a matching [browser preview](previews/). The originals are fragments. Use the previews for a working standalone example with the surrounding styles, icons and local state. The browser can remember your choices. Start with a fresh browser profile to replay the defaults.

| File | Role |
| --- | --- |
| [silver-monitor](previews/silver-monitor.html) | Preferred compact Silver Remote. Use this when earlier artwork disagrees. |
| [silver-remote-details](previews/silver-remote-details.html) | Earlier microinteractions and motion |
| [silver-live](previews/silver-live.html) | Earlier Live-only layout |
| [silver-remote](previews/silver-remote.html) | Earlier two-row layout with a prefilled cue |
| [Orbit and Silver](previews/trilorah-orbit-and-silver.html) | Side-by-side design history via the variant picker |
| [Slim studies](previews/trilorah-slim-studies.html) | Orbit Slim, Silver Remote and Mini Deck |
| [Live and Maker](previews/trilorah-live-maker.html) | Single-monitor desk experiment |
| [Frame details](previews/console-frame-references.html) | Chosen shell, cutout, rail and glass |
| [Skin references](previews/trilorah-skin-references.html) | Original skin and hardware board with selections restored |

The separate [Silver rehearsal](previews/skin.html?console&skin=silver), [Orbit rehearsal](previews/skin.html?console&skin=orbit), [four directions](previews/skin.html?directions), [hardware study](previews/skin.html?hardware) and [operator desk](previews/skin.html?operator) are frozen copies of the development lab. The larger Silver rehearsal predates the compact remote. The desk explored a shared Live / Maker screen, holding P to peek and returning after 45 seconds of Maker inactivity with a warning in the last 10 seconds. Changing views must leave the congregation’s output untouched.

## Implementation notes for a future session

The compact prototype draws the housing and microphone trace on canvas. Inspect `paint`, `place`, `morph`, `render` and `act` in the original. The buttons use HTML and CSS, with Lucide SVG icons. The remote demonstrates the behavior with sample data. Real input routing, speech matching, desktop window resizing and output control need current app integration and separate verification. Standalone distribution was deferred.

[console-source.zip](console-source.zip) preserves selected working-tree files from the older app and rehearsal, including uncommitted changes based on Git revision `cb8ca53`. It is a reference snapshot. Extract it in a separate folder for comparison. Never unpack it over a newer checkout. Check the current app before reusing any wiring.

- At capture, `src/console.main.tsx` opened `src/design/screens/Console.tsx`, then `FloatingConsole.tsx`. The larger face lived in `src/ui/console/ConsoleFace.tsx`. The rehearsal used `src/skin/operator/ConsolePopup.tsx`.
- Inspect `src/ui/console/readout.ts`, `desk.ts`, `src/design/screens/useMobileRemote.ts` and `electron/control/consoleDesk.ts` for the desk state. Check output target and delivery status. Some external apps act on Next immediately and only confirm the last send. Verify their behavior before promising a preview or a live readback.
- The older [generated layouts and prompts](earlier-studies/silver-remote/) and [Orbit review](earlier-studies/orbit-release-review.md) are design history. Earlier manual Find, version controls and always-filled Next rows were superseded.

## Reference choices

The frame picks were Raptor for the shell, Alienware ALXMorph for the cutout and side rail, and The Professional for the glass. The skin picks were 01 Vario, 04 Future Audio, 06 9 Series Default, 08 Sony Ericsson Onyx, 10 1176 Classic Limiter, 11 Mixer fader, 13 Sony MDS-S37, 18 Azenis 2 and 20 TECH 1.5.2. Other starting references were [SimpleAmp](https://skins.webamp.org/skin/2dfcaabc735e4c067e6d9cd6f5310de7/SimpleAmp.wsz), [linx](https://skins.webamp.org/skin/c0daa6b90d80b72ea17eff2ef90e5f4c/linx.wsz) and [Logika 2006](https://archive.stardock.com/products/themes/logika/images/logika2006-ss.jpg).

Keep the archive private. The boards contain third-party artwork. The previews, originals, images and source snapshot are excluded from Git. On another computer, extract the personal ZIP and open its `index.html`. The original chat and development server are unnecessary.
