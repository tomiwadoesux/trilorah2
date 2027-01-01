# Rehearsal, 31 Dec 2026: the pop-up console on EasyWorship 8.1

A Sunday-morning run on the owner's Windows PC: the Studio v6 dev build
(`npm run dev`, `v0.5.0-studio.3` working tree) with the pop-up console
pointed at EasyWorship 8.1.120, installed that day, and a verse-heavy sermon
played through the speakers. The operator (Claude, driving the console over
its debug port) pressed Go live, Clear and Next as the catches came.

## What was played

John MacArthur, "Taking the Mystery Out of Knowing God's Will (Selected
Scriptures)", YouTube `SGnHAqu9Geo`, human-made captions. The passage from
3:50 to 15:00 names 14 references in every spoken form ("Psalm 143 in verse
10", "Luke 22:42", "John 5:30, 6:38", "Open your Bible to Psalm 33", "Turn to
Isaiah 46", "1 Timothy chapter 2 verse 3").

The sermon itself could not be heard: Chrome's sound on this PC goes to the
Dell monitor's HDMI audio by a per-app routing (and after that routing was
reset, Chrome produced no audio session at all), and the Claude app's browser
pane was silent too. Windows' own voice (Microsoft David) reading the caption
lines through the default output did reach the room and Trilorah, so the run
used that: 124 caption lines, 14:03:45 to 14:12:50, with Trilorah's input set
to **Device audio (computer sound)**. So this tests the capture → speech →
catch → console → EasyWorship chain with a clear synthetic voice, not a
preacher's cadence or a room microphone.

## Catching (Moonshine Small, device audio)

200 finals. Of the 14 named references, 14 were caught and staged:

| Said (caption) | Caught |
| --- | --- |
| Psalm 143 in verse 10 | Psalms 143:10 |
| Luke 22:42 | Luke 22:42 |
| John 4:34 | John 4:34 |
| John 5:30, 6:38 | John 5:30 only; the chained 6:38 was missed |
| Acts 21:14 | Acts 21:14 |
| Romans, 15:32 | Romans 15:32 |
| 1 Peter 4:2 | 1 Peter 4:2 |
| Colossians 4:12 | Colossians 4:12 |
| Psalm 119 (the psalm) | Psalms 119:1 |
| Psalm 33, verse 6, read to v9 | 33:1, 33:6, then stepped 33:7, 33:8, 33:9 and on to 33:10, 33:11, two past what was read |
| Isaiah 46, 46:9, read to v10 | 46:1, 46:9, 46:10 |
| Psalm 135:6 | Psalms 135:6 |
| Daniel 4:34 and 35 | Daniel 4:34-35, then 4:34, 4:35 |
| Ephesians 1:11 | Ephesians 1:11 (after an "Ephesians null:" detection) |

Three catches had no reference behind them: **Matthew 6:9** (staged from
"Teach us to pray", which is Luke 11:1), **Acts 1:10** at confidence 0.95
(nothing near it in the captions), **Isaiah 46:4** (he said to start in the
middle of verse 9). A separate check at 13:59, a spoken "Open your Bibles with
me to Romans chapter eight, verse twenty eight", was staged within about 5 s.

## EasyWorship 8.1 cannot be driven by the shipped recipe

`controller/recipes/shipped/easyworship.json` was recorded on 7.4.2.12, a
Delphi app whose every control is a window of its own. EasyWorship 8 is a
rewrite ("runs natively on Mac and Windows"; it ships `WebView2Loader.dll`,
`Plugins.zip`, NDI and FFmpeg beside the exe). To UI Automation its main
window is one element:

```
EasyWorship (pid 42712) — 6 elements
Pane  "Live Output"
  Pane  "LayeredWindow" · Pane "autoname_flo_preswin_Main_1" (disabled) · Pane "Panel_Hidden" (disabled)
Window  "EasyWorship - Default"
  Pane  (disabled)
```

`trilorah-inspect.ps1 find EasyWorship.exe name:Scriptures`, `class:TsdImageButton`,
`name:"Go Live"` and `class:TsdCustomIncEdit` all return 0 matches, with
`--all --depth 8` too. So on 8.1:

- every forwarded catch failed at step 1 of `findVerse` after 5.1–5.5 s and
  7–10 tries ("nothing matches role:Pane class:TsdImageButton name:Scriptures"),
  seven times in the run;
