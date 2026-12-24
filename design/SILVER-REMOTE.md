# Trilorah Silver Remote

The compact Silver Remote is the default floating console and the default console rehearsal. The design archive records the earlier exploration. Its instruction to park the design predates approval to integrate it.

## Continue the design

> Read `design/SILVER-REMOTE.md` and continue the compact Silver Remote in the shared popup and rehearsal. Preserve the originals in `design/future-console/`.

For the current implementation, open **Console → pop out** in the development app. For a rehearsal with sample data, run `npm run dev:skin` and open **Open console rehearsal** or `/skin.html?console&skin=silver` on the development server. The rehearsal can run independently of microphones and projectors.

The [offline gallery](future-console/index.html) contains the [approved design study](future-console/previews/silver-monitor.html), earlier alternatives and [editable originals](future-console/originals/). A portable copy is in `~/Documents/Trilorah Future Console.zip`. These are local reference materials. The gallery and ZIP are frozen at the design stage. Continue in the source files below.

## Where to make changes

| Area | Files |
| --- | --- |
| Shared controls and interactions | [SilverRemote.tsx](../src/ui/console/SilverRemote.tsx) and [remote.css](../src/ui/console/remote.css) |
| Metal, glass, raised dial connector, sizing and waveform | [remoteCasting.ts](../src/ui/console/remoteCasting.ts) |
| Desktop popup and microphone | [FloatingConsole.tsx](../src/design/screens/FloatingConsole.tsx), [Console.tsx](../src/design/screens/Console.tsx), [electron/main.ts](../electron/main.ts) |
| Rehearsal data and controls | [ConsolePopup.tsx](../src/skin/operator/ConsolePopup.tsx) |
| Live, Ready and recovery | [desk.ts](../src/ui/console/desk.ts), [readout.ts](../src/ui/console/readout.ts), [useMobileRemote.ts](../src/design/screens/useMobileRemote.ts), [consoleDesk.ts](../electron/control/consoleDesk.ts) |

The face uses native buttons, CSS and small SVG icons. Canvas draws the casing and audio trace. Keep the controls stationary while the glass and lower shell expand together. The desktop frame grows before the animation and shrinks after it. Honor reduced motion.

## Operator behavior

- Give Live the full display until a distinct item is staged. A translation change on the same verse is a distinct item. Show both editions in that case. An expanded passage shows the actual edition and available credit.
- **Listening** selects the input and stops or resumes Trilorah capture. The main app and popup share the choice. The rehearsal simulates levels and device changes.
- **Find ref** checks recent speech. **Stage** prepares a result. On Trilorah, **Prev** and **Next** prepare adjacent verses. **Go live** sends the reviewed item. Reject a stale selection. Incoming catches and transcript updates leave a reviewed selection alone.
- **Clear** hides the output and **Restore** reveals it. **Undo** brings back the previous item and reading page. Protect black and logo screens from accidental changes.
- When controlling another app, the destination and the last successful send are the available evidence. Navigation acts on that app. Verify each adapter before using it during a service.
- Access the larger control surface through **More → Appearance → Full console**. In the desktop full console, open the activity area and choose **Use Silver Remote** to return.

## UI Checklist Review

### Top 3 Priorities

1. Prevent an unintended send. Ready and Go live now follow the desk selection, and a later desk change invalidates a stale request. Recheck these safeguards after control changes.
2. Preserve context during a service. Check the [same verse in two editions](references/chassis/operator-study/compact-built/trs-remote-ready.png) and the transcript when opening the console mid-service.
3. Verify the active input on real hardware. The [input selector](references/chassis/operator-study/compact-built/audio.png) was exercised with simulated devices. Rehearse a mixer swap and pause/resume with the intended sound equipment before live use.

### Findings by Category

**Getting Started** — Pass. Live occupies the glass until the operator stages an item.

**Typography** — Pass. The [compact view](references/chassis/operator-study/compact-built/next.png) gives the references priority. Open a reference to read the full wording and edition.

**Layout** — Pass. Controls stayed reachable at rehearsal widths from 320 pixels to desktop. The [narrow view](references/chassis/operator-study/compact-built/mobile-audio.png) puts the glass below the keys.

**Color** — Pass. Labels, distinct symbols and position reinforce yellow Live and green Ready.

**Style** — Pass. The raised dial, sculpted edges and stationary controls remain aligned when the lower glass expands.

**Imagery** — Not applicable. The hardware is drawn at runtime.

**Elements** — Pass. Focus returns to the opener on Escape. A disabled Go live prevents an empty send. The mic has a separate off state.

**Tactics** — Hardware verification remains open. Test a real microphone, projector and any third-party destination in a rehearsal.

### Summary

The strongest feature is the distinction between a reviewed cue and what the congregation sees. Keep the desk and projected slide styling independent of this popup. Standalone distribution is deferred.

Run `npm run build` and then `node_modules/.bin/electron scripts/console-ui-smoke.cjs` to exercise the built floating window with an isolated test bridge. The main behavior tests live in `src/lib/consoleReadout.test.ts` and `electron/control/consoleDesk.test.ts`.
