# Studio screen: what the owner has decided

The Live screen in the app is built from this file and the canvas parts.
Where this file disagrees with the v6 handoff, this file wins. Nothing is
built into the app for a component until its section here says **decided**.

- Canvas: https://claude.ai/artifact/36jmYBKpJ4Qrt6SJfXpn3D
- Canvas source: `design/studio-canvas/` (`parts/` is one file per region of
  the screen, `studio.css` is the stylesheet, `node design/studio-canvas/build.mjs`
  rebuilds the boards)
- Phase order for the app work: [STUDIO-V6-MIGRATION.md](STUDIO-V6-MIGRATION.md)

## How an entry gets here

The owner says something in chat, or comments on a piece of the canvas and
sends it to Claude. In the same turn it is written here: the owner's words
(typing slips cleaned, meaning untouched), what it means for the build, and a
status. The same decision goes on a sticky on the canvas. Statuses: **open**
(asked, not settled), **decided**, **built** (in the app).

## The whole screen

### 2026-12-24 · The layout is approved · decided

> This is the screen we want to use.

Said about the v6 Live view in its Verses state at 1600×920. Keep: toolbar
58px across the top; library on the left at 38%; Live output on the right,
largest, with the exact output border; a 145px dock along the bottom split
Ready 34%, Matches 17%, Schedule 15%, Listening 34%.

### 2026-12-24 · Every component inside it is open · decided

> In artifacts we will design the components to put in this screen, because
> the layout is good but everything else is just out of place.

No component design from v6 is approved. Each region is redesigned on its own
board on the canvas, and the assembled Live screen board shows the result.

### 2026-12-24 · What is said must reach the build · decided

> My conversation that you will be putting in the Claude artifacts should be
> saved somehow, so that when implementing the actual screen it will actually
> be like what I have said.

This file is that record. The app screen is implemented from the canvas parts
and this log, never from the raw v6 prototype.

## Icons

### 2026-12-24 · Nubo is the icon pack · decided

> nubo.davidumoru.me icon pack to use.

Every icon comes from `@nubo-icons/react`, which is already the app's pack
([ICONS.md](../ICONS.md)): Line by default, Duo on the selected control. v6's
pixel tiles and its hand-drawn icons are dropped. On the canvas every icon was
re-rendered from the pack; none is drawn by hand.

Stand-ins Claude picked where v6 had its own drawing. **Open**, the owner has
not reviewed them:

| Where | Nubo icon | Why |
| --- | --- | --- |
| Live (toolbar) | Wifi | the app's existing "broadcast" mapping |
| Matches (dock) | Sparkle | Nubo has no waveform |
| Enlarge Live output | Maximize | |
| Go live | Play | |
| Shift + Enter hint | CornerDownLeft | |
| QR code | SquaresFour | the app's existing "qr" mapping |
| Collapse library | PanelLeft | |
| Light / Dark | Sun / Moon | |
| Shortcuts | Keyboard | |
| Blackout | Square | |

## Library, Verses

### 2026-12-24 · A verse row is one line · decided

> The bar for the verses shouldn't be more than one line. If it's more than
> one line, it should just be one line then dot dot dot. Nothing should even
> reveal it when you click on it.

Said on a voice call; the recogniser heard "toolbar" and "you should not do",
read here as the verse rows and the closing sentence. Each row is 48px, one
line of text, cut with an ellipsis. No hover expansion, no press expansion, no
tooltip carrying the verse text. The full verse is seen in Ready or on Live.
The 48px height is Claude's pick, **open**.

### 2026-12-24 · No buttons on the right of a verse row · decided

> Remove the buttons on the right side of the scriptures too, the plus button.

The plus (add to schedule) and the bookmark are out of the row. A row is its
reference, its one line of text and the Live mark. **Open** as a result: a verse
now reaches the schedule only from the Schedule view (its reference list still
has a plus and drag), and nothing saves a verse, so the Saved list in the
Verses menu has no way in.

### 2026-12-24 · The Live row: orange reference, bold text, the Live icon at the right · decided

> When it's live, I don't like how it looks. The left panel and the left line
> and the line. I don't like how the live looks when one line is live.

> The live, make it look better when it shows one is live.

> I don't like any of these, man. A, B and C look like AI slop. The screen
> looks good, but A, B and C look like AI slop.

> I like D and F. But when it's D, it should just be the Psalm 23:1 that is
> orange, not the main text. And when it's F, it should also show that icon
> by the right.

All said on a voice call, over four rounds. Removed from the Live verse row:
the tinted background, the 2px line down its left edge, and the red rule
under it. Three marks were then drawn and turned down together: A (the
reference in a solid red block plus the word LIVE in red capitals), B (a solid
red LIVE label) and C (the solid red reference alone). Claude's reading of what
made them slop, not the owner's words: filled colour blocks and an uppercase,
letter-spaced label are the status-badge vocabulary of every generated
dashboard. Nothing on this screen is marked that way. Three quieter drawings
followed (D: the verse text in the live colour; E: a lamp in the gutter; F: the
Live tab's icon at the row's end), and the owner settled it from D and F.

**The Live verse row:**

- The reference ("Psalm 23:1") is in the live colour.
- The verse text stays ink and goes bold (560).
- The Live tab's own icon sits small (15px) at the row's end, in the live
  colour. The same drawing means "live" in the toolbar, so it is not a new sign.
- Every other row's text steps back to grey while something is live. When
  nothing is live, all rows are bright again.
- No background, no lines, no block, no word.

Still **open**: the Schedule list uses the old Live look (tint and left line),
and so does a prepared (Ready) verse row, which v6 draws with a green tint and
left line. The owner spoke about the Live verse only; whether those follow is
not settled.

### 2026-12-24 · No chapter row: the passage lives in the search bar · decided

> Remove the arrows, the left and right arrow by the KJV button. The Psalm 23,
> I don't know why it's a button. It shouldn't be a button now. Even when what
> is on the screen is on the screen, it should be in the search bar, not there.

Said on a voice call. The row under the search bar is gone: no previous and
next chapter arrows, and "Psalm 23" is neither a button nor a heading of its
own. The passage being shown is the text in the search bar, and typing there
is how the operator goes somewhere else.

**Open**, all Claude's picks because the row they sat on no longer exists:

- The version picker (KJV) now sits inside the search bar, at its right end.
- The bar is drawn showing the chapter in the list ("Psalm 23"). Whether it
  should follow the verse on Live instead ("Psalm 23:1") is not settled.
- With the arrows gone, the next chapter is reached by typing. No key for
  next and previous chapter has been chosen.

### 2026-12-24 · No "/" hint: typing anywhere goes into the search bar · decided

> Remove this from by the side of the KJV. Not that, the opposite looking one.
> Normally on this thing you just have to start typing, then it starts typing
> in there.