- **Clear** failed the same way in 5.1 s, **Next** in 0.7 s;
- **Go live** did nothing and logged nothing: `controller/recipes/host.ts`
  `take()` returns early when the search had failed (`staged === null`), so
  the dispatcher answered "done" and no notice was raised.

It has no classic menu bar either (the inspector's `menu` and the app's
`app_menu` both find none), and the official support site documents keyboard
shortcuts only for EasyWorship 7 (a PDF). It does advertise itself over mDNS
(UDP 5353) for its Remote app, so a network protocol exists; nothing about it
is documented. There is no EasyWorship 8 recipe until one of these doors is
opened: that protocol, 8's hotkeys through `key`, or a way to make its
WebView2 UI expose an accessibility tree.

## The console (FloatingConsole, compact) on a failing app

1. **Go live gives no sign.** With nothing of ours staged in the app, the
   press is swallowed: no error in the console, no notice, no log line.
2. **Clear and Next failures are not shown in the console.** They raise an
   `app-target` notice for the main window's notification centre; the pop-up,
   which is the window the operator is looking at, stayed on "SCREEN Unknown".
3. **Verification is not shown.** Choosing EasyWorship ran the verify in about
   a second, every lookup empty, yet the picker shows "EasyWorship" with no
   mark and the operator learns nothing until the first catch fails.
4. **Follow spoken references switched itself off.** Turned on at 14:03:03
   (label read "On", and catches were forwarded through 14:05:58); by 14:06:31
   the label read "Off" and no later catch was forwarded. Nobody pressed it.
   Only the two Follow buttons dispatch `target.follow`; the cause is not found.
5. **The screen picker stays open** after a screen is chosen, and the
   "Screen" button did not close it on a second press; while it is open it
   covers the catches list (which reached 27 cards).
6. **"SCREEN: Unknown"** is what the live field says for an app whose screen
   Trilorah cannot read. True, but not an operator's word.
7. **Listening stopped silently once.** With device-audio input at about
   13:50, the speech worker reported "Speech fell behind. Close other busy
   apps…" and the mic went off; the console just showed MIC OFF. (Two older
   Trilorah copies, EasyWorship, Chrome and the inspector were running.)
8. **What the computer plays is what it hears.** On device audio the console's
   transcript strip carried the voice call's spoken replies as well as the
   sermon, and one of them said "Psalm 143:10" aloud. Not a Trilorah fault,
   but a rehearsal with a voice assistant on the same speakers is noisy.

## Environment notes

- The 2:13 am dev copy (no window) still holds the control pipe, and the
  0.4.24 copy holds port 8081, so this copy had no CLI and no remote.
- Chrome's per-app audio routing to the Dell HDMI device was removed from
  `HKCU\…\Audio\PolicyConfig\PropertyStore` (backup in the session scratchpad)
  and Settings → Sound → Volume mixer → **Reset** was pressed, which also set
  every app's volume to 100 (the two Electron copies had been at 42 and 36).
  Chrome still produced no audio session afterwards; a Chrome restart was not
  tried.
- Speech model (Moonshine Small), the Vosk number model and the two
  passage-matching models were all present and verified before the run.

Raw material from the run: `tts-run.log` (each line with the time it was
spoken), `trilorah-dev.log` (finals, catches, inspector timings),
`controller.log`, and console screenshots, in the session scratchpad
`C:\Users\Ayotomcs\AppData\Local\Temp\claude\s\927427294239\scratchpad`.

## Rerun on EasyWorship 7.4.2.12, the same evening

EasyWorship 7.4.2.12 (the official "EasyWorship 7" download, the build the
recipe was recorded on) was installed beside 8 and opened; 8 was closed. The
console was pointed at it again, Follow turned on, and Windows' voice read
the captions from 3:50 to 11:40 (14:32:50 to 14:40:30). EasyWorship 7 picked
up the owner's existing profile and schedule.

**The recipe works on 7.4.** Verification found every control in about a
second each. Across the run, with the operator pressing from the pop-up:

