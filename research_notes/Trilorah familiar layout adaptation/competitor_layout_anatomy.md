# Competitor main-window layout anatomy (church presentation apps, as of Nov 2026)

Reader's note on evidence quality. Vendor pages were read directly for EasyWorship 7, ProPresenter 7, MediaShout 7, OpenLP 3, FreeShow (drawer and views pages only) and WorshipTools Presenter (legacy doc only). Proclaim's support site and Softpedia returned HTTP 403, so Proclaim and VideoPsalm findings come from search-result snippets of those pages and are marked "(snippet)". No vendor source gives panel proportions in numbers; every percentage in this file is my own estimate and sits under Inferences, never under Cited Findings. Items I believe from prior knowledge but could not source in this session are listed under Gaps and labelled "unverified recollection".

## 1. What are the default panels, their official names and their on-screen positions (per app)?

### Takeaway
The brief's EasyWorship sketch is right in outline (Schedule left, Preview and Live beside it, tabbed Resource Area across the bottom) but EW7 ships three switchable views, so "the EasyWorship layout" is really three variants. ProPresenter 7 is library/playlist left, slide grid centre, Preview plus clear buttons right, Media Bin bottom; MediaShout 7 is Script left, Edit Area centre, Layers/Library/Viewers tabs right under a ribbon; OpenLP 3 is five to six dockable panels with three View presets.

### Cited Findings