Said on a voice call, after a "\" was typed in chat by mistake; "the opposite
looking one" is the "/" key hint in the search bar. The hint is gone. The
behaviour to build: with the Live view open, the operator starts typing and
the letters go into the search bar, with no key to press first. **Open** for
the build: typing must not steal Space (enlarge Ready), Enter, Shift+Enter or
the arrow keys from the key model.

### 2026-12-24 · The chapter stands in front of every verse number · decided

> In front of the 01, 02, 03, put Psalm 23 in front of it. So even when they
> search, the Psalm 23 is still there by the left side of the number.

Said on a voice call. Each row leads with its full reference, so the operator
always sees which chapter the list is, whatever the search bar holds. Drawn as
"Psalm 23:1", the way a reference is written everywhere else on the screen,
instead of "Psalm 23 01"; that spelling is Claude's pick, **open**. For the
build: the reference column is as wide as the longest reference in the list,
so the verse text starts at the same place on every row.

### 2026-12-24 · What the engine hears goes into the search bar, from inside · decided

Owner: "When our system detects anything, even if it's just the book, it types it in. If it has no chapter or verse, it leaves it there for like 11 seconds, then removes itself. If it hears the full thing, it searches itself: not by typing, the system does it from inside, so it is easy to move about. And when a book has been cleared, the book search doesn't clear until 7 seconds."

Meaning for the build:

- Every detection lands in the Verses search bar, even a bare book name ("Psalm").
- A bare book with no chapter or verse after it stays in the bar for about 11 seconds, then the bar empties itself.
- A full reference searches at once: the list shows the chapter, and the verse is staged to Ready. Never live: a verse goes live only on a press.
- The engine sets the bar's value from inside. It never types keystrokes and never takes focus, so the operator keeps moving about: typing elsewhere, arrowing through verses, pressing Go live.
- After a clear, the search stays for 7 seconds before it empties. Two separate timers: the owner confirmed "yes" on a call, 24 Dec.

Claude's picks, **open**:

- The heard look: the microphone takes the magnifier's place and the words sit in the quiet weight, so a heard entry reads apart from a typed one. Drawn on two boards beside the Verses board: "heard a book" and "heard a verse".
- A bare book changes nothing in the list below; only the bar shows it.
- The staged verse's reference takes the ready colour in the list and its text stays white. Ready rows had no look before this.
- If the operator is typing in the bar when something is heard, the heard words wait rather than overwrite. Not said by the owner; proposed.

### 2026-12-29 · One list from Genesis on; closer rows; references in a serif, small text in Inter · decided

Owner, on a voice call: "The parts where the scriptures are, it looks too spacious. If there is nothing typed, it should show Genesis 1:1, 1:2, 1:3, and like that. Then if you keep scrolling, you keep seeing Genesis chapter 1, then chapter 2, then chapter 3. But that's if you just keep scrolling and scrolling. And the small fonts should actually be Inter."

Then, of the references ("Genesis 1:1"): "instead of it being Inter, it should be … a serif font."

Meaning for the build:

- With nothing typed the list opens at Genesis 1:1, and emptying the search goes back there. This replaces Psalm 23 as the opening page.
- The list no longer stops at the end of a chapter: the next one follows, then the next book, to Revelation 22. Scrolling up from a passage gives the chapter before it.
- A typed reference still turns the list to its chapter and verse, and the list runs on from there.
- A verse shows in full, wrapped, up to three lines; a longer one is cut after the third with an ellipsis (owner, same call: "it should show the full verse, except if it's like past three lines"). This replaces the one-line row.
- A one-line row is 39px instead of 48, its words 15px instead of 16. It was 33px at first; the owner, on seeing it: "the vertical spacing is kind of too tight. Just increase it just a little bit."
- No scroll bar beside the list (owner, same call: "remove the scroll bar … by the right of it"). The wheel, the trackpad and the arrow keys still move it.
- The search bar sits under the list, not over it (owner, same call: "put the Bible verse search at the bottom instead of at the top"), with the key hints under the bar. The list starts right under the library header.
- The line under each verse runs the full width of the panel, edge to edge (owner, same call: "as wide as the left panel can be"). The words keep their place; the footer's line keeps its inset. **open** whether that line should run full width too.
- The lines lag behind the words while the list scrolls and settle back under their verses when it stops (owner, same call: "as the texts are scrolling down, the horizontal lines are scrolling up … with mathematics that makes the line go back to where it is meant to be" — "very funny … but weird too"). A scroll adds a third of its distance to the lines' lag, never past 28px, and the lag loses 18% a frame, so a line is home within half a second. The words never move. The amounts are Claude's first reading of a half-finished thought. **open**
- References are in Bitter, which the app already ships for the wall. Which serif is Claude's pick. **open**
- Every other small label on the Live screen that was in Geist Mono is in Inter: the keys, the counts, the display's size, the ratio, the input's name.
- The verse words, and the rest of the app's interface, are in Helvetica instead of Geist (owner, same call: "use Helvetica for the app"). The serif references ("very pretty") and the Inter labels stay, and so do the wall's own fonts. Helvetica itself cannot be shipped with the app, so a Mac shows its own Helvetica Neue, and everywhere else the app carries TeX Gyre Heros, the free Helvetica drawn on the same metrics (owner: "if you can't find it, you will download it").
- ← and → step Ready over the end of a chapter into the next one, and go on from Ready even when the list has been scrolled or sent elsewhere.
- When the system turned the list to something it heard and then lets go of the search, the list stays on that passage rather than jumping to Genesis. Claude's pick. **open**

## Library header

### 2026-12-24 · Schedule is the only button · decided

> Remove that Verses button from the library toolbar. Remove the Verses button
> and remove the Library text, because Verses shouldn't be a button. The
> Schedule should be the only button. So when you click on the Schedule again,
> it's back.

Said on a voice call (the last word was not caught; read as "back"). The
header has no "Library" word and no Verses button with its menu. Verses is
simply what the library shows. Schedule is one button that presses in to show
the schedule and presses out to return to the verses.

**Open**:

