# Shipped recipes

Recipes we write for the apps churches already use, so most churches never see
a teaching step. One JSON file per app, in the format of `../schema.ts`,
recorded with the four-question teacher (`controller/cli/teach.ts`) against
the real app and then trimmed by hand.

Recorded at the owner's Windows PC on 2026-11-23, each verified with
`verify` and run through `perform` against the real app:

| File | App | Abilities | Notes |
| --- | --- | --- | --- |
| `easyworship.json` | EasyWorship 7.4.2.12 | findVerse, findSong, show, showSong, clear, next, previous, restore, addSong | Driven by messages to its controls' own windows (`via: "message"`): no pointer, no bringing it forward. Enter in its scripture box would send the verse live, so the recipe types without Enter — Preview shows the passage on the last key-up. Go Live acts on whichever pane was last pressed: with a schedule item selected (every real service), it sent that item, not the typed verse (seen 2026-12-31 on 7.4.2.12, the owner's "it clicks on some other things in the schedule"), so `show` first presses the search box by message and then Go Live. `addSong` (31 Dec 2026, reworked 1 Jan 2027) writes one of Trilorah's songs into its library through its own Song Editor (`TForm_PresentationEditor`, which the editor steps name as `within` so the search does not walk the whole app): the "New Song..." button under the song list (its tooltip is its name) opens the editor by message; the Title box, the topmost `TsdEdit`, takes the title in one message (`fast`: EM_REPLACESEL, read back); the Words view is one `TsdOutlineEdit` whose first slide opens with the caret in its *label* line, so a click 40,30 px into the box (`at: "40,30"`) puts it in the slide's own words and gives the box keyboard focus; then the whole song is pasted (`paste: true`: the text on the clipboard, Ctrl+V posted with Control held in the app's key state), and the editor cuts it into slides at the blank lines itself, as it does for a person pasting; OK saves. Typed blank lines do not split slides and the box answers no paste message, which is why it is the key. The song is then staged through `findSong`, ready for Go Live. `showSong` (also 31 Dec 2026) puts a staged song live from the Songs pane: it presses the song search box, not the verse box, which is not there while the Songs tab is up, then Go Live. | The next/previous arrows under Live have no name or steady path; they are `class: TsdImageButton` `within: TFrame_LivePreview`, `which: rightmost` / `leftmost`, and grey (refused in 0.4 s) when there is no such slide. Its Clear is a switch that stays on and hides whatever is sent live after it, so the recipe says `clearStaysOn` and Trilorah lifts it after its next show. If the operator lifts Clear by hand in between, that next show would switch it back on — Trilorah cannot read the switch. `restore` is its Go Back button, which appears above Live only after something went live from the library, so sound check does not look for it. |
| `zionworx.json` | ZionWorx 4.1.1 | findSong, show, clear, next, previous | Delphi like EasyWorship, so every step is a message to the control's own window (`via: "message"`): no pointer, no bringing it forward. Its controls carry no names, so every step is a path + window class. Typing by message filters the song list but selects nothing, so findSong presses the top row of the list (`at: "top"`) before show. Show is "add to playlist and present immediately". Next/previous exist only while something is presented (refused in 0.4 s otherwise). Its curtain is a toggle, so `clearStaysOn` lifts it on the next show. Rehearsed through Trilorah 2026-11-28: findSong 1.0 s, show 0.3 s, next/previous/clear 0.2 s. |
| `pewbeam.json` | Pewbeam 2.8.3 | findVerse, show, clear | A web-style app with good accessibility names. Typing a reference and Enter previews the verse; Escape then Enter puts it on the output; CLEAR takes it off (that button's name flips to "Show scripture again" while clear, so verify reports it missing then). No next/previous: its own API and OSC list `next`/`prev` as "still being wired through", and its Previous/Next buttons step the queue, not the chapter. No findSong: the Songs tab was not exposed to UI Automation on this PC. Its HTTP API (port 8080: /api/status, /api/health, /api/control) reports state but cannot pick a verse. |
| `mediashout.json` | MediaShout 7.7.1 | findVerse, show, clear, next, previous | A verse goes through its Bibles panel: open it (a real click — the toolbar button answers an accessibility press and opens nothing), type the reference, Insert Bible (adds the verse to the script as the selected cue), close the panel; show is Fire selected page. Each verse therefore adds a cue to the script. No findSong yet: its Lyrics panel closed itself when Enter was pressed in the song search, before Insert Lyrics could be read. MediaShout froze outright once on the sample script; a new blank script behaved. The trial's Activation Wizard appears on every launch. |
| `presenter.json` | Presenter (WorshipTools) 2026.1.14 | findVerse, show, clear, next, previous | A web-style app with ids on its boxes. The Passage box lays a reference out as slides; clicking the first slide puts it on the audience output; Right/Left step a multi-verse passage; F10 clears the slide content. No findSong: opening a song from its Songs search lands in the song editor, and presenting a song means adding it to a service first. Its WEB Bible wants "Psalms", not "Psalm" ("Psalm 23:1-3" finds nothing). The show step aims at the first slide, which exists only after a passage is laid out, so verify reports it missing on an idle Presenter. Needs the church's WorshipTools sign-in once. |
| `proclaim.json` | Proclaim 4.22 | show, clear, next, previous | Proclaim presents an order of service, not a search: ON AIR goes live from the selected item (and OFF air if pressed again), arrows step, the Blank quick screen clears. No findVerse/findSong: a verse is added as an item (Ctrl+Shift+O, On-Screen Bible, type the reference) in an editor whose controls carry no names or ids, so there is no steady cue to type into yet. On a one-monitor PC its full-screen output covers the window, so Blank could not be watched working. |

ProPresenter and OpenLP need no recipe: both have an API, and
`controller/propresenter` and `controller/openlp` drive them through it
(door 1). Each appears under **screen** by itself whenever its API answers.
(OpenLP's UI Automation was tried first: every lookup took 40–80 s on an
ordinary laptop and its tree went dark for minutes at a time; its API on port
4316 answered in milliseconds.)

Still to record: PowerPoint.

## Rehearsed with a spoken sermon (2026-11-27)

A practice sermon was spoken through the speakers while Trilorah listened and
EasyWorship, ProPresenter and MediaShout were the target in turn; takes, next
and clear came from the CLI. What it taught us, and what changed:

- Detections never reached the target app before: a preview staged by speech
  went to Trilorah's own wall only, so a take put nothing in the app. The main
  process now forwards every preview to the target host (its own search runs),
  and takes go where the preview went.
- Two detections and a take in quick succession interleaved their clicks in
  MediaShout (the Fire press landed while the Bibles panel was still being
  typed into, and the host called it live). The recipe host now runs one
  ability at a time, in the order asked, and a reference staged over one whose
  search has not started yet replaces it — only the latest is typed.
- On an ordinary PC each inspector call cost 20–45 s that morning, so a verse
  through a clicked app reached the screen two to three minutes after the take.
  That afternoon the Windows inspector became a server kept alive for the
  session, searching inside the app with one call and remembering the controls
  it found (`controller/README.md`); the recipe host runs one ability at a time,
  verification waits while an ability runs, a press waits a few seconds for a
  control that is not there or not enabled yet instead of failing, and the app
  is given Trilorah's own words for the reference ("Psalms 23:1", not the
  "Psalm 23:1" that MediaShout's box offers to complete and spends the Enter
  on). Measured against MediaShout afterwards: a spoken or typed reference is
  staged in the app 13–16 s later (its waits and panel included), and the take
  is on the wall in 0.3–1.2 s, clear in 0.3–0.6 s.
- KJV text carries `{supplied}` and `{lemma: note}` braces; ProPresenter was
  shown them raw. The message now gets the plain wall text
  (`shared/scriptureText.ts`).
- Local Whisper on that PC was too slow for live speech and misheard
  references ("John 360"), so the passage matcher staged verses the preacher
  never named; the controller did the right thing with them, but the speech
  side needs a smaller model or Deepgram there.

- That evening EasyWorship was moved off the pointer altogether. Its controls
  are windows of their own, and a click or key handed to the window directly is
  taken as the real thing: staged in Preview 1.6 s after the command (4.9 s the
  first time, while the inspector finds the box), live 0.2–0.3 s after the
  take, next and previous 0.2 s each, with the operator's mouse and the window
  in front left alone. Next and previous had never worked before. The run also
  showed two faults: the inspector had remembered the Songs search box and went
  on typing verses into it after the tab changed (hidden, but alive), and a
  verse taken after a clear stayed hidden behind EasyWorship's Clear switch.
  Both are fixed and in the tests.

A taught recipe for the same app in Trilorah's data folder wins over the
shipped one — the church's own screen beats our guess about it.