| Ability | Times | Took |
| --- | --- | --- |
| findVerse (Scriptures tab + typed reference, staged in Preview) | 14 | 0.5–1.2 s (3.8 s the first time) |
| show (Go Live) | 7 | 0.1–0.2 s |
| clear | 2 | 0.1 s; 1.8 s when it also lifted the Clear switch after a show |
| restore (Go Back) | 1 | 2.8 s |
| next / previous on a three-slide verse (Isaiah 46:1 HCSB) | 3 | 0.1 s each; the slide counter moved 1→2→3→2 |
| next / previous on a one-slide verse | 8 | refused in 0.4–0.6 s: "the control is disabled right now" |

Catching: 150 finals; the same 14 references, the same reading-along through
Psalm 33 (again two verses past what was read), the same stray Acts 1:10, plus
one new stray (Judges 9:42-43, after the reading had ended, from the voice
call's own replies). The first reference went wrong this time: "In Psalm 143
in verse 10" was heard as "100 and 43 in verse 10" and caught as **Hosea 14:3**
(0.88) then **Hosea 14:10** (0.95); both were typed into EasyWorship.

**Hosea 14:10 went live by itself.** Staged in EasyWorship at 14:32:56, it was
shown at 14:33:06 with no press from the operator (`did show in 0.2 s`).
Auto mode cannot do that (`autoMode.decide` runs with `manualOnly: true`), the
grace window only arms a preview, and the log carries no command line. The
only words heard in that second were the sermon's "He didn't say, help me
find your will", so the voice-command engine is the place to look. On a
Sunday this is a wrong verse on the wall, with nobody having pressed anything.

Smaller things seen on 7.4:

- A second Go live with nothing new staged in the app did nothing and said
  nothing (same as finding 1 above).
- Romans 15:32 and Colossians 4:12 reached Trilorah's preview without a
  `🎯` detection and were never typed into EasyWorship, so a Go live at that
  moment would have staged them first; the other twelve were typed as heard.
- The reading-along staging runs ahead of the reader: when the preacher
  reaches verse 9, EasyWorship's Preview already holds verse 10, and a Go live
  then shows the wrong verse (it did, at 14:39:05: Psalm 33:10).
- "Find ref" in the compact console is a search of the last words heard, not
  a box to type a reference into; it answered "No matching passage found".
  There is no way to type a reference from the pop-up.
- The picker's "!" on EasyWorship, earned against 8, was still there after
  the clean verification against 7.
- Follow stayed on for the whole rerun; its switching itself off in the
  first run was not reproduced.

Corrections to the console list above, from the rerun: finding 3 is a stale
mark rather than no mark (the picker does show "!" after a failed
verification, with no words, and did not clear it after a clean one); finding
4 happened once and could not be reproduced.

Raw material: `tts-run-2.log`, `controller.log` (22:31 onwards) and
`console-9.png` to `console-14.png` in the same scratchpad.

## The owner's list, worked through the same evening

The owner asked (by voice, before sleeping) for: the Go live that "clicks on
some other things in the schedule", tests with Nigerian preachers, a console
that can be widened, the console's silences, and a way to add Trilorah's
songs to EasyWorship from the console.

**Go live sent a schedule item: reproduced and fixed.** With an item selected
in EasyWorship 7's schedule (as in every real service) and a verse typed by
Trilorah into the Scriptures search, Go Live put the *schedule item* on the
wall ("VRC Address", then "1 Peter 2:9"), not the verse: EasyWorship's Go
Live acts on whichever pane was last pressed, and typing by message never
moves that off the schedule. Enter in the search box did the same. A click
posted to the search box by message, before Go Live, makes the Scriptures
pane the active one: the verse went live with the schedule still selected.
`show` in `controller/recipes/shipped/easyworship.json` now presses the
search box and then Go Live; verified twice from the console (Galatians 4:12
with "VBC Address" selected), 1.9 s the first time, 0.3 s after.

**Real voices through Edge.** Chrome never produced sound, but Microsoft
Edge does (InPrivate, `--autoplay-policy=no-user-gesture-required`), so two
real-voice runs followed, both with the console on EasyWorship 7, Follow on,
and the operator pressing Go live:

- MacArthur's own voice (same sermon, 3:45–5:30): Psalm 143:10 ✓ (0.95),
  Luke 22:42 heard first as **Luke 22:13** (0.95), then ✓.
- Pastor E. A. Adeboye, "Subduing the Flesh" (`eUXX7jsg81g`), 0:00–11:30,
  Nigerian English at a Holy Ghost Service: 160 finals. Caught and typed into
  EasyWorship: 1 Corinthians 9:24 ✓ (his text; read along 25–27 ✓), Matthew
  10:36 ✓, Genesis 37:1-20 ✓ (first heard as Genesis 33), Genesis 4:1-9 ✓,
  Joshua 7 ✓ (7:1), James 1 ✓ (he said 1:13-15; the range was missed),
  Hebrews 12:15-17 ✓, Ephesians 4:11 ✓. Wrong: "Judges chapter 15 from verse
  9-13" became **John 15:9-13** at 0.95, then Judges 10:7. Typing took
  0.7–1.7 s, Go Live 0.2–0.3 s.
- A synthetic "Turn with me to John chapter three, verse sixteen" was heard
  as "turn wither three to three to three · verse sixteen", and the bare
  verse 16 was staged as **Judges 9:16**: a verse number with no book inherits
  the last book heard, which here was a stray.
- A race the operator cannot see: the Go live for Genesis 4:1-9 landed as
  John 15:9-13 went into Preview, so the press sent the newer, wrong verse.
  Go live takes whatever is staged at that instant.

**What took Hosea 14:10 live.** Not auto mode (manual-only), not the grace
window (never armed), no `🔴 Pushing to LIVE` line, so not Trilorah's own
wall at all. The remaining door is a `live.take` straight to the app host:
the console's button, the main window, or the paired phone remote, which
speaks the same dispatcher as `remote` (`electron/main.ts`, `viaControl`).
The owner was awake and the phone remote was paired; the log does not say
who pressed. `commandHost.take` now logs who asked.

**Console changes, all in this tree, typecheck clean:**

- `controller/recipes/host.ts`: a Go live whose search failed now raises
  "EasyWorship has nothing of ours to show: its search for X did not land"
  instead of returning in silence.
- `electron/main.ts`: every app failure (`onProblem`) is also sent to the
  console as an `on-control-note` of kind `err`, so the pop-up shows it in
  its status line; `Console.tsx`, `preload.ts` and `api.d.ts` carry the kind.
- `src/ui/console/readout.ts`: an app with nothing sent yet reads "Sent ·
  Nothing yet" instead of "Screen · Unknown".
- `src/design/screens/studio6/StudioConsole.tsx` (the pop-up this build
  runs), and the silver `FloatingConsole.tsx` / `SilverRemote.tsx` behind
  `?skin=silver`: the screen picker folds away once a screen is chosen; a grip
  on the right edge (`.sc-widen`, `.tc-widen`, `.sr-widen`) drags the window's
  width through a new `resize-console` IPC (`main.ts`, `preload.ts`), since a
  transparent frameless window has no edge of its own on Windows. Checked on
  the live console: 768 → 918 → 768 px by drag; picker folded on both choices.
  The Studio console's bar caps at 880 px (`console.css`, `.sc`).
- Tests: `controller/recipes`, `electron/control/dispatcher`, `consoleReadout`
  pass; `socketServer.test.ts` fails only because the 2:13 am dev copy holds
  the control pipe.

Not done: the Follow self-reset (not reproduced since). The song flow was
built later the same night: see the last section.

**Songs from the console into EasyWorship: what it will take.** EasyWorship 7
keeps songs in `Songs.db` + `SongWords.db` (SQLite, under
`Public\Documents\Softouch\EasyWorship\Default\v6.1\Databases\Data`), the
same files `electron/importers/easyworship.ts` already reads; a slide break
is a blank line in the words. Its New Song editor opens from the Songs tab's
"+" menu, which answers only a real click and whose menu items are not
exposed to UI Automation, so the route is either (a) the editor driven by
messages once it is open (title box, words box, OK: to be mapped with the
inspector), or (b) writing the two databases and having EasyWorship refresh
its Songs list, which must be tested against a live EasyWorship. On the
console side: a search box over Trilorah's song library in the Song panel,
a lyrics peek, and "Add to EasyWorship" → a new `addSong` ability
(`controller/recipes/schema.ts`, `runner.ts`, `host.ts`) with `$title` and
`$words`. Proposed as its own task.

## Songs from the console into EasyWorship: built, same night

The owner's ask: search Trilorah's songs from the console, peek at the
words if wanted, press "Add to EasyWorship", and have the song in
EasyWorship's library ready for Go Live. Fast.

**What is there now.** The Studio console's Song panel searches Trilorah's
library by title or a line of the words (`song.search`), lists hits with
their slide counts, opens the words on a peek, and "Add to EasyWorship"
sends a new `song.add` command (`shared/control/schema.ts`) → the dispatcher
→ `recipeHost.addSong` → the recipe's `addSong` ability → then `findSong`
stages the new song in EasyWorship's Preview → Go live puts it on the wall.
Verified end to end from the console three times on EasyWorship 7.4.2.12,
with a schedule item still selected:

| Song (slides) | addSong | findSong | Go live | On the wall |
| --- | --- | --- | --- | --- |
| Holy, Holy, Holy (2), first build | 21.0 s | 0.2 s | failed: `show` looked for the verse box | — |
| Blessed Assurance (2) | 13.8 s | 0.2 s | `showSong` 0.2 s | ✓ clean words |
| It Is Well With My Soul (2), editor steps scoped | 9.9 s | 0.3 s | `showSong` 0.2 s | ✓ clean words |

**Go live on a song needed its own ability.** `show` (the schedule fix
above) presses the verse search box before Go Live; while the Songs tab is
up that box does not exist, so the first Go live spent 5.5 s searching and
then said "did not show". `showSong` in the recipe presses the *song* search
box, then Go Live; `host.ts` remembers whether what is staged is a song and
picks it. Verify leaves `showSong` alone (its box is checked under
`findSong`, its Go Live under `show`).

**Typing the words: what the editor would and would not take.** The Song
Editor (`TForm_PresentationEditor`) has a real edit control for the title
(`TsdEdit`) and a custom-drawn box for each slide's words (`TsdOutlineEdit`:
one window for all slides, the newest one active).