- The Schedule button took the left end, where the title was (Claude's pick).
- The collapse-library button is still at the right. "The only button" was
  read as the only view switch; say if the collapse button should go too.
- The Verses menu held the saved verses and the verse options. With the
  button gone they have no door yet.

## Library, Schedule

### 2026-12-24 · A plain numbered order, not a timetable · decided, then the numbers were dropped (see below)

> I don't want to arrange the schedule by time. Isn't there a way I can arrange
> the schedule, but it's not time? Is there not a format I could use that's not
> 9 a.m., 9:05 and so on?

> Yes, I would prefer the plain numbered order.

Said on a voice call. The voice assistant offered a running order (items
numbered 1, 2, 3, each with its name and kind, no clock), with a duration such
as "5 min" only if a sense of length was still wanted; the owner chose the
plain numbered order. So: no clock times on the items, no start and end at
the top, and no durations either. Each row is its number, its kind icon, its
name and its detail line, and its state (Live, Ready). Drag to reorder stays,
and the numbers follow the order.

**Open**: the "Sunday service" heading with Import, Save and Add item is
untouched; the Stage Timer and anything else that counted on item times
needs another source if this reaches the engine.

### 2026-12-24 · The Schedule view redrawn: one list, a picture of what is inside each item · decided ("the song screen looks nice")

> Inside the schedules there are usually a lot of songs, or a lot of images,
> or slides. I want to preview from outside before I can see inside. Even the
> whole library and schedule looks AI generated, like slop. It looks way
> sloppy.

Said on a voice call, right after the numbered order was asked for. Two
things in it: the view as a whole reads as generated, and an item must show
what it holds without being opened.

What the drawing does now:

- One list, the full width of the library. The narrow reference rail that v6
  kept beside the order is gone (Claude's pick: it made the order cramped and
  doubled what the Verses view already does; how a verse gets into the order
  is still **open**, see the Verses section).
- Every item shows a picture of its first slide, 96px wide, beside its number,
  with its name and a detail line ("Song · 6 slides", "Psalm 23:1–6 · KJV",
  "Forest Waterfall · 0:42"). The kind icons are gone; the detail line says
  the kind.
- The item that is Ready shows its slides under it as small tiles with their
  part names (Verse 1, Chorus…), the current one marked in green. That is the
  "preview from outside".
- Gone: the grip handles (drag the row itself), the start and end times, the
  durations, the Import/Save/Add footer line, and the "Drag to reorder / Undo
  reorder" footer. The row's menu shows on hover.
- The heading is the service name as plain text with Import and Add item.
  Save is dropped (Claude's pick: the order should save itself; **open**).
- Live and Ready rows follow the verse row: a coloured number, no tinted
  panel, no left line. Live gets the Live icon; Ready keeps v6's small green
  dot and word (Claude's pick, **open**).

The owner saw it and said "the song screen looks nice", then asked for the
changes in the next entry.

### 2026-12-24 · Items are folders with their kind's icon; no numbers; shown items step back · decided

> The song screen looks nice. If there are more than six slides, I don't know
> if you should scroll left or right, or go to more at the bottom.

> Okay, that's cool. But the arrangement of the slides under it should be all
> aligned. And there's a collapsible, a collapsible folder. And each of the
> schedule items should have its own icon. Morning Praise is music, of
> course, so it should have its music icon. That is the only thing we use to
> separate it.

> I really don't think we need the numbers, the one, two, three, four. I don't
> know if churches follow number one, number two. If it's at the top, it's at
> the top. And if we've displayed what is on one, it should reduce opacity or
> something. You can still display it again, but the reduced opacity, or
> almost black and white, means we've displayed this already. That's for the
> cards in the whole schedule, not the slides inside a song.

Said on a voice call, in three parts, while looking at the redrawn Schedule.
The voice assistant proposed wrapping extra slides onto more rows rather than
scrolling sideways; the owner said "that's cool".

So, on top of the redraw:

- **No numbers.** Order is position. The numbered-order decision above is
  superseded in that one respect; the rest of it (no clock times, no start and
  end, no durations) stands.
- **Every item is a folder.** A chevron at the row's end opens and closes it;
  open, its slides show under it. The Ready item is open in the drawing.
- **The slides under an open item** sit in a grid that starts under the item's
  own picture and are the same width as it (96px), five to a row, wrapping to
  more rows beyond five. Never a sideways scroll.
- **Each item carries the icon of its kind** before its name: music note for a
  song, open book for scripture, monitor for a slide deck, picture for media.
  Those are the toolbar's own icons for Songs, Verses, Slides and Media, so
  the same drawing means the same thing everywhere.
- **An item already shown steps back**: half opacity, its picture almost black
  and white. It can still be shown again. This is for the items of the
  schedule only, not the slides inside a song. ("Welcome" is drawn that way.)

**Open**: how an item becomes "shown" in the engine (first slide sent, or all
of it), and whether the dimming clears when the service restarts.

### 2026-12-24 · Six directions for the Schedule view · open, waiting on a pick

> Please make that schedule section look better now, redesign and give me
> six options to choose from, go check well on designs for this.

Typed while looking at the redrawn Schedule board on the canvas. Checked how
the tools churches and broadcasters already use lay out an order of service:
ProPresenter (order on the left, the selected presentation's slides in the
centre), Proclaim (one entry per multi-slide item, slides grouped in a
filmstrip), Planning Center (a quiet item list with a side drawer), rundown
tools such as Rundown Studio and Shoflo (the active cue stands out, little
else does), and the Apple Music / Spotify "up next" queue.

Six boards on the canvas, each a different layout, all keeping what is already
decided (no numbers, no times, kind icons, shown items step back, Live and
Ready marked as in the verse list):

1. **Deck** · the order in a column on the left, the chosen item's slides in a
   grid on the right. ProPresenter's show view.
2. **Gallery** · two pictures across, name and kind under each. Keynote's light
   table, the Apple TV app.
3. **Rundown** · one thread down the left with a lamp per item, lit orange for
   Live and green for Ready, hollow for shown. Broadcast rundowns.
4. **Ledger** · a quiet single-line text list, detail at the right; pictures
   appear only inside the open item. Notion and Linear.
5. **Up next** · "Now" large with its picture, "Next" as a small list, "Already
   shown" folded at the bottom. The Apple Music / Spotify queue.
6. **Bulletin** · program typography: serif heading, dot leaders from name to
   detail, a small picture at the right. The printed order of service.

Source: `design/studio-canvas/options/schedule-six.mjs` writes the six parts
and `options.css`; nothing from them is in `decisions.css` until one is picked.

### 2026-12-24 · Gallery becomes a view you can switch to; the fold must read there too · direction set, drawing owed

Owner, looking at the six: "Up next and Ledger: the way it shows the collapse. Gallery view should be an option, but how will it look when collapsed, or how do you differentiate between that and a collapsed one?"

Read from rushed typing and flagged to the owner. Taken as: the collapse in Ledger (4) and Up next (5) is liked; Gallery (2) is wanted as a view you can switch to, not the only view; the open question is how an item reads as closed versus open in a gallery.

Meaning for the build:

- The list stays the base view. Gallery sits behind a list/gallery switch in the schedule heading (one bordered two-button group, Nubo list and grid icons).
- In Gallery a closed item must read as closed and an open one as open, with no badge. Proposed, not yet drawn: closed = the picture sits on a small stack of sheets, one sheet per slide inside, so a one-slide item is flat; open = the stack is gone, the item's slides spread into a tray under its row, the chevron turned down. To be drawn as two boards (all closed; Morning Praise open) before anything is decided.
- Still open: Ledger or Up next for the list, or Ledger's rows with Up next's folded "already shown".

## Toolbar

### 2026-12-24 · No logo, no "Sunday service", no clock · decided

> Remove the Trilorah logo on the toolbar, the top bar. And the Sunday service
> button that is a drop-down. I don't think that button has any function in
> Trilorah, so remove that too.

> On the top toolbar, where the Trilorah logo is: remove the time that is there.

Said on a voice call. The bar now opens on the view tabs (Live, Songs,
Slides, Media, Themes, Dashboard). The mark, the word "Trilorah", the service
drop-down and the clock are gone. The printed strip that sat behind the logo
went with it (Claude's pick, **open**).

### 2026-12-24 · Mobile, Settings and Shortcuts are icons only · decided

> Change the Shortcuts text and icon to be just a question mark, that icon of a
> question mark. Then the Settings should be only the settings icon. Then the
> Mobile, just put the phone icon there.

Said on a voice call. Three icon buttons with no words: a phone, a gear, and a
question mark in a circle (Nubo `CircleQuestion`, replacing the keyboard).
Each keeps its name as a tooltip and for screen readers. What the question
mark opens is unchanged for now: the shortcuts list.

### 2026-12-24 · No light and dark mode button · decided

Owner, on a call: "Remove the light mode and dark mode button."

Meaning for the build: the sun/moon switch leaves the toolbar's right, which now holds the phone, the gear, the question mark, a rule, and the full-screen arrows. The operator screen stays dark. Whether a light mode exists anywhere else (Settings) is not decided; nothing in the toolbar offers it.

### 2026-12-24 · All the menu on the left; no enlarge icon · decided

Owner, on a call: "The settings, question mark and device should be by the right of Dashboard for now." Just before it: "Remove the enlarge icon."

Meaning for the build: the toolbar is one row that reads from the left: Live, Songs, Slides, Media, Themes, Dashboard, a rule, then Mobile, Settings and Shortcuts as icons. Nothing sits at the right end. The full-screen arrows are gone, and so is the enlarge button that sat with the output pickers. "For now" is the owner's word: the three icons may find another home later.

### 2026-12-24 · Icons only, the active view in words; Settings in the row; the bar over the library only · decided

Owner, on a call: "Dashboard, Slides, Media, everything should just be icon, except the active one should be the one that is text. Then the phone, settings and question mark: the question mark should actually stay by the top right. Then the settings should be part of the icons there. Then the phone should go to the left icon too. With the question mark, those, that phone and question mark icon, should actually be floating. Then since everything is now on the left panel, the right panel where the screen is, the top should now be empty. Like nothing should be at the top."

Meaning for the build:

- The view tabs are icons only. The active one shows its icon and its word; the others keep their word as a tooltip.
- Settings joins that row as one more icon, after Dashboard.
- The phone and the question mark leave the bar and float at the top right of the Live output panel (see the Live output entry).
- The toolbar belongs to the left column: it runs over the library only, and the right panel starts at the very top of the window. This is Claude's reading of "since everything is now on the left panel… the top should now be empty". **open** if the bar should still run across.
- The phone was first sent "to the left icons too", then named with the question mark as floating; the floating pair is taken as the final word. **open**

### 2026-12-29 · The bar moves down: under the library, above Ready · decided

Owner, on a voice call: "At the top, the live, music and all those icons, that should actually come down, below the scripture but above the ready live screen."

Meaning for the build:

- The bar still belongs to the left column and keeps its icons and their order. It now sits between the library and the dock; the library starts at the top of the window. This replaces "it runs over the library" above.
- The bar is 62px tall, the height of the control bar beside it, so the two lines meet. Claude's pick. **open**
- The live control bar is now right beside it, so at the narrowest window the icons sit a little closer together to end inside the left column. In any wider window they spread across the column (owner, later the same day, after seeing them: "the bottom icons should be spread wider"). Claude's spacing. **open**
- The dock under it grows from 145 to 176px (owner, same time: "the bottom panel looks too small"). Claude's measure of "a bit higher". **open**
- With the library collapsed, or in a window under 1350px, the column is too narrow for the bar: it keeps its place and takes the full width, and the picture ends above it. Claude's pick. **open**
- On Windows the library's header now drags the window, with the top of the live side, instead of the bar.

### 2026-12-29 · The live controls leave the bar and float in the picture's corners · decided

Owner, on a voice call, sending a picture of the bar under the Live output (Previous · Nothing live · Next · Undo · Clear text · Blackout · QR code): "I need you to find a new home for these guys. I want the bottom bar to be empty on that side." A first reading put them in a row of their own in the left column; the owner then said where: "Blackout, Clear text and QR code should be at the top right of the empty part of the screen, like how the floating bubbles were. The Nothing live, left and right buttons should be at the bottom right of the empty space there, floating."

Meaning for the build:

- The bar under the Live picture is gone; the picture runs down to the dock, and the left column keeps only the tabs row.
- Clear text, Blackout and QR code float at the top right of the picture panel, on the line of the lamp and "Live output", where the phone and the question mark floated on 24 Dec, and like them they are icons alone, their names in the tooltips. On Windows they stand to the left of the window's own caption buttons.
- Previous, what is live, Next and Undo float at the bottom right, on the line of the output pickers, which stay centred; the reference shortens with an ellipsis before anything else gives way, and when the picture is narrower than 900px the group takes a line of its own under the pickers, still at the right. Undo is its icon alone, its name in the tooltip. Claude's picks. **open**
- Nothing is reserved under the picture any more; the pickers and the steps sit on the picture's own ground as before.

### 2026-12-29 · Live screen 2, sixth pass: the whole backdrop blurred · decided

Owner, on a voice call: "Is there a way we can make the background of the live output blurry? Like the whole background of it."

Meaning for the build: the enlarged copy of the wall's picture behind the box is blurred evenly, edge to edge, and darkened a little more so the crisp box reads on it. This is not the second pass's progressive blur (sharp near the box, softer towards the edges). The amount, 22px, is Claude's pick. **open**

## Components: shadcn/ui

### 2026-12-29 · The app's controls are shadcn/ui's · decided

Owner, on a voice call, after asking what design system apps like Claude, ChatGPT and Codex use: "Let's use everything in shadcn, all the latest things that they have. Put the right components where they are meant to be in the current app, so that we can keep designing and keep updating the app from there."

Meaning for the build: shadcn/ui is installed with every component it offers, themed to the Studio's own colours, and the Live screen's working controls are its components; the owner's settled drawings (the verse rows, the Ready frame, the picture, the tabs' icons, the dock's cards) stay. What went where, and how a component sits inside the Studio sheet, is in [SHADCN.md](SHADCN.md). The classic screens are untouched for now. **open**: whether the tabs row and the verse rows should become shadcn components too.

## Live output

### 2026-12-24 · No header row; the screen, ratio and theme pickers sit under the picture, on the screen · decided

Owner: "The Live output blah blah thing should be right aligned, making more space up on the screen." Then, on a call, after seeing two readings drawn: "The screen and the ratio and the flow should go to the bottom of the page. Like we can see where the shape of the screen is. Bottom centre of the page, where the screen is not shaped and where the screen is shaped, but on the screen. So that the top of the right side is free and all the menu is just on the left side."

Meaning for the build:

- The Live output header row is gone. The picture area runs from the top of the panel to the control bar and gains the row's height.
- The output-screen picker (F27 1920 × 1080), the ratio (16:9) and the theme (Flow) sit centred at the bottom of the picture area, on the dark ground beneath the framed picture. The frame keeps its corner marks.
- The enlarge button that sat with them is gone (see the Toolbar entry above).
- The "Live output" label and its lamp: dropped at first, then the owner on a call: "Yeah, it should come back somewhere." They now lead the pickers row under the picture, before a rule and the output-screen picker. The place is Claude's pick. **open**

The two readings drawn earlier are retired from the canvas.

### 2026-12-24 · Nothing at the top of the right panel; the phone and the question mark float at its top right · decided

Owner, on a call: "The question mark should actually stay by the top right… that phone and question mark icon should actually be floating… the right panel where the screen is, the top should now be empty."

Meaning for the build: with the bar over the library only, the Live picture area begins at the top of the window. Two plain icons float at its top right corner, the phone (Mobile) and the question mark (Shortcuts), with no bar or box behind them. Nothing else sits at the top; the lamp, label and pickers stay centred under the picture.

### 2026-12-26 · Live screen 2: the image alone over the whole right side; lamp on top; screen, ratio and a microphone picker at the bottom; phone and question mark in the left panel · drawn on a second board, waiting on the owner's eye

Owner, on a call, looking at the strip under the Live picture (they sent a picture of it): "The box around it, the white outline around it, is actually the part that is shown on the screen. That is the size of their screen. The Live output's dot should be at the top. Then the screen at the bottom, good, the ratio, good. Remove that Flow button and replace it with a mic, something where you can change the audio that you want."

Then: "This section where they left space for the Live output, the screen and the 16:9, that section is too big. Like there's so much space. Do a new screen. I want to do the live screen now. Remove the 'The Lord is my shepherd'. Just leave the image there and remove the outline to that. [unclear, heard as 'Divide the screen.'] That shows the whole side of the screen."

Then: "Remove the phone and the question mark. Should be by the left, in the left panel too. In that new screen that you're going to make."

The first quote was heard on the call and read back to the owner as three points (lamp to the top, screen and ratio stay at the bottom, Flow becomes a microphone picker); the answer was "Just do what I said for now."

Meaning for the build:

- A second board, "Live screen 2", to the right of the reference picture. The first Live screen board is unchanged until the owner says which one stands.
- The strip under the picture took too much room. On screen 2 nothing is reserved under the picture.
- The picture is the theme's image alone: no verse text, and no outline (no 1px line, no corner marks).
- "The whole side": the image covers the right panel from the top of the window down to the control bar. A 16:9 picture does not fit a 992 × 713 panel, so its sides are cut. This is Claude's reading of a sentence that came through unclear. The other reading: the picture keeps the wall's shape and loses only its outline and its words. **open**
- The lamp and "Live output" sit at the top of the picture, centred, on the toolbar's line. Centred is Claude's pick. **open**
- The output-screen picker and the ratio sit at the bottom of the picture, centred, just above the control bar.
- The theme button (Flow) is gone. In its place is an audio input picker: a microphone, the input's name, a chevron, built like the screen picker. It is drawn as "Main mic · Scarlett 2i2", the same input the Listening card names.
- The Listening card in the dock still has its own "Main mic" picker, so screen 2 has two pickers for one microphone. Which one stays is not settled. **open**
- With Flow gone, the theme is changed from the Themes view only. **open**
- The phone (Mobile) and the question mark (Shortcuts) leave the picture's top right and sit in the toolbar over the library, after Settings, behind a rule. On screen 2 this replaces "the phone and the question mark float at its top right". Their exact place in the left panel is Claude's pick. **open**
- The control bar and the verse list are untouched, so they still say Psalm 23:1 is live while the picture shows no words. When the words come back they must sit inside the part of the image the wall really shows.

In the canvas source: `live2` in `design/studio-canvas/build.mjs` derives the screen from the same parts as the first; its look is the `.live2` block in `decisions.css`.

### 2026-12-26 · A real photo in the wall's shape; the same picture blurred behind it, more towards the edges; a resize button beside 16:9 · superseded the same evening by the entry below (the photo and the resize button stand; the blurred panel does not)

Owner, on a call, after seeing Live screen 2: "In the display screen, it shouldn't be our gradient any more. It should be an actual image. I want the actual image, then it should be in a ratio. But behind the ratio is like blurry. But the blurry is not just blurry, it's like a progressive blur, from the image to outside. The live output is meant to be the size of the image, whatever it is: exactly how it is being shown on the screen is how the live output should actually be. Any image that is not even that size shouldn't expand. Any image that is in the screen that isn't maybe 16:9: by the side of 16:9 there should be a button, like that resize button."

Also: "I feel you're a bit slow with the canvas."

Meaning for the build:

- This settles the open reading from the entry above: the picture keeps the wall's shape. It is not the image over the whole right side.
- The Live picture is a real photograph, not the Flow gradient. Drawn with the waterfall the schedule already names, cut to 16:9.
- The picture sits in the wall's ratio, centred, with no outline and no corner marks. What is inside it is exactly what the wall shows, at the wall's shape.
- Behind it the panel shows the same picture, blurred: a little next to the sharp picture, more and more towards the edges of the panel (three layers, 12, 30 and 64 px, the outer two masked in from the edges). Darkened so the controls read.
- A picture that is not 16:9 is not stretched to the wall. It keeps its own shape inside the wall. Beside the 16:9 picker there is a resize button (the arrows-out icon) for that. The app already has a background-fit setting (cover, contain, fill, in `src/output.tsx`); this button is its door on the Live screen. What the button cycles through, and what fills the wall around a picture that does not fit it, are not drawn. **open**
- A soft shadow under the sharp picture lifts it off the blur. Claude's pick. **open**
- The wall's own text (the verse) is still off the drawing, as the owner asked on screen 2. Where the words sit on a photo is for a later round.
- On speed: the canvas round trip is kept to one pass per request from here on; readings are drawn, not asked first.

In the canvas source: the `.live2` block in `decisions.css` (the blurred backdrop is `.stage-art>i`, the picture is `.glass>#projected`, the button is `#fit`); the photo is `assets/waterfall.jpg`.

### 2026-12-26 · The photo in the wall's box over Trilorah's gradient; a blurred halo of it fades out into the gradient; a minimal outline is back; "actual size on display" written beside the box · decided (drawn on Live screen 2)

Owner, on a call, right after the blurred panel: "Behind the screen is meant to be that same image, but blurry. But now I'm thinking of it just being Trilorah's gradients. So just put the image there. Put just the output. Trilorah's green and yellow that is there right now should stay how it is, the gradients thing. Then the live output: put a picture on the top, and put the borders in the picture. I don't just want the picture's outline to be there, just the box and the borders. I want the background of the picture to be blurry, somehow, so that it will just fade out to the gradient. The blur is fading out, and the gradient is not even blur, it's more like a gradient fade out. Whatever is showing is still the actual size of the screen, the actual size of the image. Maybe when you're done implementing, tell me how you can do the screen part in the code so that it's blurred out but still showing the same size in the box. Maybe we can just enlarge the image a bit, just a bit, not shown on the big screen. Then it will have this fade out effect from the sides: the sides of the actual screen are feathered out, just a bit, then from there it spreads away, so that it fades out on our gradients."

Earlier in the same call, on the outline: "People would want their full image in the screen, of course. So the screen will bring back the outline that we had before, but make it more minimal, I beg. It should be under somewhere, maybe by the left or by the right side. Vertically they should write 'actual size on display'."

Meaning for the build:

- The right panel's ground is Trilorah's gradient (the green and yellow Flow art), as it is now. Not a blurred copy of the picture. The blurred-panel drawing from the entry above is withdrawn.
- The live picture is the real photo, in the wall's box, centred, crisp. What is inside the box is exactly what the wall shows.
- The outline is back, minimal: a hairline round the box, no corner marks, no dark wash outside it.
- Beside the box, written vertically along its left side in small quiet type: "actual size on display".
- Behind the box, a halo: the same picture enlarged a little (about 14%), blurred and darkened, feathered so it is full at the box's edge and gone a short way out, into the gradient. The gradient itself is not blurred. Only the crisp picture goes to the wall.
- The resize button beside 16:9 and the microphone picker stay. The lamp and "Live output" stay at the top.
- **How it is done in code, as the owner asked:** the picture is drawn twice. Once crisp inside the box, the box being the output's exact shape, and that layer alone is what the output window renders. Once more behind it, as the halo: the same image at ~114% of the box, `filter: blur(28px) brightness(.75)`, and a `mask-image` of two linear gradients (one across, one down, composited with intersect) so it fades to nothing at its four edges. It costs nothing at show time: the halo can be the library's existing small thumbnail (a few dozen pixels wide) stretched up and blurred by the GPU, so nothing is generated on the spot. The same trick gives the wall its ground behind a picture that does not fill it (see the system entry below).

In the canvas source: the `.live2` block in `decisions.css`, third pass (the halo is `.halo`, the label `.actual`).

### 2026-12-26 · Behind the live picture: the picture itself turned inside out, not a blur · on trial in the app, waiting on the owner's eye

Owner, on a call: "For the background, for the blur part, it shouldn't just be the blur of the enlarged image. It should actually be the image. [...] The four edges of the image are in the centre and the centre is in the four edges of the image. It turns itself from inside out." Then, after seeing the examples: "Put it in the app. Let me see it in the app."

- The three blurred layers and the halo are replaced by the same picture turned inside out. It starts at the picture's own edge, so the two join, and ends with the picture's middle at the edge of the panel. The hairline, the lamp and the pickers are unchanged. The wall is unchanged.
- It is darkened exactly as much as the theme darkens the picture, or the join would show. Claude's pick. **open**
- It follows the theme's background, as the blur did. A slide or photo that is live as content does not change it yet. **open**
- Built only in the app (`src/design/screens/studio6/InsideOut.tsx`), not on the canvas. `localStorage.setItem('tri.backdrop', 'blur')` and a reload brings the blur back. If the owner keeps it, the blur's rules in `decisions.css` and that switch go.
- Other ways of turning it, side by side: `artifacts/inside-out/examples.png`.

## Dock

### 2026-12-24 · Ready is the name, the small screen and Go live · decided

> The Ready screen, I don't know why it has so much content. The left and
> right buttons should not be on that Ready screen. What is on the Ready
> screen should only be Go live and the small screen that shows what is going
> next. Remove the X button and the left and right buttons from there too.

Said on a voice call. Gone from the Ready card: the previous and next arrows,
the X that cleared Ready, and the "Chorus · 2 of 6" line that belonged to the
arrows. Left: the header word Ready, the name of what is ready ("Morning
Praise"), the small screen of the slide, and the Go live button with its
Shift+Enter hint.

**Open**: the owner said "only Go live and the small screen"; the name was
kept because a thumbnail alone does not say which song or which part. Say if
it should go too. With the arrows gone, stepping through a song's parts
happens with the keys (v6: left and right step Ready), and clearing Ready has
no button.

### 2026-12-24 · Matches and Listening are one card · decided

> The Matches button and the Listening button, the Matches tab and the
> Listening tab, join them together so that they'll be one.

Said on a voice call. One card, headed Listening with the mic, the wave, the
input picker and pause. Inside it, the heard words sit on the left with Find
reference and Find song under them, and the matched references sit on the
right behind a hairline, two rows. This is what the real app already does
(the transcript lives in the catches card), so v6 now matches it.

The dock is Ready, Schedule, Listening at 34 / 15 / 51 of the width. **Open**:
the Schedule card kept its place and width (Claude's pick); the arrow that
opened every match has no home yet.

## The system: behaviour and motion

Owner, 2026-12-26, on a call: "Now you have to even start writing things that I want to do for the motion of the system, when I'm putting the components. Not just keeping things down for the canvas, it's also for the system." Everything the owner says about how the app behaves goes here, in the same way as the canvas decisions, so the build has it.

### 2026-12-26 · The Live screen is live; the preview lives in the dock · decided

Owner: "No matter what, I wanted this live output in our first dashboard to not have any preview. I just wanted it to be live. Then the preview is down somewhere, like it is in the system, somewhere down on the screen, before it goes live."

Meaning for the build: the big picture on the Live screen is the wall, always. The only preview is the Ready card in the dock. Nothing on the Live screen shows something that is not on the wall, except during an action on the live output (next entry).

### 2026-12-26 · The resize button: hover says "double-click to go live"; a press turns the big picture into a preview and a small live box appears at the bottom right; a double-click sends it live · decided

Owner: "On hover on that resize button, immediately something on the mouse comes up that says 'double click to live'. When they click on it, the live output at the top says 'double click to live': it is showing what they actually preview, the full screen of the image they put there. The live output that is showing them is no longer the live output, so the small box should appear by the bottom right of the whole system screen. It can even be kind of out of the screen, outside the line of the screen. It should be small, it should just appear there. Then double tap to go live. When it goes live, the bottom one that was the live output before just disappears, and the big one now becomes the live output. I need this system to be beautiful."

Meaning for the build:

- Hover on the resize button: a small note at the pointer, at once, "Double-click to go live".
- A press toggles the fit (own shape ↔ filled width) on the big picture only. The big picture is now a preview; it says "Double-click to go live" at its top in place of "Live output".
- At the same moment a small box with the real wall appears at the bottom right of the whole window. It may sit partly outside the panel's edge. Small.
- A double-click on the big picture (or the button) sends the new fit to the wall. The small box goes away and the big picture is the wall again.
- The motion of the small box arriving and leaving, and of the big picture changing fit, is to be drawn. **open**

### 2026-12-26 · A picture that is not the wall's shape keeps its shape; the wall's ground behind it is the same picture, enlarged, dark and blurred; nothing is generated on the spot · decided

Owner: "If you give the system a vertical picture, like a phone-size picture, how it shows on my system is that the background is not just black. The background is dark, like a dark overlay, but it's of that same image enlarged, and it is blurry. It shouldn't generate on the spot, it should be lightweight. It should be the whole size, but the top and the bottom of the image are actually showing. Except if they press resize: when they press resize, the width of the image just enlarges normally."

Meaning for the build:

- On the wall, a picture that is not 16:9 sits at its own shape, full height, so its top and bottom show (what the app's background-fit setting calls contain).
- The wall's ground behind it is the same picture scaled to cover the wall, darkened and blurred. Done in the output window with a CSS blur over the library's small thumbnail, which already exists, so nothing is computed when the picture goes live.
- The resize button switches that picture to fill the wall's width (cover) instead.

## Components

Library (Verses and Schedule), the library header, the toolbar and the dock
have their own sections above.

Nothing decided yet for any of these. Each gets its entries as the owner
reviews its board.

- Live output (header, monitor, transport)
- Schedule (dock card)

## Came with the handoff, not yet reviewed by the owner on the canvas

These are v6's own rules (`design/studio-v6/HANDOFF.md`). They stand until the
owner changes them: Ready is independent and only Shift+Enter sends to Live;
stepping Live keeps Ready; incoming speech never overwrites a manual choice;
speech masking is a grey rectangle with a centred strike; raised square
controls, Geist, very little rounding.

## In the app (26 Dec 2026, evening)

Owner, on the call: "Can we just make this in the Electron already? Like this
code, so that we can do it in actual code. Everything we've done so far." —
"Whatever, just start. Just start doing what you can." — "That's why I said we
should do it in code. So we're going to do it in code."

So the Live screen left the canvas and went into the app, on the real engine:
`src/design/screens/studio6/` (`Studio6Screen.tsx` joins `Toolbar`, `Library`,
`LiveOutput`, `Dock`, `Shortcuts`; `parts.tsx` holds the seated slide
renderer, the drawn-button-over-select and the mic picker; `useVerses`,
`useMic`, `useWallTheme`, `useOperatorKeys`, `items.ts`). The canvas's own
stylesheets come through `scripts/build-studio6-css.mjs` into `studio6.css`
under `@scope (.s6)`; the app's mechanics live in `app.css`. `LiveHost`
shows it; the old LIVE screen answers to `localStorage tri.screen = classic`
until this one has every view.

Built and tried in the running app (screenshots in
`artifacts/studio-v6-migration/app-live-v6-*.png`):

- Verses on the real Bible: one chapter at a time, every row its whole
  reference, one line and an ellipsis; typing a reference turns the page, a
  phrase searches the text; Shift+click makes a range; the row that is up
  reads in the live colour with the Live mark at its right.
- Ready and Live on the real projector: click or Enter prepares, ← → step
  Ready, Shift+Enter (or Go live) sends, ++ / −− step the live verse, Space
  twice clears and restores the words, Ctrl Z undoes the last live change
  (a step counts as one), Esc backs out, Space held enlarges Ready.
- The live side: the wall's picture crisp in the box (the real renderer,
  `SlideCanvas`, seated), the lamp and "Live output" at the top, "actual
  size on display" up the left, the output screen / 16:9 / resize / mic
  pickers along the bottom on the real displays and inputs, the deck below.
- The dock: Ready (thumbnail + Go live only), Schedule (Now / Next from the
  real run of service), Listening (masked words, wave from the mic level,
  the same mic picker, pause, Find reference through the engine's own
  search, the engine's catches at the right, each a press from Ready).
- A catch is staged to Ready and never sent; the system turns the page to
  it; a bare book clears after 11 s and a typed reference 7 s after a clear.
- The Schedule library: plain rows, an icon per segment, no numbers or
  times, a row dims once everything in it has been shown, contents in a
  tray under the row.

### Fourth pass on the live side (owner, same call)

"The background shouldn't be the gradient anymore." — So the ground behind
the box is the picture itself again, as the second pass had it: the wall's
own background enlarged to fill the panel and blurred more the further it
gets from the box, fading into the panel's dark. The green-and-yellow flow is
off the Live screen. (The canvas board "Live screen 2" still shows the
gradient; the app is the source now.)

"Also, is there a way that the system can detect the border colour? … how you
have this for Mac, where they wrote the app's name — can you also do that for
Windows? The system will know the exact colour that is there on the system,
so even if the person has a different colour on their system … even if they
minimise it, it's that exact colour." — On Windows the title bar is now
hidden and its caption buttons are drawn over the app in the app's own ink
on its own ground (`titleBarOverlay` in `electron/main.ts`), so the bar is
the app's colour whatever theme the computer has; the toolbar strip drags
the window. Not yet seen on a Windows machine. The window is titled
Trilorah.

"Don't spawn any agent anymore." — No further sessions; the one already
running (Moonshine Small as the default everywhere, keeping the former
Deepgram setup reachable: "don't remove the Deepgram totally, save it
somewhere, the former one") carries on.

### Still open after this pass

- The resize button toggles its state only; the press-to-preview with the
  small live box bottom-right, the double-click to go live, and the
  non-16:9 picture behaviour are not built.
- Songs, Slides, Media, Themes, Dashboard, Settings and Mobile say they come
  next; Find song says the same.
- The Ready thumbnail mirrors Live after a push (the projector's rule); Go
  live is off while Ready is what is already live.
- Whether "Psalms 23:1" (the Bible's own book name) or "Psalm 23:1" (the
  canvas's) is right.
- Which of the two "Main mic" pickers stays; the Gallery / Ledger / Up next
  schedule drawings; the catch-glow and the song offers of the old screen.
- The ground behind the box is the interim answer to "not the gradient": the
  picture's progressive blur. Another session has the owner's fuller words
  for the backdrop — the picture "turned inside out", four variants on the
  website's `/lab/inside-out`, pick pending. That pick replaces the blur here.
- After a reload of the window the screen says "Nothing live" while the
  engine may still hold a verse: `getLiveContent` covers songs and slides
  only. Ask the engine for the live verse at mount when it can answer.

### Edges (owner, 26 Dec 2026, on the call)

"We have to change all these buttons on this design page. I'll send you
some pictures. And the edges shouldn't be pointed. The edges should be a bit
rounded." — "The edges of everything."

Done now: nothing on the Live screen is pointed. Keys, inputs, chips and rows
take `--r-key` (4 px); boxes and pictures take `--r-box` (6 px); lamps stay
round. Both knobs live in `design/studio-canvas/decisions.css` so the
pictures the owner is sending can move them in one place. The buttons' own
redesign waits for those pictures.

### Fifth pass on the live side (owner, same call)

"The background of the screen, remove it. It should be the screen enlarged
for now." — Done: no blur, no halo. Behind the box is one copy of the wall's
own picture, enlarged to fill the panel and a little darker, with the crisp
box and its hairline on top. "For now": the inside-out pick replaces it.

### Fifth pass on the live side (owner, same call)

"The background of the screen, remove it. It should be the screen enlarged
for now." — Done: no blur, no halo, and the inside-out trial another session
had put behind the box is parked (`localStorage tri.backdrop = inside-out`
brings it back). Behind the box is one copy of the wall's own picture,
enlarged to fill the panel and a little darker, the crisp box on top.

### The waves picture (owner, same call)

The owner sent a picture — a white ring over a black ground, thin
concentric blue rings round it, a bright horizon line, and below it the
ring's reflection wobbling in water and fading out — and said: "Look at the
reflection down … the waves and how it makes the actual image. How can we do
that, cheap, WebGL or something, because it's going to run throughout the
service. No colours, of course, but when a scripture has been heard, that is
what changes colour. It should be in the background, it should display the
image too — the image shouldn't just be blurry, it should have some
distance." — Assessment and plan given in the session; nothing built yet.

## Console (the floating window that drives other apps)

### 2026-12-27 · Redesign it in the new look, with only the controls it needs · open

> We're going to redesign the console, because we switched from the
> skeuomorphic design. Show me the current design of the console, the one that
> controls the other apps, and we will design from there. Slim it to what we
> really, really need. I think the current ones are okay, but you can also
> check that.

Said on a voice call. The silver console (`src/ui/console/SilverRemote.tsx`)
goes; the new one takes the Studio v6 look. One phrase was garbled ("it
shouldn't take for other apps"), read here as: the console must not cover the
app it is driving. Today's console is pictured in
`artifacts/console-redesign/console-today.png`.

**Built the same day** (`src/design/screens/studio6/StudioConsole.tsx` +
`console.css`, pictured in `artifacts/console-redesign/console-new.png`,
owner's "yes, you should" on the call): one slim bar on the s6 sheet — mic as
one press, what is Live and what is Ready in the middle (press either to read
the words), Undo · Clear · Prev · Next · Go live on the right; a strip with
the screen the buttons move, the catches when there are any, Find ref, a Song
chip on a taught app, the microphone-input menu and the ×. Dropped, as agreed:
transcript page, recent activity, silver/titanium finishes, the "Full
console". The silver one still answers to `?skin=silver` or
`localStorage tri.console = "classic"`; the smoke script pins it. Also fixed
on the way: the Studio v6 Live screen now publishes the operator desk
(`useMobileRemote()` in `Studio6Screen.tsx`), which the console's Prev / Next
/ Undo and the phone remote were silently missing, and the toolbar grew a
console button (broadcast icon, by Mobile).

**Open**, Claude's picks the owner has not reviewed:

- The bar's whole layout and sizes; the broadcast icon doubling as the
  console button while Wifi marks the Live tab.
- No typed verse box on the bar (type in the app, or use Find ref / catches).
- The Watch — a live picture of the driven app inside the console — was
  **built and then removed the same call** (27 Dec 2026). It worked (window
  capture via desktopCapturer, operator taps the live window once, "watch a
  part" cropped to a dragged box, proven on real windows), but the owner
  tried it and called it off: "I want everything gone. All the watch." The
  drag to box a part also did not draw for them. All of it is out of the
  code (chip, panel, `console-watch` IPC); this note is the record. If it
  ever returns, the pictures live in
  `artifacts/console-redesign/console-watch.png` and `console-watch-part.png`,
  and the lessons were: choices must not hang on window titles (they change),
  and macOS Screen Recording denials stick until `tccutil reset`.

### 2026-12-29 · After a service: the words heard, the keys that were cut off, and the lag · in progress

Owner, on a voice call, after running a service through a taught app: "It was very, very slow … the model is working well, but when it's time for it to put it on EasyWorship, it just delays or lags. Even if it hears it, it wouldn't do it sometimes." "I couldn't see all the buttons of the console in the pop-up." "In the console, it doesn't show the transcript of what is being said."

Done the same day:

- The console shows what the microphone is hearing: one line under the bar, the newest words kept in view, the words the other windows already mask. It was dropped in the 27 Dec redesign; the owner wants it back.
- In a narrow console window the keys wrap to a second line instead of being cut off at the right.
- Every request to a taught app and how long it took now goes to `logs/controller.log` in the app's data folder, with the inspector's own timing of each step, so a slow Sunday can be read back afterwards. The dev console only ever showed it live.

Then the owner, on the same call: "I don't think it's EasyWorship. In 4-point-something the EasyWorship control was working fine; 5.0 just started doing anyhow. And whenever I connect a mic, any mic, from the Sender or a mic there, once it starts hearing it doesn't start hearing immediately. It waits a lot."

What that is: 4.18 had no Moonshine; it heard through Deepgram (streaming, no load) or a chunked Whisper. 5.0 hears through Moonshine Small on the computer, and until today every press of play forked the speech worker, loaded the model, loaded the Vosk number model beside it, and only then opened the microphone. On a church laptop that is the wait, and a slow engine start is also a late first catch for EasyWorship.

Done: the engine is loaded ahead of play (`asr/streamingLocal.ts`, `warmStreaming`): at launch, again after every stop, and after a model is changed or arrives, when it is installed. Play then opens the microphone on a loaded model and the log says `Hearing 0.x s after play (the engine was loaded ahead)`. Nothing is downloaded ahead; a model that is not installed still waits for the first press. The cost is one Moonshine and one Vosk kept in memory while the app is open. **open**: not yet timed on a real church laptop, nor against EasyWorship; `logs/controller.log` and the `Hearing … after play` line will say.

### The way back (27 Dec 2026, for the trial build)

The new screen has no Songs, Slides, Media or Themes yet, so a build that
shows it by default needs a way to the classic screen that an operator can
reach without devtools: Ctrl+Shift+Alt+L (⌘ on a Mac) swaps between the two
from either screen, and the Keys dialog (?) says so and has a Classic screen
button (`src/screens/screenChoice.ts`). On Windows, where the title bar is
now the app's own, a thin strip along the top edge drags the window on
either screen; the new screen's toolbar is the wider drag area.

### Trial build (27 Dec 2026)

Owner: "push this … put it in the releases on GitHub, so that I can download
it tomorrow." — studio-v6 carries the Live screen commit and the merged
speech-default branch; tag `v0.5.0-studio.1` builds Mac and Windows
installers in CI and publishes them as a GitHub pre-release, never Latest.
The release body says what is in and what is not.