EasyWorship 7 (support Quick Start article last modified Jan 2023; current build listed as 7.4.1.9)
- Four named areas: Schedule Area, Preview Area, Live Area, Resource Area — [EasyWorship support, Quick Start](https://support.easyworship.com/support/solutions/articles/24000020385)
- The Resource Area runs along the bottom of the window, is collapsible, and holds five tabbed libraries: Songs, Scriptures, Media, Presentations, Themes — [EasyWorship support, Quick Start](https://support.easyworship.com/support/solutions/articles/24000020385)
- Three views are chosen from the View menu at the top: (1) "Preview and Live", described as resembling older versions, with resource listing tabs on the left and the library and details in the middle; (2) "Preview and Live Combined", where preview and go-live happen in one window and the Resource Area has three columns (tabs, library, Compose Area on the right); (3) "Live with Resource Preview", described as the original EasyWorship 7 view, with the same three-column Resource Area — [EasyWorship support, Quick Start](https://support.easyworship.com/support/solutions/articles/24000020385)
- Vendor blog (dated 26 March 2019, "Preview and Live" view): Schedule is on the far left; Preview is in the middle of the screen; Live, Logo, Black and Clear buttons are in the top right-hand corner — [EasyWorship blog, Seven Building Blocks](https://easyworship.com/blog/7-easyworship-basics)
- Conflict to flag: the same blog says the live output is "on the left side of the screen", which contradicts its own placement of the Schedule on the far left. Treat as a vendor typo; Live sits to the right of Preview in the Preview and Live view (see Inferences) — [EasyWorship blog](https://easyworship.com/blog/7-easyworship-basics)
- Schedule has a gear icon at its top right for Add Item; each resource tab has Add Item and Action Menu drop-downs at the bottom left and a thumbnail/list toggle — [EasyWorship support, Quick Start](https://support.easyworship.com/support/solutions/articles/24000020385)
- A vendor article titled "Getting Familiar With The Layout (EW 6)" exists, indicating the EW6 layout is documented separately; EW 2009 manuals circulate only on Scribd — [EasyWorship test portal](https://testportal.easyworship.com/support/solutions/articles/6961-getting-familiar-with-the-layout-ew-6-)

ProPresenter 7 (support article with screenshots dated Aug 2025, describing "the updated user interface"; exact point version not stated)
- Top: a toolbar, left to right: Search, Text, Theme, mode buttons (Show, Edit, Reflow, Bible, More), ProContent, Media, Looks, Live (capture), Audience/Stage screen toggles, Notifications/Status — [Renewed Vision support, Understanding the ProPresenter User Interface](https://support.renewedvision.com/hc/en-us/articles/360041345954-Understanding-The-ProPresenter-User-Interface)
- Left: an outline view at the top (libraries and playlists, collapsible) with a detail view below it listing the contents of the selected library or playlist — [Renewed Vision support](https://support.renewedvision.com/hc/en-us/articles/360041345954-Understanding-The-ProPresenter-User-Interface)
- Centre: the slide area, showing slides of the selected presentation or playlist; view buttons (Grid, Easy, Outline/Table), a customise menu and a slide-size slider sit at its bottom right — [Renewed Vision support](https://support.renewedvision.com/hc/en-us/articles/360041345954-Understanding-The-ProPresenter-User-Interface)
- Right: the Preview window with a screen-selector drop-down beneath it, transport controls below that, a Clear groups button directly right of Preview, and individual per-layer clear buttons stacked in layer order (Audio, Messages, Props, Announcements, Slide, Media, Live Video) — [Renewed Vision support](https://support.renewedvision.com/hc/en-us/articles/360041345954-Understanding-The-ProPresenter-User-Interface)
- Bottom right: "Show Controls" tabs: Audio Bin, Stage Screens, Timers, Messages, Props, Macros — [Renewed Vision support](https://support.renewedvision.com/hc/en-us/articles/360041345954-Understanding-The-ProPresenter-User-Interface)
- Bottom (toggled): ProContent section and Media Bin; the Media Bin has playlists/folders in a left column and filter, grid/list toggle and size slider along its bottom — [Renewed Vision support](https://support.renewedvision.com/hc/en-us/articles/360041345954-Understanding-The-ProPresenter-User-Interface)
- Renewed Vision's own overview notes the Preview window on the right was a change from earlier ProPresenter versions — [Renewed Vision blog, Interface Overview 2022](https://renewedvision.com/blog/?p=214240)

MediaShout 7 (online user guide, "Control Screen" article)
- The operator window is called the Control Screen. Menu Bar at the very top; Main Ribbon directly below it with icons for inserting cues, text boxes, media objects, Shift Worship media and NDI sources — [MediaShout 7 User Guide, Control Screen](https://mediashout.com/docs/mediashout-7-user-guide/user-interface/control-screen/)
- Script Area on the left; a tab above it shows the script name; up to 10 scripts open at once, each in its own tab. A script contains cues, each cue has one or more pages that can be fired — [MediaShout 7 User Guide, Control Screen](https://mediashout.com/docs/mediashout-7-user-guide/user-interface/control-screen/)
- Edit Area in the middle by default, with the context-sensitive Edit Ribbon directly above it — [MediaShout 7 User Guide, Control Screen](https://mediashout.com/docs/mediashout-7-user-guide/user-interface/control-screen/)
- Right side: tabs for Layers, Library (drag-and-drop media, plus Unsplash and Pixabay) and Viewers. In Viewers the top viewer shows the Main Display and the bottom viewer switches between Stage Display and the next item on the Main Display — [MediaShout 7 User Guide, Control Screen](https://mediashout.com/docs/mediashout-7-user-guide/user-interface/control-screen/)
- Plug-in icons run along the right edge (Transitions, Key Objects, Cue Library, Sermon Builder and others) — [MediaShout 7 User Guide, Control Screen](https://mediashout.com/docs/mediashout-7-user-guide/user-interface/control-screen/)
- The guide's User Interface section has five articles: Terminology, Control Screen, Basics of Editing, Stage Display, Settings — [MediaShout 7 User Guide](https://mediashout.com/docs/mediashout-7-user-guide/scripts-and-cues)

OpenLP 3 (OpenLP 3.0 Reference Manual; online pages last updated Nov 2025 to Jan 2026)
- Panels named in the View menu: Library, Projector Controller, Service, Themes, Preview, Live — [OpenLP manual, Menu Items](https://manual.openlp.org/menu_items.html)
- Glossary names: Main Window; Library (tabs supplied by plugins, each a Library Item); Service Manager; Theme Manager; Preview Pane; Slide Controller, with Preview Slide Controller (no output) and Live Slide Controller (drives the display) — [OpenLP manual, Glossary](https://manual.openlp.org/glossary.html)
- The manual's text does not state where each panel sits by default; it relies on screenshots — [OpenLP manual, Glossary](https://manual.openlp.org/glossary.html); [OpenLP manual, Configuring the Main Window](https://manual.openlp.org/configure_ui.html)

Proclaim (Faithlife/Logos) — support site blocked direct reading; snippet-level only
- The order of service panel is on the left and lists the presentation's sections in sequence: Pre-Service Loop, Warm-Up, Service, Post-Service Loop (snippet) — [Proclaim support, Get Started with Proclaim](https://support.proclaim.logos.com/hc/en-us/articles/19863185772813-Get-Started-with-Proclaim)
- Going On Air puts Proclaim into Preview mode; an Edit/Preview switch sits at the top of the main window and the service continues if you switch to Edit while live (snippet) — [Proclaim support, Volunteer Reference Guide](https://support.proclaim.logos.com/hc/en-us/articles/19863193393805-Volunteer-Reference-Guide)
- In Preview or On Air mode there are two ways to view and control service items: Full view and Grid view (snippet) — [Proclaim support, Previewing and Controlling Using Grid View](https://support.proclaim.logos.com/hc/en-us/articles/19863521019021-Previewing-And-Controlling-Using-Grid-View)
- While On Air in Preview mode, enabled Quick Screens show on the right (snippet) — [Proclaim support, Volunteer Reference Guide](https://support.proclaim.logos.com/hc/en-us/articles/19863193393805-Volunteer-Reference-Guide)
- A user feedback post describes the editing window with the slide preview displayed on the right (snippet) — [Logos community, Proclaim feedback](https://community.logos.com/categories/feedback-proclaim/p26)

FreeShow (docs pages; app version not stated on the pages read)
- The drawer sits at the bottom of the application; inside it, navigation is on the left, content in the centre and a clock/info/more-tools area on the right. Tabs: Shows, Media, Audio, Overlays, Templates, Scripture, Calendar, Functions — [FreeShow docs, Drawer](https://freeshow.app/docs/drawer)
- When a show is selected, a view switcher at bottom centre offers Grid (default), Simple, List and Lyrics views of the slides — [FreeShow docs, Views](https://freeshow.app/docs/views)
- There is an "Edit section at the top" used to edit a show — [FreeShow docs, Your first show](https://freeshow.app/docs/show)

WorshipTools Presenter (doc is flagged by the vendor as for a legacy version of Presenter)
- A service opens in the far-left pane, listing service items in order; selecting an item shows its full slide set on the right; a preview pane in the very bottom-left corner, under the service order, shows what is currently projected; a green box marks the slide on screen — [WorshipTools docs, Intro to Services and Items](https://www.worshiptools.com/en-us/docs/14-pr-services-intro)
- A screen icon in the upper right, left of the gear icon, opens screen settings — [WorshipTools docs, Setting Up Your Screen](https://www.worshiptools.com/en-us/docs/140-pr-screens)

VideoPsalm (snippet only)
- A review describes an Office-style interface with the agenda in a left-side area and a smaller window beneath it highlighting the text currently shown (snippet) — [Softpedia, VideoPsalm](https://www.softpedia.com/get/Others/Home-Education/VideoPsalm.shtml)
- A directory listing describes an Office-style ribbon and a simplified Viewer Mode for volunteers (snippet; aggregator, low reliability) — [Techjockey, VideoPsalm](https://www.techjockey.com/detail/videopsalm)

### Inferences
- EasyWorship 7 "Preview and Live" view, left to right: Schedule (narrow column), Preview, Live, with the Resource Area as a full-width band underneath. Live being right of Preview is inferred from the blog's left-to-right order plus the vendor's statement that this view mirrors older versions; the blog's "Live on the left" wording is almost certainly an error.
- Estimated proportions (mine, not vendor figures; verify against the installed apps before hard-coding):
  - EasyWorship 7 Preview and Live: Schedule about 20% width; Preview and Live about 40% each; top row about 55 to 60% of height, Resource Area about 40 to 45%.
  - ProPresenter 7: left library/playlist column about 15 to 20%; slide area about 55 to 60%; right Preview/clear/Show Controls column about 20 to 25%; Media Bin, when open, takes roughly the bottom 25 to 30% of the centre column.
  - MediaShout 7: Script Area about 25%; Edit Area about 50%; right tabs about 25%; ribbon about 10 to 12% of height.
  - Presenter (legacy): service column about 20 to 25% with the output preview occupying its bottom quarter; slides fill the rest.
- A faithful "EasyWorship" preset needs at least two sub-variants (separate Preview and Live vs combined), because the vendor itself ships both and calls one "like the older versions".
- ProPresenter is the only app in the set whose live column holds a stack of per-layer clear buttons next to the preview; an equivalent preset has to place clear controls beside the output preview on the right, not in a top toolbar.

### Gaps
- EasyWorship 2009 and EW6 layouts were not read from a primary source. Unverified recollection: EW 2009 had Schedule top-left with the tabbed Songs/Scriptures/Media library beneath it in the left column, and Preview and Live panes side by side to the right, each with its own slide list. The vendor's "Preview and Live" view description ("resource listing tabs on the left") is consistent with that, but I could not confirm it.
- Go Live button position in EW7 not stated by any source read. Unverified recollection: a "Go Live" button sits in the bar between/above the Preview pane, with Logo/Black/Clear at the top right of the Live side (the latter is sourced).
- OpenLP default positions not stated in text. Unverified recollection (screenshots in the manual): Library far left, Preview Slide Controller centre-left, Live Slide Controller centre-right, Service Manager top right with Theme Manager beneath it, Projector Controller hidden by default.
- FreeShow overall arrangement not stated on the pages read. Unverified recollection: top bar with Show / Edit / Stage / Draw / Calendar / Settings tabs; Projects panel left; slides centre; output preview with clear buttons and next/previous on the right; drawer bottom.
- Proclaim's default pane arrangement in Full view (order of service left, slide thumbnails centre, current output and notes right) could not be confirmed; the support site returned 403.
- Current (non-legacy) WorshipTools Presenter layout not documented in anything retrieved.
- Worship Extreme: no layout information found. A Softpedia changelog titled "What's new in Presenter 2024.2.2" is filed under a Worship-Extreme URL, which suggests Worship Extreme became WorshipTools Presenter, but I did not confirm this from a primary source — [Softpedia changelog](https://www.softpedia.com/progChangelog/Worship-Extreme-Changelog-121182.html)
- SongShow Plus and ZionWorx: no layout description readily available. A SongShow Plus manual with sections "Understanding the SongShow Plus interface" and "Understanding the Control Window" exists on a third-party host but was not read — [Manualzilla](https://manualzilla.com/doc/5831247/song-show-plus?page=10)
- The MediaShout 7 PDF user guide (May 2020) downloaded but could not be parsed (no PDF renderer on this machine) — [MediaShout V7 User Guide PDF](https://www.mediashout.com/wp-content/uploads/2019/04/V7-User-Guide-May-2020.pdf)
- No panel proportions are published by any vendor.

## 2. Where are the key live-control actions (go live, clear/black/logo, next/previous, search)?

### Takeaway
Clear/black/logo placement splits two ways: top-right toolbar buttons (EasyWorship) versus a clear-button stack beside the output preview on the right (ProPresenter). Going live is double-click or click-on-slide almost everywhere, and search lives either in the library panel (EasyWorship, FreeShow) or at the far left of the top toolbar (ProPresenter).

### Cited Findings
- EasyWorship 7: Live, Logo, Black and Clear buttons are in the top right-hand corner — [EasyWorship blog](https://easyworship.com/blog/7-easyworship-basics)
- EasyWorship 7: double-clicking an item in the Preview Area sends it live; Preview has forward/back buttons that do not move the live output; the Live Area has on-screen forward/back arrows and shortcut keys; double-clicking a slide while on Logo, Black or Clear resumes output — [EasyWorship support, Quick Start](https://support.easyworship.com/support/solutions/articles/24000020385)
- EasyWorship 7: search sits in the Resource Area and covers all libraries, with a toggle icon at the left of the box switching between title/reference search and keyword search — [EasyWorship support, Quick Start](https://support.easyworship.com/support/solutions/articles/24000020385)
- ProPresenter 7: clicking a slide in the slide area sends it live; Search is the first item on the top toolbar and searches libraries (or SongSelect when signed in); Clear groups and per-layer clear buttons sit to the right of the Preview window — [Renewed Vision support](https://support.renewedvision.com/hc/en-us/articles/360041345954-Understanding-The-ProPresenter-User-Interface)
- MediaShout 7: pages inside cues in the Script Area are "fired"; the Control Screen article does not state where Black/Logo/Clear or next/previous controls are — [MediaShout 7 User Guide, Control Screen](https://mediashout.com/docs/mediashout-7-user-guide/user-interface/control-screen/)
- OpenLP 3: items are sent from the Library to the Preview or Live Slide Controller, and the Service Manager is where items go live; the Live Slide Controller moves between slides — [OpenLP manual, Glossary](https://manual.openlp.org/glossary.html)
- Proclaim: a single click on any slide navigates to it in the live presentation; left/right arrows move through slides in order; Quick Screens appear on the right while On Air (snippet) — [Proclaim support, Volunteer Reference Guide](https://support.proclaim.logos.com/hc/en-us/articles/19863193393805-Volunteer-Reference-Guide)
- FreeShow: in the drawer, a single click previews and a double click starts the show or sends media to output; drawer search is on the right side (Ctrl/Cmd+F); output is organised as background, slide and overlay layers that can be set and cleared, with a Lock Output option — [FreeShow docs, Drawer](https://freeshow.app/docs/drawer); [FreeShow docs, Features](https://freeshow.app/docs/features)
- Presenter (legacy): a green box marks the live slide in the right-hand slide set — [WorshipTools docs](https://www.worshiptools.com/en-us/docs/14-pr-services-intro)

### Inferences
- Two interaction models coexist: "stage then commit" (EasyWorship, OpenLP: select into Preview, then Go Live) and "click is live" (ProPresenter, Proclaim, FreeShow, Presenter). A layout preset that moves panels without also matching this click behaviour will still feel wrong to a switcher; the preset probably needs a paired "single click goes live vs previews" setting.
- Clear controls travel with the output preview in the newer apps and with the top toolbar in the EasyWorship lineage.

### Gaps
- MediaShout 7 positions for Black, Logo, Clear and next/previous were not documented on the page read.
- OpenLP's blank-to-black/theme/desktop buttons and their position (unverified recollection: a blank drop-down on the Live Slide Controller's toolbar, beside previous/next) were not in the pages read.
- FreeShow clear-button and next/previous positions not sourced (unverified recollection: under the output preview on the right).
- Proclaim's On Air button position not sourced (unverified recollection: top right of the main window).

## 3. Can users move, dock, float, hide or resize panels? Are layouts saved? Alternate modes?

### Takeaway
Only OpenLP offers true free docking (drag by title bar, tab, float, lock). EasyWorship, ProPresenter, MediaShout, Proclaim and FreeShow offer fixed arrangements with mode or view switches and show/hide toggles, so one preset per app (plus an EasyWorship variant or two) covers what nearly all of their users actually see.

### Cited Findings
- OpenLP 3: a panel can be dragged by its title bar to the left, right, top or bottom of the window; dropping one on another makes a tabbed group with tabs at the bottom; a panel can be kept as a separate window; panels resize by dragging an edge and hide via their X or the View menu — [OpenLP manual, Configuring the Main Window](https://manual.openlp.org/configure_ui.html)
- OpenLP 3: View menu "Layout Presets": Show all; Setup (Preview, Library, Service); Live (Live panel and Service). "Lock visibility of the panels" / Lock Panels freezes the arrangement to prevent accidental changes — [OpenLP manual, Menu Items](https://manual.openlp.org/menu_items.html); [OpenLP manual, Configuring the Main Window](https://manual.openlp.org/configure_ui.html)
- EasyWorship 7: three fixed views chosen from the View menu; the Resource Area is collapsible. No docking or floating is described — [EasyWorship support, Quick Start](https://support.easyworship.com/support/solutions/articles/24000020385)
- ProPresenter 7: modes on the toolbar are Show, Edit, Reflow, Bible, and a More drop-down (Stage Editor, Theme Editor, CCLI Editor, Props Editor, Masks Editor). Show mode has Grid, Table/Outline and Easy views. Hideable: the outline view, the ProContent/Media Bin section and its playlist columns; Bible and Store buttons can be removed in preferences. The article does not describe moving or re-docking panels — [Renewed Vision support](https://support.renewedvision.com/hc/en-us/articles/360041345954-Understanding-The-ProPresenter-User-Interface)
- MediaShout 7: Presenter View (View > Mode > Presenter View, Ctrl+Alt+V) replaces the Edit Area with a playback-focused view showing more of the script, suggested for volunteers and first-time operators. No docking is described — [MediaShout 7 User Guide, Control Screen](https://mediashout.com/docs/mediashout-7-user-guide/user-interface/control-screen/)
- Proclaim: Edit and Preview modes toggled at the top of the window, On Air state, and Full view vs Grid view while previewing or On Air (snippet) — [Proclaim support, Grid View](https://support.proclaim.logos.com/hc/en-us/articles/19863521019021-Previewing-And-Controlling-Using-Grid-View)
- FreeShow: the drawer toggles with Ctrl/Cmd+D and resizes by dragging its top line; slide views are Grid, Simple, List, Lyrics — [FreeShow docs, Drawer](https://freeshow.app/docs/drawer); [FreeShow docs, Views](https://freeshow.app/docs/views)
- VideoPsalm: a simplified Viewer Mode for volunteers is reported (snippet; aggregator) — [Techjockey](https://www.techjockey.com/detail/videopsalm)

### Inferences
- Because five of the six documented apps have fixed arrangements, "familiar layout" for their users means one canonical picture per app. OpenLP users may have personalised layouts, but the Show all default is the only one a preset can reasonably target.
- Three vendors ship a stripped-down operator mode (MediaShout Presenter View, ProPresenter Easy view, VideoPsalm Viewer Mode). This is evidence that vendors themselves see the full editing layout as too much for volunteers; a simplified operator mode is the norm, not a differentiator.
- OpenLP's Lock Panels exists specifically to stop accidental rearrangement, a caution worth copying if presets are user-editable.

### Gaps
- Whether OpenLP persists a customised layout across restarts is not stated in the manual pages read (unverified recollection: it does, via saved window state).
- Whether ProPresenter 7 panel splitters can be dragged to resize, and whether MediaShout 7 panes are resizable, was not stated.
- No statement found on whether EasyWorship remembers splitter positions.

## 4. Cross-app concept and terminology mapping

### Takeaway
The same four concepts carry different names in every app: the running order (Schedule / Playlist / Script / Service / Order of service / Project / Agenda), the content store (Resource Area / Library / Drawer), one unit of content (item / presentation / cue / show), and the output (Live / Preview / Main Display / On Air).

### Cited Findings

| Concept | EasyWorship 7 | ProPresenter 7 | MediaShout 7 | OpenLP 3 | Proclaim | FreeShow | Presenter (WorshipTools) | VideoPsalm |
|---|---|---|---|---|---|---|---|---|
| Running order for a service | Schedule | Playlist | Script | Service (Service Manager, service file) | Presentation / order of service | not sourced | Service | Agenda |
| One entry in it | schedule item | presentation (in a playlist) | Cue | service item / Library Item | service item | Show | service item | not sourced |
| Sub-unit shown on screen | slide | slide | Page | slide | slide | slide | slide | not sourced |
| Content store | Resource Area (Songs, Scriptures, Media, Presentations, Themes) | Library; Media Bin; Audio Bin; ProContent | Library tab; Cue Library plug-in | Library (plugin tabs) | not sourced | Drawer (Shows, Media, Audio, Overlays, Templates, Scripture, Calendar, Functions) | not sourced | not sourced |
| Staging view | Preview Area | none named (Preview shows live output) | bottom Viewer can show next item | Preview Pane / Preview Slide Controller | Preview mode | single-click preview in drawer | none named | not sourced |
| What the audience sees | Live Area / Live | Preview window (shows what is live); Audience screens | Main Display (top Viewer) | Live / Live Slide Controller | On Air | Output | "preview pane" showing what is projected | not sourced |
| Act of sending | Go Live | click slide | Fire | go live | go On Air; click slide | show in output | not sourced | not sourced |
| Styling preset | Theme | Theme; Look (per-screen) | Presets / FX | Theme (Theme Manager) | not sourced | Template | template | theme |
| Persistent on-screen element | not sourced | Props; Messages; Announcement layer | Key Objects | not sourced | not sourced | Overlays | not sourced | not sourced |
| Performer-facing screen | not sourced | Stage screen | Stage Display | not sourced | not sourced | Stage (unverified) | not sourced | not sourced |
| Blank states | Logo, Black, Clear | Clear (per layer, clear groups) | not sourced | not sourced | Quick Screens | clear layers; Clear all | not sourced | not sourced |

Sources for the table rows:
- EasyWorship terms — [EasyWorship support, Quick Start](https://support.easyworship.com/support/solutions/articles/24000020385); [EasyWorship blog](https://easyworship.com/blog/7-easyworship-basics)
- ProPresenter terms — [Renewed Vision support](https://support.renewedvision.com/hc/en-us/articles/360041345954-Understanding-The-ProPresenter-User-Interface)
- MediaShout terms — [MediaShout 7 User Guide, Control Screen](https://mediashout.com/docs/mediashout-7-user-guide/user-interface/control-screen/)
- OpenLP terms — [OpenLP manual, Glossary](https://manual.openlp.org/glossary.html)
- Proclaim terms (snippet) — [Proclaim support, Volunteer Reference Guide](https://support.proclaim.logos.com/hc/en-us/articles/19863193393805-Volunteer-Reference-Guide)
- FreeShow terms — [FreeShow docs, Drawer](https://freeshow.app/docs/drawer); [FreeShow docs, Features](https://freeshow.app/docs/features)
- Presenter terms — [WorshipTools docs, Intro to Services and Items](https://www.worshiptools.com/en-us/docs/14-pr-services-intro)
- VideoPsalm "agenda" (snippet) — [Softpedia](https://www.softpedia.com/get/Others/Home-Education/VideoPsalm.shtml)
- Worship Extreme calls its running order a "cue list" (Planning Center plans import as Worship Extreme cue lists) — [Planning Center integrations, Worship Extreme](https://planningcenter.com/integrations/worshipextreme)

### Inferences
- "Preview" is a false friend: in EasyWorship and OpenLP it is a private staging pane, while in ProPresenter (and legacy Presenter) the pane called Preview shows what is live. A preset that relabels panels per source app must not carry the word across unchanged.
- "Library" is the commonest word for the content store (ProPresenter, MediaShout, OpenLP); "Schedule" and "Resource Area" are EasyWorship-specific.
- Renaming visible labels to the source app's vocabulary is likely to matter as much as panel position, because every vendor's help, training videos and volunteers' habits are keyed to these words.

### Gaps
- Cells marked "not sourced" could not be confirmed from vendor material in this session. Unverified recollection: FreeShow's running order is a "Project"; Proclaim's file is a "Presentation".
- SongShow Plus ("Program"?) and ZionWorx ("Playlist"?) terms not verified.

## 5. How many distinct layout archetypes are there really?

### Takeaway
Three archetypes cover the documented apps, with a fourth minor variant: (A) schedule-left, dual Preview/Live, library-bottom (EasyWorship); (B) library/playlist-left, slide-grid-centre, output-right, media-bottom (ProPresenter, and by the pages read, FreeShow and Proclaim in rough outline); (C) order-left, editor-centre, tools/viewers-right under a ribbon (MediaShout); and (D) free-docking multi-panel with library-left and service-right (OpenLP).

### Cited Findings
- Archetype A evidence: Schedule far left, Preview middle, Live beside it, Resource Area along the bottom, Live/Logo/Black/Clear top right — [EasyWorship blog](https://easyworship.com/blog/7-easyworship-basics); [EasyWorship support, Quick Start](https://support.easyworship.com/support/solutions/articles/24000020385)
- Archetype B evidence: libraries and playlists left, slide area centre, Preview and clear buttons right, Media Bin bottom — [Renewed Vision support](https://support.renewedvision.com/hc/en-us/articles/360041345954-Understanding-The-ProPresenter-User-Interface)
- Archetype B relatives: FreeShow has a bottom drawer for shows/media and a default slide Grid view — [FreeShow docs, Drawer](https://freeshow.app/docs/drawer); [FreeShow docs, Views](https://freeshow.app/docs/views). Proclaim has the order of service on the left and Quick Screens on the right when On Air (snippet) — [Proclaim support, Get Started](https://support.proclaim.logos.com/hc/en-us/articles/19863185772813-Get-Started-with-Proclaim). Legacy Presenter has service left, slides right and the output preview at bottom left — [WorshipTools docs](https://www.worshiptools.com/en-us/docs/14-pr-services-intro)
- Archetype C evidence: Script Area left, Edit Area centre with Edit Ribbon, Layers/Library/Viewers tabs right, Main Ribbon on top; Presenter View swaps the editor out for a larger script — [MediaShout 7 User Guide, Control Screen](https://mediashout.com/docs/mediashout-7-user-guide/user-interface/control-screen/)
- Archetype D evidence: six toggleable, draggable, tabbable panels with Show all / Setup / Live presets — [OpenLP manual, Menu Items](https://manual.openlp.org/menu_items.html); [OpenLP manual, Configuring the Main Window](https://manual.openlp.org/configure_ui.html)

### Inferences
- Constant across all archetypes: the running order is on the left (OpenLP being the likely exception, with Service on the right per unverified recollection). The real differences are (1) whether there is a separate staging Preview pane, (2) whether the content store is a bottom band or a left column, and (3) whether the centre is a slide grid or an editor.
- A product with three layout presets ("EasyWorship-style", "ProPresenter-style", "OpenLP-style") would cover the default view of the four highest-priority apps except MediaShout; MediaShout's Presenter View is close enough to archetype B (script left, pages large, viewers right) that a fourth preset may be unnecessary for operators, though its ribbon has no equivalent.
- The slim-down operator modes (MediaShout Presenter View, ProPresenter Easy view) converge on the same shape: order on the left, big slide thumbnails in the middle, output on the right. That shape is the safest default for a volunteer-facing product.

### Gaps
- Archetype placement of FreeShow, Proclaim and current Presenter rests on partial sourcing; VideoPsalm, Worship Extreme, SongShow Plus and ZionWorx are unclassified.

## 6. Evidence that unfamiliar layout or relearning is a real switching barrier for volunteers

### Takeaway
Direct evidence is thin and mostly old or commercially interested. The one independent forum thread found (ControlBooth, 2016) shows both the fear ("they'd get lost") and the counter-experience (volunteers coped once inside). No Reddit r/churchtech thread, Capterra review or G2 review specifically about layout relearning was retrieved.

### Cited Findings
- brianberg73, 21 Jan 2016: "Our volunteers aren't very technical and I'd be afraid they'd get lost in ProPresenter." — [ControlBooth, Projection Software for a church](https://www.controlbooth.com/threads/projection-software-for-a-church.39380/)
- Drew Schmidt, 18 Jan 2016, in the same thread, says the hard part is stepping in from PowerPoint, "especially for volunteers" — [ControlBooth](https://www.controlbooth.com/threads/projection-software-for-a-church.39380/)
- Jonathan D., 30 Jan 2016, same thread, says there will be a learning curve moving from anything else — [ControlBooth](https://www.controlbooth.com/threads/projection-software-for-a-church.39380/)
- Counter-evidence: GreyWyvern, 1 Feb 2016, same thread, reports that once volunteers were in the program they had no trouble (the poster had moved from MediaShout, and named the Windows-to-Mac change as the main hurdle) — [ControlBooth](https://www.controlbooth.com/threads/projection-software-for-a-church.39380/)
- Vendors treat volunteer simplicity as a selling point: MediaShout's guide suggests Presenter View for volunteers and first-time operators — [MediaShout 7 User Guide, Control Screen](https://mediashout.com/docs/mediashout-7-user-guide/user-interface/control-screen/); MediaShout publishes a page on the easiest software for volunteers (competitor marketing, biased) — [MediaShout](https://mediashout.com/best-church-presentation-software-for-volunteers/)
- EasyWorship kept a view that "looks more like the older versions" when it changed layout in version 7, which shows a vendor preserving a familiar layout for existing users — [EasyWorship support, Quick Start](https://support.easyworship.com/support/solutions/articles/24000020385)
- Review and comparison sites assert ProPresenter has a steeper learning curve for weekend volunteers than EasyWorship; these are opinion pieces, several with evident affiliate or vendor bias, and give no measurements — [Learn of Christ comparison](https://learnofchrist.com/resources/compare/propresenter-vs-easyworship); [Risen Media comparison](https://risenmedia.io/comparison-guide/propresenter-vs-easyworship/)
- A Proclaim user advises another to try Grid view when On Air because it is easier to see what is coming up, showing that operators care about which view they run from (snippet) — [Logos community, Proclaim feedback](https://community.logos.com/categories/feedback-proclaim/p26)

### Inferences
- The strongest evidence for "familiar layout matters" is behavioural, from vendors: EasyWorship retained an old-style view through a redesign, and OpenLP added Lock Panels. Vendors do not keep legacy layouts alive without user pressure.
- The forum evidence points to fear of volunteers getting lost as a reason not to switch, more than to actual failure after switching. A familiar-layout preset therefore plausibly works at the decision stage (reassuring the tech lead who chooses) as much as at the operating stage.
- Claims about "weeks of training" on comparison sites should not be quoted as fact.

### Gaps
- No r/churchtech, r/ProPresenter, Capterra or G2 quotes specifically about layout relearning were retrieved; searches returned vendor and affiliate pages. This needs a dedicated pass on Reddit and on review sites, which were not reachable through general search here.
- No quantitative data (training time, error rates, churn attributed to relearning) was found anywhere.
- The only independent thread is from 2016 and concerns EasyWorship 2009-era and ProPresenter 6-era products.