- Sent one character at a time (the recipe's usual typing, each key waited
  for), the editor took about 80 ms a character in either box: after every
  sent message the app runs its idle round. A four-line slide took 9–11 s.
- The title box takes the whole title in one message (`EM_REPLACESEL` after
  select-all, read back with `WM_GETTEXT` to check).
- The slide box ignores `EM_REPLACESEL`, `WM_PASTE` and the Ctrl+V character,
  answers nothing to `WM_GETTEXT`, and makes its line break on the Enter
  *key-down*, not the carriage-return character.
- Posted (not waited for), the app takes the characters back to back, about
  25 ms each, but a posted key-down comes back through the app's own
  TranslateMessage as a second, lower-case character (the first Holy, Holy,
  Holy went into the library as "hHoly, Holy, Holyoly, holy, holy" with
  slides to match).
- What ships (`trilorah-inspect.ps1`, `type --message --fast`): try the
  one-message route and read it back; else post only the character message
  for each character and the Enter key-down/up for a break, then watch the
  box's system caret through `GetGUIThreadInfo` until it has stood still for
  300 ms, so the next step's sent messages cannot land mid-typing. A
  four-line slide now takes about 2 s.

**Finding the controls was the other half.** A search of the whole app for
a button by name took 3–6 s a step while the editor was open; the editor's
steps are now `within: TForm_PresentationEditor` (UI Automation starts from
the editor window), which took Blessed Assurance's 13.8 s to It Is Well's
9.9 s. Of what is left, the "New Song" button is still found across the
whole app (measured once at 6 s) and two fixed waits cost 2 s: the next
speed-ups, if 10 s is still too slow for a two-slide hymn.

