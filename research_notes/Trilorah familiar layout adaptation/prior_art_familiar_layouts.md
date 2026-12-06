# Prior art: software that adapts its interface to resemble a user's previous tool, and the HCI evidence

Research date: 2026-11-30. Classification used throughout:
- **STATIC PRESET** = vendor ships a hand-made imitation (keymap, layout, theme) the user picks from a list.
- **IMPORTED CONFIG** = the app reads the other app's own settings/customisation file.
- **LIVE DETECTION** = the app notices the other app on the machine (or reads its running UI) and reconfigures itself.

Source-quality note: most product facts below come from web-search summaries of official docs and trade press; I did not open every primary page in full. Where the sources disagree, or a claim is vendor marketing, it is flagged.

---

## 1. Keymap / behaviour presets (editors, 3D, video, graphics, DAWs)

### Takeaway
"Pick the keymap of the app you came from" is thoroughly established practice across code editors, 3D, NLE and paint tools; it is almost always a static preset chosen from a dropdown or onboarding screen. Real import of the old tool's settings file exists mainly in code editors (VS Code's Sublime importer, JetBrains, Cursor, Zed), where the config formats are open JSON/text.

### Cited Findings

**Code editors**
- Microsoft publishes "Sublime Text Keymap and Settings Importer" for VS Code (publisher ms-vscode); the Marketplace listing showed roughly 2.35 million installs at search time. Keybindings are a static remap applied on install; settings are an IMPORTED CONFIG — the extension prompts on first launch to import the user's Sublime settings, and can be re-run from the Command Palette. The listing admits not all Sublime commands have VS Code equivalents. — [VS Marketplace](https://marketplace.visualstudio.com/items/ms-vscode.sublime-keybindings); background in [VS Code blog, Apr 2017](https://code.visualstudio.com/blogs/2017/04/10/sublime-text-roundup)
- JetBrains IDEs: the first-run Import Settings dialog can import from a VS Code install — "keymap, a UI theme set, installed extensions, and recent projects" (IMPORTED CONFIG, on first run). A "VSCode Keymap" plugin is the static-preset route. JetBrains also publishes a "Migrate from Cursor" page. — [IntelliJ IDEA help: move from VS Code](https://www.jetbrains.com/help/idea/how-to-move-to-intellij-idea-from-vs-code.html.md); [Migrate from Cursor](https://www.jetbrains.com/help/idea/migrate-from-cursor.html)
- Community extensions port JetBrains shortcuts into VS Code (static preset; author states not all bindings transferred). — [vscode-jetbrains-keybindings](https://github.com/cbeninati/vscode-jetbrains-keybindings)
- Zed: `base_keymap` setting with options VS Code, Atom, Emacs (beta), JetBrains, Sublime Text, TextMate, Cursor, None (STATIC PRESETS, chosen in onboarding). Zed's official migration guide says that during setup you can import key *settings* from VS Code, and that there is a "zed: import VS Code settings" command, but that Zed "doesn't import extensions or keybindings." — [Zed: migrate from VS Code](https://zed.dev/docs/migrate/vs-code); [Zed key bindings](https://zed.dev/docs/key-bindings.html). A third-party tutorial claims Zed detects other editors on the machine and offers to import keybindings; this contradicts the official doc and should not be relied on. — [tech-insider.org](https://tech-insider.org/ca/zed-editor-setup-2026/)
- Cursor (a VS Code fork): official docs say VS Code settings, keybindings, extensions and themes import "in one click" (IMPORTED CONFIG). A Cursor forum staff reply notes the button moved and that one entry point imports settings+keybindings but not extensions; extensions come from Open VSX, so not everything carries over. Forum thread title shows users also asking how to get a "VSCode like UI" (sidebar on the left) — i.e. import covers settings, not always layout. — [Cursor: migrate from VS Code](https://cursor.com/help/getting-started/migrate-vscode); [Cursor forum: import moved](https://forum.cursor.com/t/import-vsc-settings/170503); [Cursor forum: VSCode-like UI](https://forum.cursor.com/t/how-to-move-primary-side-bar-on-cursor-to-the-left-vscode-like-ui-and-import-preferences/152098)

**3D / CAD navigation**
- Blender ships two built-in keymaps: default and "Industry Compatible", described as more closely matching other 3D applications (STATIC PRESET). The 2018 design task says it is for people using Blender in a pipeline alongside industry-standard apps, is not meant to replace the default, and uses Maya (modelling/animation) and ZBrush (sculpt/paint) as tie-breakers. The manual page says the shortcut list is not comprehensive, and its contents changed between versions (e.g. Q meaning changed after 2.80). — [Blender manual: Industry Compatible Keymap](https://docs.blender.org/manual/en/4.1/interface/keymap/industry_compatible.html); [Blender design task #54963](https://projects.blender.org/blender/blender/issues/54963)
- Autodesk Fusion: Preferences > General > "Pan, Zoom, Orbit shortcuts" offers Fusion (default), Alias, Inventor, SolidWorks, and per a newer Autodesk guide also Tinkercad and PowerMill (STATIC PRESET, mouse navigation only). — [Fusion preferences reference](https://help.autodesk.com/cloudhelp/ENU/Fusion-GetStarted/files/GUID-878489CD-3A23-4303-8450-C2F4F8E410B1.htm); [Autodesk blog](https://www.autodesk.com/products/fusion-360/blog/quick-tip-pan-zoom-orbit-preferences/)
- Shapr3D has "Navigation Presets" modelled on other CAD packages (STATIC PRESET). — [Shapr3D support](https://support.shapr3d.com/hc/en-us/articles/7873881091356)
- SketchUp users filed a feature request for pan/orbit/zoom options matching other CAD programs — evidence of demand where the preset is absent. — [SketchUp forum](https://forums.sketchup.com/t/fr-pan-orbit-zoom-control-options-to-match-other-cad-programs/45669.md)

**Video editors**
- DaVinci Resolve: Keyboard Customization has a preset dropdown including Adobe Premiere Pro, Apple Final Cut Pro X, Avid Media Composer and Pro Tools; custom presets can be imported/exported/saved (STATIC PRESETS + own-format import). Guides differ on the exact list by version. — [Storyblocks guide](https://www.storyblocks.com/resources/blog/davinci-resolve-keyboard-shortcuts); [TourBox guide](https://www.tourboxtech.com/en/news/davinci-resolve-keyboard-shortcuts-guide.html)
- Reception caveat: a 2019 Blackmagic forum thread complains the Premiere preset "got more than half of them wrong" and advises building your own. Old complaint; may have improved. — [Blackmagic forum](https://forum.blackmagicdesign.com/viewtopic.php?p=510627)
- Avid Media Composer 2022.7 added Premiere Pro and Resolve keyboard mappings — the incumbent itself now ships competitors' keymaps. — [ProVideo Coalition](https://www.provideocoalition.com/avid-media-composer-updated-to-2022-7-now-with-competing-keyboard-layouts/)

**Paint / image editors**
- Krita ships shortcut schemes for Photoshop and Paint Tool SAI, chosen under Settings > Configure Krita > Keyboard Shortcuts > Shortcut Schemes; extra scheme files can be dropped into the config folder. Krita also has a manual page "Introduction to Krita coming from Photoshop". (STATIC PRESET.) — [Krita shortcut settings](https://docs.krita.org/Shortcuts); [Krita: coming from Photoshop](https://docs.krita.org/Introduction_to_Krita_coming_from_Photoshop)
- Affinity: help pages say defaults "broadly follow industry standards and common use in other applications" and are customisable; no named Photoshop preset was found in the docs. — [Affinity Photo 2 help](https://affinity.help/photo2/en-US.lproj/pages/Workspace/shortcuts.html)
- GIMP's old manual told former Photoshop users they could rebind keys to match, while recommending defaults. — [GIMP 1.0 user manual](https://www.enet.umn.edu/docs/software/linux/gimp/GimpUserManaul_v1.0.0/dyn_key.html)

**DAWs**
- REAPER: Pro Tools imitation is community-made, not vendor-shipped — themes such as "Pro Tools 12.5" by revsfmc (icons/track layouts/colours near-exact, transport cosmetic only) and community configs with Pro Tools/Ableton/Cubase-style hotkeys. Keymaps import via the Actions list and overwrite existing bindings. — [LANDR: best Reaper themes](https://blog.landr.com/10-best-reaper-themes); [KVR thread](https://www.kvraudio.com/forum/viewtopic.php?p=9153485)
- Cockos publishes a vendor-written "SONAR to REAPER" migration guide (documentation, not a preset). — [reaper.fm PDF](https://www.reaper.fm/guides/SONARtoREAPER.pdf)

### Inferences
- The dominant pattern is keymap-only. Keymaps are cheap to imitate because they are a flat command→key table; the recurring failure mode is incompleteness (commands with no equivalent) — stated outright by VS Code's Sublime importer, the JetBrains-keybindings extension, and Blender's manual, and complained about for Resolve's Premiere preset.
- Vendors position these as an on-ramp, not the canonical experience (Blender: "not meant to replace the default"). A preset that is half-right may be worse received than none (Resolve forum).
- Actual file import happens where the source format is open and documented (VS Code JSON). Closed, binary or proprietary formats get static imitation instead.

### Gaps
- No install/adoption numbers found for Blender's Industry Compatible keymap, Resolve presets, Krita schemes or JetBrains keymap plugins. Only the VS Code Sublime figure (~2.35M installs) was obtained; other VS Code keymap extensions (Vim, IntelliJ, Visual Studio, Atom) were not individually checked.
- Figma/Sketch: nothing found on either shipping the other's keymap or layout; not verified.
- Photopea: no source retrieved describing its Photoshop-like UI (widely asserted, but unsourced here).
- Pro Tools-style key-command sets in Studio One, Cubase, Logic: not confirmed by any retrieved source (a Steinberg forum thread on "Pro Tools key commands" surfaced but was not read).
- JetBrains built-in Eclipse / Visual Studio / NetBeans keymaps: not confirmed by retrieved sources.

---

## 2. Layout / workspace presets mimicking competitors — and which ones actually import the competitor's file

### Takeaway
Whole-layout imitation is also established, but rarer than keymaps and nearly always a static, hand-built preset (LibreOffice Tabbed, Zorin layouts, WPS, PhotoGIMP). The clear case of importing a competitor's *layout/customisation file* is the AutoCAD-compatible CAD family (BricsCAD partial CUI/CUIX and workspace import; ZWCAD's claimed CUIX compatibility) — possible only because those products clone AutoCAD's command set and file formats.

### Cited Findings

**Office suites**
- LibreOffice 6.2 (Feb 2019) made the NotebookBar an optional, non-experimental UI with Tabbed, Groups and Contextual styles; "Tabbed" is described as most similar to the Microsoft Office Ribbon. Selected via View > User Interface. — [Hexus on LibreOffice 6.2](https://HEXUS.net/tech/news/software/127301-libreoffice-62-notebookbar-now-available/); [LibreOffice help: notebook bar](https://help.libreoffice.org/latest/bn/text/shared/01/notebook_bar.html)
- The LibreOffice Writer guide says Tabbed "provides a familiar interface for users coming from proprietary office suites such as Microsoft Office"; the Calc Guide 26.2 lists seven UI variants (incl. Standard Toolbar, Single Toolbar, compact variants) and says Tabbed can be customised in Tools > Customize > Notebookbar. (STATIC PRESET, user-selected.) — [Writer Guide 7.5 ch.21](https://books.libreoffice.org/en/WG75/WG7521-UserInterfaceVariants.html); [Calc Guide 26.2 ch.17](https://books.libreoffice.org/en/CG262/CG26217-UserInterfaceVariants.html)
- As of mid-2026 (LibreOffice 26.8 coverage) the Tabbed UI is still "not enabled by default". — [OMG Ubuntu, Jun 2026](https://www.omgubuntu.co.uk/2026/06/l)
- WPS Office defaults to a ribbon matching Microsoft Office and offers an Interface switch to a static Office-2003-style menu (applies after restart) — i.e. it mimics two generations of the incumbent. — [Laptop Mag review](https://www.laptopmag.com/reviews/software/wps-office); [PCWorld review 2017](https://www.pcworld.com/article/3226453/software-productivity/wps-office-2016-review-office-alternative.html)
- WPS Office, ONLYOFFICE and FreeOffice are all described as using a ribbon "aping the UI approach of Microsoft Office". — [Everand article, 2021](https://www.everand.com/article/517766865/User-Interface-And-Experience)
- Mirror case: when Microsoft itself broke familiarity with the Office 2007 ribbon, third parties sold "Classic Menu for Office" add-ins restoring 2003 menus. — [Computerworld](https://www.computerworld.com/article/1651620/office-2007-add-on-adds-back-classic-menus.html); [Softpedia](https://www.softpedia.com/get/Office-tools/Other-Office-Tools/Classic-Menu-for-Office.shtml)

**Image editors**
- PhotoGIMP (Diolinux, GPL-3.0) is a configuration patch — not a fork — that reorganises GIMP's tools, adds a splash screen, icon and name to make GIMP "look and work more like Photoshop"; started on GIMP 2.10, later releases target GIMP 3.0+. Installed by copying config folders over GIMP's config directory (STATIC PRESET, third-party, delivered as config files). — [Diolinux/PhotoGIMP](https://github.com/Diolinux/PhotoGIMP); [PetaPixel, Jun 2020](https://petapixel.com/2020/06/30/photogimp-makes-gimp-more-familiar-to-photoshop-users/)
- Reception: covered by PetaPixel, Softpedia, It's FOSS, Xataka; multiple mirrors/forks exist. Press framing (Xataka headline) explicitly raises the "Adobe can't stop it" angle. — [Softpedia](https://news.softpedia.com/news/photogimp-brings-the-photoshop-look-and-feel-on-linux-530361.shtml); [Xataka Brasil](https://www.xataka.com.br/informatica/brasileiro-replicou-photoshop-no-gimp-e-gratuito-codigo-aberto-e-a-adobe-nao-pode-fazer-nada-para-impedi)

**Desktops**
- Zorin OS's "Zorin Appearance" tool switches the whole desktop between layouts resembling other OSes. Free Core/Lite: Windows, Windows List, Touch, GNOME-style. Pro (paid): adds macOS-like, Windows 11-like, Windows Classic, Ubuntu/Unity-like; up to eight layouts by release. Zorin OS 18 (beta Sept 2025) adds more. (STATIC PRESETS; familiarity is literally the paid upsell.) — [Linux Magazine](https://www.linux-magazine.com/Online/Features/Impersonating-Other-Systems-with-the-Zorin-Appearance-Tool); [The Register, Sep 2025](https://www.theregister.com/2025/09/24/zorin_os_18_beta/)
- Known defect: selecting the Touch layout removed the layout chooser from Zorin Appearance, leaving no UI route back. — [Linux Magazine](https://www.linux-magazine.com/Online/Features/Impersonating-Other-Systems-with-the-Zorin-Appearance-Tool)
- Trade press positions Zorin as the distro for migrating from Windows. — [The New Stack](https://thenewstack.io/zorin-os-the-perfect-linux-distro-for-migrating-from-windows/)

**CAD (the import case)**
- BricsCAD: help states partial CUI/CUIX customisation files can be loaded, and custom workspaces can be loaded/saved from CUI/CUIX, with the explicit limit "Only the partial customization files can be migrated, not the main CUI or CUIX files." The Customize dialog's File menu has "Import workspace(s)" from another CUI file. (IMPORTED CONFIG — of the competitor's layout file — but partial and manual.) — [BricsCAD help: migrating custom files](https://help.bricsys.com/en-us/document/bricscad/getting-started-with-bricscad/migrating-custom-files); [BricsCAD help: workspaces](https://help.bricsys.com/en-us/document/bricscad/customization/workspaces)
- Bricsys migration guide maps AutoCAD files to BricsCAD equivalents (ACAD.CUIx → DEFAULT.CUI, ACAD.LSP → ON_START.LSP), tells users to copy aliases from ACAD.pgp into DEFAULT.pgp, and to export tool palettes as XTP from AutoCAD and import them; warns about hard-coded paths. All manual steps. — [BricsCAD Migration Guide 2026 (PDF)](https://boa.bricsys.com/static/files/Migration_Guide_2026_EN.pdf); [Bricsys blog: 24 tips](https://www.bricsys.com/blog/24-tips-for-moving-from-autocad-to-bricscad)
- ZWCAD 2025: vendor claims it is "fully compatible with AutoCAD's CUIX files, allowing you to transfer interface configurations quickly"; also ships a "ZWCAD Classic" workspace alongside ribbon workspaces. Vendor marketing — unverified. — [ZWSOFT news](https://www.zwsoft.com/news/products/zwcad-2025-enhanced-ui); [ZWCAD UI guide](https://www.zwsoft.com/user-guide/zwcad-user-interface)
- GstarCAD's "migration" feature only moves settings between GstarCAD releases (workspace, toolbars, ribbon, keyboard), not from AutoCAD. — [Gstarsoft blog](https://blog.gstarcad.net/how-to-migrate-from-a-previous-release/)

**Research prototypes that rearrange an existing app's UI from outside**
- "User Interface Façades" (Stuerzlinger, Chapuis, Phillips, Roussel, UIST 2006): users select, drag and drop duplicated screen regions of unmodified applications to build their own layouts; implemented in the Metisse window system. — [paper page](https://vvise.iat.sfu.ca/pubs/stuerzlinger2006uifacades)
- "Prefab" (Dixon & Fogarty, CHI 2010): reverse-engineers interface structure from raw pixels to add or modify behaviour of existing GUIs without source access. — [researchr entry](https://researchr.org/publication/DixonF10); [Prefab papers](https://prefab.github.io/papers.html)

### Inferences
- Summary table (from the findings above):

| Product | What is mimicked | Mechanism |
|---|---|---|
| LibreOffice Tabbed | MS Office ribbon layout | Static preset, opt-in |
| WPS Office | MS Office ribbon + 2003 menus | Static preset (default) |
| PhotoGIMP | Photoshop tool arrangement + shortcuts | Static preset, third-party config overlay |
| Zorin Appearance | Windows/macOS/Ubuntu desktop layouts | Static preset, partly paywalled |
| Krita / Blender / Resolve / Fusion / Shapr3D / Zed | Keys or mouse navigation only | Static preset |
| VS Code Sublime importer, JetBrains, Cursor, Zed | Settings (and sometimes keys) | Imported config |
| BricsCAD, ZWCAD (claimed) | AutoCAD menus/ribbon/workspaces | Imported competitor layout file (partial) |
| REAPER Pro Tools themes | Visual skin + keys | Community static preset |

- Importing a competitor's *layout* file only works when the importer already has a 1:1 command vocabulary (the AutoCAD clones). Without command parity, a layout file is unreadable in any useful sense; a new product would need its own mapping table from the old app's regions/commands to its own.
- Layout mimicry tends to be opt-in and non-default in products with their own identity (LibreOffice, Blender, Zorin Core defaulting to a Windows-like but own-branded look), and default in products whose whole pitch is being a cheaper drop-in (WPS, AutoCAD clones).
- Nobody found here ships a *per-user* reproduction of the layout the user actually had (panel sizes, which docks were open). Even BricsCAD imports the customisation definitions, not the user's live window arrangement.

### Gaps
- GIMP single-window mode history (2.8, default from 2.10), KDE Global Themes, Thunderbird's Supernova layouts, browser bookmark-bar import, Onshape/Fusion UI resemblance, Photopea: named in the brief but no source retrieved; treat as unverified.
- ONLYOFFICE: only one secondary source (ribbon "aping" MS Office); nothing from ONLYOFFICE's own docs.
- Whether BricsCAD or ZWCAD can read AutoCAD profile (.arg) files or auto-locate an AutoCAD install: the BricsCAD help page fetched was only a table of contents; not confirmed.
- Reception data (satisfaction, adoption share) for LibreOffice Tabbed: none found; only that it remains non-default after seven years.
- Church-presentation category (ProPresenter, EasyWorship, MediaShout, OpenLP, etc.): not searched in this task; whether any of them ships a "feels like X" layout is unknown from these notes.

---

## 3. Automatic detection of the previous app and layout reconfiguration; mirroring a live running app

### Takeaway
No shipping product was found that detects the user's previous application and automatically reconfigures its *layout* to match on first run, and none that reads a competitor's live running UI to mirror it. The nearest things are first-run settings import in code editors (detect install → offer import of settings/keys/theme) and research prototypes that restructure an existing app's own UI.

### Cited Findings
- JetBrains IDEs: first-run dialog offers to import from an existing VS Code instance — keymap, theme, extensions, recent projects. This is detection + IMPORTED CONFIG, user-confirmed, and covers theme/keys, not panel layout. — [IntelliJ IDEA help](https://www.jetbrains.com/help/idea/how-to-move-to-intellij-idea-from-vs-code.html.md)
- Cursor: a third-party guide says it detects an existing VS Code installation on first launch and offers import in onboarding; official docs describe a one-click import button. — [tech-insider.org](https://tech-insider.org/vs-code-to-cursor-migration-2026/); [Cursor docs](https://cursor.com/help/getting-started/migrate-vscode)
- VS Code Sublime importer: prompts on first launch after install to import Sublime settings (requires the user to have chosen the extension first). — [VS Marketplace](https://marketplace.visualstudio.com/items/ms-vscode.sublime-keybindings)
- Zed: onboarding offers VS Code settings import and a base-keymap choice; official docs say keybindings and extensions are not imported. — [Zed docs](https://zed.dev/docs/migrate/vs-code)
- Reading another application's on-screen UI exists only as research: Prefab (pixel-based reverse engineering of widget structure, CHI 2010) and UI Façades (window-system-level recomposition, UIST 2006). Both modify or recompose the *same* app's UI; neither transfers one app's arrangement onto a different app. — [Prefab](https://researchr.org/publication/DixonF10); [UI Façades](https://vvise.iat.sfu.ca/pubs/stuerzlinger2006uifacades)

### Inferences
- **Stated clearly: none found.** Across ~30 searches covering editors, office suites, CAD, DAWs, NLEs, paint tools and Linux desktops, every layout-level imitation was a vendor-authored static preset chosen by the user. Detection, where it exists, triggers an *offer to import settings*, not a layout change.
- Therefore the following would be new relative to what was found: (a) first-run detection of the prior app followed by an automatic or one-tap layout match; (b) deriving the layout from the user's *own* prior configuration rather than a generic imitation; (c) any live read of a running competitor UI. (c) has research ancestry in pixel/accessibility-tree reverse engineering but no product precedent found.
- Absence of evidence caveat: this is a negative finding from web search, not an exhaustive patent or product audit.

### Gaps
- No patent search was done (e.g. for "interface emulation based on detected prior application").
- Enterprise "digital adoption" overlays (WalkMe, Whatfix) and OS migration assistants were not examined; they guide users rather than re-layout apps, but this was not verified.
- Whether any worship/presentation product detects a competitor install for *library* import (as opposed to layout) was out of scope here.

---

## 4. Academic HCI: transfer, spatial memory, adaptive/adaptable interfaces, generated and malleable UIs

### Takeaway
The literature strongly supports spatial stability as a driver of expert performance and warns that automatic rearrangement usually costs more than it saves — but the evidence is about stability *within* one interface over time. Direct experimental evidence that copying a *different* application's spatial arrangement speeds relearning was not found; the closest transfer study (Raissi et al., CHI 2020) shows that near-identical-but-different layouts cause measurable interference, which cuts both ways.

### Cited Findings

**Spatial memory and stability**
- Scarr, Cockburn & Gutwin's monograph "Supporting and Exploiting Spatial Memory in User Interfaces" (Foundations and Trends in HCI) sets out design principles for spatial consistency and analyses interfaces that support or disrupt spatial memory. — [now publishers](https://nowpublishers.com/article/DownloadSummary/HCI-046)
- "Testing the robustness and performance of spatially consistent interfaces" tested a spatial interface under translation, rotation, scaling and perspective change; headline result: "spatial stability with scaling dramatically outperforms reflowing" — i.e. keeping relative positions when the window changes beats re-flowing items. — [U Calgary PRISM record](https://prism.ucalgary.ca/items/002efab2-3e14-4ee7-b7e3-6a3f79fae67f/full)
- FastTap (spatially stable grid of commands) was 33% faster per selection than marking menus and robust to view transformations. — [summary via scite author page](https://scite.ai/authors/joey-scarr-1g5Vg0)
- StencilMaps/EphemeralMaps (Scarr, Gutwin, Cockburn, Bunt, 2015): highlighting within spatially stable layouts helps rapid identification, but there can be longer-term performance benefits when highlighting is absent (learning positions matters). — [U Manitoba HCI lab](https://hci.cs.umanitoba.ca/Publications/details/stencilmaps-and-ephemeralmaps-spatially-stable-interfaces-that-highlight-co)

**Novice-to-expert transition and performance dips**
- Cockburn, Gutwin, Scarr & Malacria, "Supporting novice to expert transitions in user interfaces", ACM Computing Surveys 47(2), 2014 — survey organising research on reaching expert performance. — [ACM DOI 10.1145/2659796](https://www.springerprofessional.de/doi/10.1145/2659796)
- Scarr, Cockburn, Gutwin & Quinn, "Dips and ceilings: understanding and supporting transitions to expertise in user interfaces", CHI 2011, pp. 2741–2750. Related abstracts note guidelines encourage shortcut mechanisms yet few users switch to them. — [researchr entry](https://researchr.org/publication/ScarrCGQ11)
- Industry echo: Microsoft's Julie Larson-Green acknowledged a productivity "dip" when users first met the Office 2007 ribbon; one estimate put recovery at 2–3 weeks; a Microsoft-commissioned Forrester survey reported 80% of respondents saying users return to full productivity within 0–4 weeks (vendor-commissioned — weigh accordingly). — [Redmond Magazine, Mar 2007](https://redmondmag.com/Articles/2007/03/01/Changes-for-Better-or-Worse.aspx); [Microsoft archive blog](https://learn.microsoft.com/en-us/archive/blogs/ianpal/impact-of-new-microsoft-office-interface-circa-1990)

**Transfer between similar interfaces**
- Raissi et al., "Retroactive Transfer Phenomena in Alternating User Interfaces" (CHI 2020): interviews found negative transfer in text entry the most reported incident; a lab study varying layout similarity found that even small changes in the interfering interface produced a significant performance drop across the *whole* previously learned interface, shrinking with repeated alternations. Authors note users increasingly alternate between similar interfaces. — [project page, ISIR Sorbonne](https://hci.isir.upmc.fr/project/retroactive-transfer/); [paper PDF](https://bib.dbvis.de/uploadedFiles/RaissiRI_Chi20_submittedCR.pdf)
- An older study on command/shortcut keys reports that inconsistent shortcut representations across applications cause negative transfer and may deter people from learning shortcuts at all (weaker evidence). — [Springer chapter](https://link.springer.com/content/pdf/10.1007/978-0-387-35175-9_50.pdf)

**Adaptive vs adaptable**
- Findlater & McGrenere, "A Comparison of Static, Adaptive, and Adaptable Menus" (CHI 2004): static menus were significantly faster than adaptive; adaptable (user-controlled) faster than adaptive under some conditions; most participants preferred adaptable. — [UBC PDF](https://www.cs.ubc.ca/labs/edapt/papers/findlater2004.pdf)
- Findlater et al.'s "ephemeral adaptation" (CHI 2009) deliberately keeps spatial consistency while adapting, addressing "one of the main drawbacks of spatial adaptation techniques". — [UBC PDF](https://www.cs.ubc.ca/labs/edapt/papers/findlater2009.pdf)
- Split-menu literature: copying (not moving) items into the adaptive section preserves spatial consistency and raises satisfaction; instability makes users oscillate between regions. Vanderdonckt et al. (2019) analyse adaptive menus by spatial, physical, format and temporal stability. — [UCLouvain PDF](https://dial.uclouvain.be/pr/boreal/object/boreal:217498/datastream/PDF_01/view)

**Automatic UI generation / retargeting**
- SUPPLE (Gajos & Weld, IUI 2004; Gajos, Weld & Wobbrock, Artificial Intelligence 2010) treats UI generation as decision-theoretic optimisation: from a declarative functional spec, device constraints and a user-specific cost function it renders an "optimal" interface. SUPPLE++ adds a one-time motor-ability assessment. Reported result: generated interfaces improved speed and accuracy, and for motor-impaired users also satisfaction, versus shipped defaults. Authors frame it as complementing, not replacing, designers. — [SUPPLE project page](https://www.eecs.harvard.edu/~kgajos/research/supple/); [AIJ 2010 paper](https://kgajos.seas.harvard.edu/papers/gajos10supple-aij.pdf); [UIST 2004 paper](https://homes.cs.washington.edu/~weld/papers/gajos-uist-04.pdf)
- UI Façades (UIST 2006) subtitle is "Towards Fully Adaptable User Interfaces" — end-user recomposition of existing GUIs. — [paper page](https://vvise.iat.sfu.ca/pubs/stuerzlinger2006uifacades)

**Malleable software and LLM-era generated interfaces (2024–2026)**
- Ink & Switch, "Malleable Software: Restoring User Agency in a World of Locked-Down Apps" (June 2025; Litt, Horowitz, van Hardenberg, Matthews): argues for tools users can reshape with minimal friction; discusses prototypes Patchwork, Potluck, Embark. — [Ink & Switch essay](https://www.inkandswitch.com/essay/malleable-software/); [Simon Willison note, 11 Jun 2025](https://simonwillison.net/2025/Jun/11/malleable-software)
- Cao, Jiang & Xia, "Generative and Malleable User Interfaces with Generative and Evolving Task-Driven Data Model" (CHI 2025): prototype "Jelly" generates the UI from a task-driven data model that evolves with user needs. — [arXiv 2503.04084](https://arxiv.org/html/2503.04084v1)
- Min, Chen, Cao & Xia, "Malleable Overview-Detail Interfaces" (CHI 2025) and Min & Xia, "Meridian" (UIST 2025); Min, Jiang, Huang & Xia, "Gradual Generation of User Interfaces as a Design Method for Malleable Software" (arXiv Jan 2026). — [arXiv 2601.17975](https://arxiv.org/abs/2601.17975)
- Further 2025–2026 preprints: "Generative Interfaces for Language Models" and "The Interface of Theseus: The Rise of Just-In-Time Interfaces" (titles only; not read). — [arXiv 2508.19227](https://arxiv.org/pdf/2508.19227); [arXiv 2609.06770](https://arxiv.org/pdf/2609.06770)

### Inferences
- What the evidence supports for "match the old app's positions": (1) users rely on spatial memory for expert speed; (2) preserving relative position beats reflow; (3) system-initiated rearrangement is costly and user-controlled adaptation is preferred. Together these make a one-time, user-chosen layout that then *stays put* consistent with the literature, and make a layout that keeps auto-adjusting inconsistent with it.
- What it does not establish: none of these studies measured relearning speed when application B is arranged like application A. That claim is an extrapolation from within-interface spatial-memory results plus general transfer-of-learning theory.
- The Raissi result is a caution: "almost the same" can degrade performance across the whole learned layout, not just the changed parts. A partial imitation (same regions, different contents or behaviours) may trigger more slips than a clearly different layout — and volunteers who alternate between the old app at one venue and the new one at another are exactly the "alternating interfaces" population.
- SUPPLE-style and LLM-era generative UI work shows layout can be computed from a functional model plus a per-user objective; "minimise distance from the user's previous app's arrangement" would be a new objective term — not found in the retrieved work.
- The malleable-software line treats layout as user-owned; a "familiar layout" feature fits that framing if the user can see and undo what changed.

### Gaps
- No retrieved paper named "UI retargeting/remapping" in the cross-application sense; searches on those terms returned nothing relevant.
- Model-based UI development (CAMELEON reference framework, UsiXML) and "ability-based design" (Wobbrock et al.) were not retrieved; no sourced findings.
- The abstracts/full findings of "Dips and Ceilings" and the 2014 ACM CSUR survey were not obtained — only bibliographic confirmation. Their specific claims about performance dips when switching *modalities or interfaces* are therefore not quoted.
- No controlled study found of the Office 2003→2007 transition beyond vendor-commissioned surveys and press estimates.
- Classic transfer-of-learning sources (e.g. identical-elements theory, Singley & Anderson on text-editor transfer, Polson/Kieras cognitive complexity theory) were not retrieved in this pass; they are the most likely place for direct A→B transfer measurements and should be checked.

---

## 5. Legal background (factual summary, not advice)

### Takeaway
US case law has repeatedly declined to protect functional interface *arrangement* through copyright (Lotus: menu hierarchy is a "method of operation"; Apple: only "thin" protection, infringement needs "virtual identity"), while specific artwork, icons, code and overall distinctive appearance (trade dress) remain the riskier ground. Google v. Oracle endorsed letting users carry "accrued talents" to a new product but on narrow fair-use grounds.

### Cited Findings
- Lotus Development Corp. v. Borland International (1st Cir. 1995): Borland copied the words and structure of the Lotus 1-2-3 menu command hierarchy (not code) so that users familiar with 1-2-3 could switch without relearning. The First Circuit reversed the district court and held the hierarchy an uncopyrightable "method of operation" under 17 U.S.C. § 102(b), analogising to VCR buttons — even though alternative hierarchies were possible. — [Wikipedia summary](https://en.wikipedia.org/wiki/Lotus_Development_Corp._v._Borland_International,_Inc.); [opinion text](https://www.panix.com/~jesse/lotus.html)
- The Supreme Court took Lotus but affirmed by an equally divided court (1996), so there is no nationwide Supreme Court precedent on the point. — [Wikipedia summary](https://en.wikipedia.org/wiki/Lotus_Development_Corp._v._Borland_International,_Inc.)
- Apple Computer v. Microsoft (9th Cir. 1994, 35 F.3d 1435): Apple's whole-interface "look and feel" theory failed. The court dissected the GUI, filtered licensed and unprotectable elements (basic desktop-metaphor ideas such as windows, icons, menus), found only "thin" protection remained, and applied a "virtual identity" standard for infringement. — [Justia opinion](https://law.justia.com/cases/federal/appellate-courts/F3/35/1435/605245/); [Wikipedia summary](https://en.wikipedia.org/wiki/Apple_Computer,_Inc._v._Microsoft_Corp.); [Richmond JOLT casenote](https://law.richmond.edu/jolt/v1i1/myers.html)
- Google LLC v. Oracle America (US Supreme Court, 5 April 2021, 6–2): assumed for argument's sake that the Java API declaring code was copyrightable and held Google's reuse fair use, describing it as copying "to reimplement a user interface, taking only what was needed to allow users to put their accrued talents to work in a new and transformative program". Copyrightability itself was left undecided; CRS describes the holding as relatively narrow. — [US Copyright Office summary](https://www.copyright.gov/fair-use/summaries/google-llc-oracle-am-inc-2021.pdf); [CRS Legal Sidebar](https://www.congress.gov/crs_external_products/LSB/PDF/LSB10597/LSB10597.1.pdf); [EFF](https://www.eff.org/deeplinks/2021/04/victory-fair-use-supreme-court-reverses-federal-circuit-oracle-v-google)
- Trade dress: a practitioner note (WilmerHale, 2002) records that companies have sought GUI protection via trade dress, which covers overall appearance including "look and feel". This is commentary, not a holding. — [WilmerHale](https://www.wilmerhale.com/en/sitecore/content/whlaunch/home/research/news-publications/protecting-a-companys-graphical-user-interface-may-6-2002)
- Market behaviour consistent with the above: PhotoGIMP, WPS Office, LibreOffice Tabbed, Zorin's Windows/macOS-like layouts and AutoCAD-compatible CAD have shipped arrangement-level imitations for years (see sections 1–2); press coverage of PhotoGIMP explicitly frames it as something Adobe cannot prevent (journalistic claim, not legal authority). — [Xataka Brasil](https://www.xataka.com.br/informatica/brasileiro-replicou-photoshop-no-gimp-e-gratuito-codigo-aberto-e-a-adobe-nao-pode-fazer-nada-para-impedi)

### Inferences
- The cases draw a consistent line between *arrangement/command structure needed to operate the product* (weakly or not protected by copyright in these decisions) and *expressive assets* — icon artwork, illustrations, exact visual styling, names/logos, code — plus source-identifying overall appearance, where copyright, trade dress and trademark still apply.
- Products in the wild follow that line: they copy where panels and commands sit and which keys do what, use their own artwork and branding, and describe the preset by reference ("Industry Compatible", "Tabbed", "Windows-like") or by nominative naming ("Premiere Pro" keyboard preset).
- Limits: all three are US decisions; Lotus binds only the First Circuit; Oracle is fair-use-specific. Other jurisdictions, design patents/registered designs, trademark use in preset names, and competitor EULA terms were not researched.

### Gaps
- No trade-dress *holding* on software UI arrangement was retrieved; no EU authority (e.g. SAS Institute v. World Programming, BSA v. Ministry of Culture) was searched.
- Design-patent/registered-design risk for GUI layouts (cf. Apple v. Samsung) not researched.
- Whether using a competitor's product name as a preset label ("EasyWorship layout") raises trademark issues was not researched; note that Resolve, Avid, Krita and Fusion all name competitors in preset labels (sections 1–2).

---

## 6. Switching-cost evidence and vendor claims about onboarding gains from compatibility modes

### Takeaway
No quantified, independent measurement of onboarding gains from a compatibility mode was found. Vendors assert the benefit qualitatively; the only numbers located concern the *cost* of breaking familiarity (the Office 2007 ribbon dip), and those are estimates or vendor-commissioned surveys.

### Cited Findings
- Bricsys markets migration as "made simple" and publishes annual Migration Guides plus "24 tips for moving from AutoCAD to BricsCAD"; the content is procedural (file mappings), with no measured time-to-productivity figures surfaced. — [Migration Guide 2026](https://boa.bricsys.com/static/files/Migration_Guide_2026_EN.pdf); [Bricsys blog](https://www.bricsys.com/blog/24-tips-for-moving-from-autocad-to-bricscad)
- ZWSOFT claims CUIX compatibility lets users move "without interrupting your workflow" (marketing, no data). — [ZWSOFT](https://www.zwsoft.com/news/products/zwcad-2025-enhanced-ui)
- Blender's rationale for its Industry Compatible keymap is qualitative: for users running Blender alongside other industry apps in a pipeline. — [Blender design task](https://projects.blender.org/blender/blender/issues/54963)
- LibreOffice documentation justifies Tabbed as "a familiar interface for users coming from proprietary office suites" (no data). — [Writer Guide](https://books.libreoffice.org/en/WG75/WG7521-UserInterfaceVariants.html)
- Zorin gates the macOS/Windows 11/Classic layouts behind the paid Pro edition — an indirect signal that users will pay for familiarity. — [Linux Magazine](https://www.linux-magazine.com/Online/Features/Impersonating-Other-Systems-with-the-Zorin-Appearance-Tool)
- Office 2007: Microsoft's Chris Capossela argued training fears were overblown and pointed to a web-based interactive guide where users click a Word 2003 menu item and are shown the 2007 location (a mapping aid instead of a compatibility layout). Microsoft's Larson-Green conceded an initial productivity dip; a Forrester survey for Microsoft reported 60.4% saw productivity rise and 80% said users were back to full productivity in 0–4 weeks; a pre-release Computerworld survey found most expected days-to-weeks. — [Computerworld interview](https://www.computerworld.com/article/1688068/office-2007-training-fears-are-overblown-microsoft-exec-says.html); [Redmond Magazine](https://redmondmag.com/Articles/2007/03/01/Changes-for-Better-or-Worse.aspx); [Microsoft archive blog](https://learn.microsoft.com/en-us/archive/blogs/ianpal/impact-of-new-microsoft-office-interface-circa-1990)
- Counter-signal on quality: users reported Resolve's Premiere keymap as badly inaccurate and recommended ignoring it. — [Blackmagic forum, 2019](https://forum.blackmagicdesign.com/viewtopic.php?p=510627)

### Inferences
- The business case rests on vendor conviction and revealed behaviour (nearly every challenger ships one; Avid, the incumbent, added rivals' keymaps in 2022) rather than published measurement. A team that instruments its own onboarding (time to first successful service, error counts with and without a familiar layout) would be producing evidence that does not appear to exist publicly.
- Microsoft's alternative to a compatibility layout — an old-command → new-location lookup — is a distinct, cheaper pattern worth noting alongside presets and imports.
- Accuracy matters more than existence: an imitation that is wrong in places attracts specific criticism and undermines trust in the whole preset.

### Gaps
- No academic switching-cost study specific to UI compatibility modes was found (economics literature on switching costs and lock-in was not searched in depth).
- No A/B or cohort data from any vendor on retention or activation with vs without a familiarity preset.
- No data on how many users later leave the compatibility preset for the native layout (i.e. whether presets are a bridge or a permanent home).