**Left in the owner's EasyWorship library by the tests** (not removed; the
owner decides): the garbled "hHoly, Holy, Holyoly, holy, holy", a
"Trilorah Test Song", and a stray collection "Folder > Collection"; plus
correct copies of Amazing Grace, Blessed Assurance and It Is Well With My
Soul added by the real flow.

Tests: `runner.test.ts` checks the `--fast` flag reaches the inspector for
the steps that ask for it; `npx tsc -b` clean; 95 tests pass across
`controller/recipes`, `electron/control/dispatcher`, `consoleReadout`,
`songMatch`. Nothing committed.

## The online directory in the console (1 Jan 2027, early)

"Now I want Trilorah's directory of online songs": the owner meant the
catalogue behind the desktop's Add song, not the 13 hymns seeded in the
local library. That catalogue is LRCLIB (`electron/songs/lyricsSearch.ts`,
keyless, every listed hit has words), reached from the console through the
same `window.api.songs.searchLyrics` / `getLyrics` the desktop uses.

The Song panel (`StudioConsole.tsx`) now searches both: Trilorah's own songs
answer as before (220 ms after the typing pauses), and 450 ms after it the
online directory answers underneath, up to eight hits with their artists,
minus any title the local list already has. A peek fetches the words and
cuts them into slides with `splitLyrics` (blank lines between stanzas, four
lines a slide, as the desktop does); "Add to EasyWorship" does the same and
hands the slides to `song.add`. "Not found" online shows as nothing;
offline or busy shows LRCLIB's own sentence; nothing anywhere shows
"Nothing for “…” in Trilorah's library or the online directory."

Tried live: "Way Maker" listed eight recordings in 1.4 s (Christafari,
Priscilla Bueno, Sinach, Mandisa…). Sinach's peek showed the fourteen
slides the words cut into; Add wrote all fourteen into EasyWorship 7 and
staged the song 65 s after the press, and Go live put it on the wall.
That 65 s is the open item: the recipe runs one inspector process per
step, and a fourteen-slide song is thirty steps, each paying a PowerShell
start before it finds anything. One process for the whole song (or a
persistent inspector) is the next speed-up; the typing itself is now about
2 s a slide.

Two of its fourteen slides went in wrong: slide 5 ended "whiThat is" and
slide 6 "hipl wors". The caret-stillness wait had ended during a pause in
the editor (it slows as slides pile up: one late slide took 10 s to type),
and the next slide's step *sent* a Home key to the box, which jumped ahead
of the characters still posted and moved the caret under them. The fast
route no longer sends Home (select-all alone serves the one-message route,
and the slide box ignores it); everything that reaches the box is then
posted, and posted messages keep their order, so the wait is only for
timing. Re-checked with six slides typed back to back into a fresh editor
(36 s, about 6 s a slide including the two finds): slides 3–6 read in full
and in order on the screenshot, 1–2 sat above the fold. The editor was then
cancelled, so nothing from this check is in the library.

Left in the owner's library by this test: "Way Maker" (Sinach's words,
14 slides, slides 5 and 6 garbled as above).

## The words were going into the label (1 Jan 2027, later)

The owner, looking at EasyWorship: "what it does now is writing in the
title label panel, not the actual song text box — and if it pastes the
lyrics in there, as long as the format has a line after each verse, it
sorts itself." Both true, and the second is the whole answer.

Every slide row in the Words view has a *label* line and, under it, the
slide's words. The editor opens with the caret in the first slide's label,
so everything typed so far went into labels: the Preview list showed it
(labels are drawn bold there), the wall would not. Every song the console
added before this (Amazing Grace, Holy, Holy, Holy, Blessed Assurance, It
Is Well With My Soul, Way Maker) is in the library with its words in the
labels and empty slides.

Found on the real editor, by posting messages to the words box:

- A click 40,30 px into the box lands in the first slide's words and gives
  the box keyboard focus. A posted Down key also moves the caret there but
  leaves the box without focus, and a paste then does nothing.
- Typed blank lines do not split slides; the box ignores `WM_PASTE` and the
  Ctrl+V character. A real Ctrl+V does split them — one slide per stanza,
  as the owner said — and can be given from outside by joining the app's
  input queue (`AttachThreadInput`), marking Control down in its key state
  (`SetKeyboardState`) and posting the V key. There is nothing to read back
  afterwards (a background window reports no caret; the box answers no text
  message), so the paste is trusted once the app has pumped its queue.

`addSong` is now: New Song → title (one message) → click 40,30 → paste the
whole song with a blank line between slides → OK. No per-slide steps.
Recipe additions for it: `at: "x,y"` on a press (pixels from the control's
corner), `paste: true` on a type (`--paste` in the inspector), `$words`,
and `key … via: "message"` (kept, unused by EasyWorship now). From the
console, Rock of Ages (2 slides) was in EasyWorship's library and staged
10.9 s after the press and went live on the wall with its words on the
slide, not in the label. By hand, a three-stanza paste took 14 s end to
end, most of it four PowerShell starts and the 1.2 s wait for the editor.
