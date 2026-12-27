# Trilorah website writing briefs

Use these briefs to write website copy while implementing each page. Load [product context](../../.agents/product-marketing.md) and the [voice guide](TONE.md) first. A brief supplies the page's purpose, required facts and next action; the coding agent can choose the wording and suitable existing components as the page takes shape.

Address the reader as **you** or **your team**. General pages serve people leading and running church production, including heads of department; do not assume the reader is a volunteer or new to production. Explain unfamiliarity with Trilorah separately from someone's existing experience or role. Use specific audience labels only when a page genuinely targets that role.

## A brief for each page

Keep this information beside the implementation task, or add a focused brief here when it is needed:

```text
Page and route:
Reader and situation:
Main question to answer:
Primary next action:
Required facts, conditions and evidence paths:
Sections needed to answer the question:
Useful screenshot, recording, table or example:
Open business or release decisions:
Related guide or page:
Reviewed version/date and publication state:
```

These are editorial fields, not a required public layout. Write concise final copy directly into the implementation when that is the task. Reuse existing content when it answers the same question. Keep claims and conditions together and record unsupported facts as open decisions.

## Main website pages

| Page | Reader's job | Essential content | Useful next action |
| --- | --- | --- | --- |
| Homepage | Understand the product and decide whether to explore | Clear positioning; a concrete demonstration; a few meaningful capabilities with their requirements; a brief FAQ | Watch the demonstration or download an available release |
| Product sections or pages | Understand one capability and how it helps | A real scenario; demonstrated behaviour; setup conditions; control boundaries; a link to instructions | Follow the relevant guide or see the feature demonstrated |
| Downloads | Install the right release and begin | Available installers, verified platform requirements, version, applicable cost/access terms, installation help and a first-use link | Download and complete a rehearsal |
| Community and paid services | Choose the preferred setup and understand total costs | PolyForm Perimeter 1.0.1 code rights and competition restriction; the self-managed setup; exact optional paid services, usage limits, external charges and billing rules | Download or follow the actual service/signup flow |
| About | Understand why this exists and who is building it | Founder account, present purpose, real team details and contact | Explore the product or get in touch |
| FAQ | Resolve a decision or setup uncertainty | Direct answers about requirements, imports, recognition, operator control, phone access, cost and data handling | Open the specific guide or contact support |
| Support | Get the next useful action when stuck | Help search or guide links, contact route, useful diagnostic details and realistic response expectations | Complete a check or send a support request |
| What's new | Understand an actual release | Date and version, useful additions/fixes, availability and any user action | Update or read the affected guide |
| Blog | Understand a story, feature or product decision | Selected existing drafts, actual demonstrations and current guide links | Try the relevant workflow |
| Privacy, service terms and source licence | Understand data practices, the service agreement and software rights | Verified practices; actual optional paid-service terms; the chosen source licence; see the [legal brief](LEGAL-BRIEF.md) | Find the relevant policy, licence or contact |

Product sections do not each need their own route at launch. Use a separate page when there is enough distinct information to help the reader. A footer's destination must lead to a real page or contact flow before inviting public users through it.

## Site links for editors

Use `/links` to find the page you just edited. Show its title, address, type and last edit time, with search, a type filter and a way to copy the address. Keep the newest edits first. Label drafts in development and leave them out of the production directory. Use the preview or the signed-in service list for pages that need a church or service identifier. The directory is generated from the site files in `web/src/app/links`. The old `/link` address redirects here.

## User documentation

Treat documentation as a maintained part of the product. Start with this reading path:

1. **Getting started:** install, prepare a small service, connect a display, rehearse, save. Reuse [the first-service draft](articles/02-first-service-checklist.md) after checking the current workflow.
2. **Task guides:** microphone and transcription; screens; scripture search and recognition; songs; media and slides; service planning; save/transfer; phone pairing and controls.
3. **Troubleshooting:** no audio, audio but no transcription, no suitable scripture suggestion, display problems, connection loss and failed imports. Use observable checks and recovery actions.
4. **Reference:** verified requirements, supported file formats, translations/languages, online/offline boundaries, provider/API setup, shortcuts and the difference between preview, live, catches, voice commands and Auto advance.

Desktop translation evidence: the Bible builder downloads complete NKJV and NLT (1996) into `bible.db`. Installed copies are read locally without chapter expiry; additional YouVersion translations still use online chapter loading. Confirm the release database contains both before claiming they are included in an installer. Sources: `scripts/lib/nkjv-bible.mjs`, `scripts/lib/sabda-bible.ts`, `scripts/build-bible-db.mjs`, `shared/downloadedBibles.ts`, `electron/main.ts`.

The founder's latest instruction returns to PolyForm Perimeter 1.0.1 for current covered original Trilorah source code, replacing the intervening Apache-2.0 choice without revoking valid earlier grants. Describe the current licence as source-available. It permits church use and internal customisation, while restricting providing competing products, including free offerings. Do not promise unrestricted public competing forks. An optional Trilorah-operated paid service remains undecided. Include a community installation/configuration route, and self-hosting instructions only for services actually supported for self-management. Add contributor setup and contribution instructions when the source is ready for public participation. People installing the app should have clear help without having to become contributors.

The current website guide reads short lessons from [the product map](../product-guide/product-map.json) through [lessons.ts](../../web/src/app/guide/lessons.ts). Those lessons also serve the in-app Messenger. Keep short instructions there. Longer explanations and troubleshooting can reuse the existing [article drafts](README.md); connecting Markdown articles to public website routes is separate implementation work.

When a control, prerequisite, result or limit changes, update the affected shared lesson and long guide in the same product change. Check screenshots against the release being documented. A source index can flag changed code; it cannot decide new instructions or certify hardware behaviour.

## Work to write first

| Order | Deliverable | What can be done now | What still needs confirmation |
| --- | --- | --- | --- |
| 1 | Shared agent context and brief pattern | Product context, tone links, evidence rules and this page plan | Maintain these as the product and brand change |
| 2 | Applied source licence, legal facts record, then privacy and service terms drafts | Preserve LICENSE/NOTICE; use the supplied operator name and [legal brief](LEGAL-BRIEF.md); inspect active data flows and draft supported sections | Third-party release scope, contact activation and release practices; paid-service terms remain deferred |
| 3 | Getting started and requirements | Adapt existing guides to the current app; create one clear beginner route | Release/platform/hardware/provider checks |
| 4 | Support and data-request instructions | Write a useful contact page and reusable replies from the real request process | Active inboxes, who responds and how data requests are handled |
| 5 | Welcome and first-use messages | Guide people to installation, one rehearsal and help | Actual signup/onboarding flow and delivery setup |
| 6 | First release note and launch announcement | Use verified shipped behaviour and the founder story | Real release date, availability and demonstration |

Write homepage, feature-section and FAQ copy as those pages are implemented from the briefs above. The existing 23 article drafts already provide a substantial queue; keep reviewing and integrating those rather than commissioning another complete library now.

## A useful implementation request

“Build the mobile-control product section. Follow AGENTS.md, the product marketing context and TONE.md. Inspect current pairing and remote behaviour, explain the desktop/network requirements, write concise copy that fits the existing design, and link to the pairing guide. Keep unresolved release facts in the brief.”

This gives the coding agent enough direction to write responsibly while building. The same pattern works for a download page, settings flow, help article or onboarding email.

## Silver Remote

Show the compact desktop popup with Live alone first. Use **Listening** to show how the operator switches inputs, then **Find ref** to check a phrase the preacher just used. Show the wall staying put when the operator presses **Stage**. Show **Go live** sending the reviewed passage. The full desk still handles typed search. Confirm release availability before publishing. Keep the rehearsal, the desktop popup and the paired phone remote distinct.

## Phone microphone setup · December 13, 2026

Show **Mobile → Microphone** and **Audio → phone (over wi-fi)** over the Themes tab. Keep the close button visible while showing the pairing code. Explain how closing the window differs from canceling pairing or disconnecting the phone. The window fix targets v0.4.23. Confirm release availability and physical phone audio separately.

## Congregation and operator phone experiences · October 17, 2026

The current working tree separates /home#companion (reading and personal study) from /home#remote (paired presentation control). Do not use an operator remote screenshot as the congregation companion. The companion section uses captures from /live/preview, with sample content identified.

Supported companion copy: read along word by word; open WEB passages and chapters; keep personal notes and saved verses on the device; search and download the published transcript; revisit public services. Explain device storage beside saving claims. Do not promise account sync, a complete offline app, an audio recording, or the projector's Bible translation in the reader.

Follow along is a live reading surface: the highlight runs about five seconds behind speech so already-received words can appear ahead at lower opacity. Its controls are Hold reading, Back to live and timing adjustment. Avoid music-player controls or playback-speed copy. Ended services are reading documents. The preview now delivers sample phrases continuously and must stay labelled as a demo.

The desktop Companion and Giving fields now persist and queue relevant public changes. Confirm authenticated delivery in the release before treating a local save as proof that a phone received it. The public congregation link has no Wi-Fi-only access restriction. Pairing/approval belongs to the operator remote. These are working-tree changes, not a published release announcement.


## Scripture workspace · October 18, 2026

Audience: the operator following a live reading. Lead with keeping the current passage clear and having the next reference ready. Use the labels **find reference**, **Auto advance**, **Saved**, **clear**, and **restore**.

The current working tree replaces History with individual recent-reference tabs, × dismissal, save icons and +N overflow. Save keeps a local bookmark and queues the reference in the current service. Removing a tab does not delete its bookmark. Document .tri saving separately from local bookmarks.

New catches require an explicit send. Show Auto advance waiting through commentary after the final words of a verse, then following the next opening. Demonstrate “stay on this verse” and a repeated “next verse” that moves once. Prayer detection uses configured phrases. Do not promise perfect transcription or recognition.

Show “Lazarus, come forth” on its own, then during John 11:39–45. Keep the named range intact in the second example. Show the operator’s phrase highlight next to the ordinary audience slide, both in the chosen translation.

In the development build, rehearse an English description of a whole book, then a chapter. Show **possible book** opening a choice of chapters and **possible chapter** offering **browse verses**. Keep Preview and Live visible while browsing. Show how choosing a passage card in a desk search sends it live. Try Abraham’s tenth, then listen for details that distinguish the meeting in Genesis from the argument in Hebrews. Verify the examples in the intended release before publishing. The local description index covers 66 books. Keep that count separate from recognition accuracy. See `electron/engine/descriptionFlow.ts`, `offerScope` in `electron/main.ts` and `src/design/screens/ScriptureScope.tsx`.

In the development build, rehearse “Look at verse seven, Nahum chapter one” with online and offline speech. Then start fresh with “Nahum verse seven.” Show why the chapter matters by pausing before the quotation identifies Nahum 1:7. Try a pronunciation aside followed by the full reference. Check for a single correct suggestion. See `VerseOrder` in `electron/engine/verseOrder.ts`.

With offline Moonshine in English, show how distinctive words from the live verse can guide recognition. Demonstrate a separate transcript correction with “all things work together for good” and check that “three tins of milk” stays intact. A display correction alone must never issue a command or create a catch. Verify both examples with a microphone in the intended release before publishing. See `electron/asr/streamingLocal.ts`, `electron/asr/contextualCaption.ts` and `onHeard` in `electron/main.ts`.

Show how “to verse 26” immediately after “Ezekiel 34, verse 23” can extend a waiting suggestion. Keep the already-live verse visible in the example. Distinguish the page arrows from spoken “next verse” on a shared page. Demonstrate a revised transcript word. Use “Jesus answered and said unto him” to show why shared wording needs more speech, then continue to “except a man be born again.” Keep text replay numbers out of claims about live sermon accuracy. While scripture is live, story and meaning guesses stay out of catches. Verify these examples in the desktop release before publishing.

For a cross-translation example, choose NKJV for the screen and read a distinctive passage from NLT (1996). Show the transcript and the NKJV preview before sending it live. The working tree can check KJV, BSB, NKJV, NLT, WEB, ASV and BBE wording as available locally. One English speech model can serve all seven. Keep this separate from online chapter lookup and from searching for a paraphrase.

The v0.4.24 tag still uses KJV and BSB for English quotation matching. Before publishing [the recognition guide](articles/04-how-scripture-recognition-works.md), verify the expanded search and both example Bibles in the intended release. Check `QuoteMatcher.loadIndex` in `electron/engine/quoteMatcher.ts` and `versionForCatch` in `electron/main.ts`.

Theme exploration remains in preview until its Go live action; ordinary scripture sends retain the current live theme. Short ranges stay together, longer ranges page through whole verses. Clear and Restore retain the current page. Focus and Settle are the exposed text transitions. Surrounding panel gradients sample image colors and drift with CSS; do not claim measured low-power performance until tested on release hardware.

Evidence: local desktop checks for ranges, page controls, clear/restore and theme isolation; resolver, navigation, loading and duplicate-suppression tests. Microphone-to-projector rehearsal and release availability remain unverified. These are working-tree updates, not a release announcement.

## Projection fonts · December 12, 2026

For the volunteer checking a long verse or chorus, show **Themes → Bold for projection**. Lexend and Bitter start at 800. Archivo, League Spartan, Nunito and Roboto Condensed start at 900. The six bundled fonts work offline. The Boldness slider adjusts scripture weight, and lyrics use at least 700. Compare the same line in two fonts and check from the back row.

Keep the two routes clear. Themes stages the choice until **Go live** beneath Preview. Settings → Appearance and Projector text change the live output directly. Local browser checks covered Preview and the built projector renderer with external font requests blocked. Physical projection and release availability still need verification.

## Run and song navigation · October 25, 2026

The current working tree adds **List** / **Grid** to Run of Show and remembers the view on the computer. As of October 26, List view lets each section expand and collapse independently from its heading. Images, song sections, and presentation slides appear inline as cards, two per row. **Add items** opens the picker; **Open section** opens the larger editing view. Selection and reordering use the same service contents in either view.

An open song now keeps a searchable song column on the left. Choosing another song stages its lyrics; **Go live** remains the action that changes projected content. Finish or cancel an inline lyric edit before switching. Use the song preparation and order-of-service articles for the steps. Three original songs marked **Sample** were added to the local rehearsal library; these are demonstration content, not a promise of songs bundled with a release.

The column uses the shared surface and segmented controls. **On device** shows saved songs; **Scheduled** shows unique songs queued in the current run, in first-use order. Missing device songs remain visible with an unavailable label.

Evidence: `RunRail.tsx`, `run.css`, `drag.tsx`, `Live.tsx`, and `songs.css`; desktop navigation and sample-save checks. Release availability remains unverified.

## Importing from another app · December 13, 2026

Show the desktop app with an empty **Run of Show**. In v0.4.21 the **Import** button beside the heading leads to **From another app → Choose files**. Use an EasyWorship .ewsx example. Show the review step before **Import selected**. Songs and packaged media can come across. The operator arranges the service order. Keep the .tri instructions under **A Trilorah file**. The browser preview cannot choose local files.

For the v0.4.22 desktop guide, show the two database pairs separately. EasyWorship 2007 and 2009 use Songs.DB with Songs.MB. EasyWorship 6 and 7 use Songs.db with SongWords.db. Include the prompt for a missing Songs.MB and the song review step. SongKeys.DB alone cannot supply lyrics.

Verify the release before publishing. See Live.tsx, TriPackageActions.tsx, electron/packages/triIpc.ts and the service transfer guide.

## Media selection and Run of Show · December 12, 2026

For the operator preparing a group of announcements, show the **preview** badge on one picture while others are ticked. Clicking a thumbnail stages it. Checking cards, selecting from a gap and adding to the run leave Preview and Live alone. **Add to run** uses the first matching Image or Video section and creates one if needed. Dropping on a section targets it directly. A single card can still change the live background when dropped on Live. A group cannot.

Show **Undo** immediately after adding. It covers consecutive media additions during the session and stops after another run edit. Keep search shortcuts scoped to a visible library search field. The desktop uses Electron menus on Media cards and Run of Show. Browser examples use the in-window menu.

Evidence in the working tree includes `MediaLibraryCards.tsx`, `useCollectionSelection.ts`, `runAdditions.ts`, `drag.tsx`, `electron/collectionMenu.ts` and `artifacts/slides-media-review`. Browser checks use sample media. The Electron check exercised menu commands in isolation. Release availability, video decoding and physical output remain separate checks.

## Slides preview and Media cards · October 26, 2026

Desktop implementation update · The Slides library and Run of Show picker now accept PPTX, PPT, ODP and PDF locally using the bundled renderer. Explain that each visible page becomes a still image. Recommend a PDF exported on the author’s computer for unusual fonts. The edit window previews replacement files and keeps cues by page number. Verify the packaged Windows and Mac builds before announcing availability. See the slide guide and the slides.import-deck lesson.

The current working tree adds a side **Preview** panel to Slides. Selecting a deck shows its current page; arrows and numbered buttons stage another rendered page. Search retains the inspected deck. These controls do not send it live. Existing Slides toolbar actions and search remain in place.

The local Media shelf now uses a scrolling grid of picture and video cards with visible names, type labels, preview/live states, and background/remove actions below each image. Thumbnails preserve the source aspect ratio; a missing video poster has an explicit fallback. Songs and theme cards retain their existing designs.

Evidence: `presentations.tsx`, `SlidesPreview.tsx`, `MediaLibraryCards.tsx`, and `Live.tsx`; browser checks with sample content cover selection, page limits, search persistence, keyboard activation and compact layouts. Native file conversion, real video playback and release availability remain separate checks. See the updated media and presentation articles and product-map lessons.

## Hidden words in the operator transcript

For transcription help, explain that a grey block with a line through its centre hides a whole word flagged as profanity. Speech recognition can mishear ordinary words. The mask changes only what operators see. Avoid promising that it edits the recording, saved text or shared transcripts. The Bible text comes from the selected translation.

## Choosing speech models · December 21, 2026

Begin with a volunteer on the service computer. Show **Service language**, the default Bible and one recommendation with the reason for it. Trilorah checks available processors, memory, free disk space and runtime compatibility. A recorded speed check or a live backlog can change the advice. A working installation keeps its selection. Leave alternate models under **Advanced · Other offline models**.

Keep the free storage figure beside **Recommended for this computer** in the screenshot. It measures the drive where models are stored. RAM and processing speed are separate checks. Show the amount to free up when a model needs more room, including installation space. If the drive can’t report a figure, the operator can still try a download. Verify both states in the intended build. See `freeSpeechBytes` in `electron/asr/speechFiles.ts` and `speechSpaceWarning` in `shared/speechModels.ts`.

Show Moonshine Small for a typical supported English setup and Tiny for a constrained one. The other service languages share one multilingual Whisper Base download. Check uses an English recording. Follow it with a live microphone test in the preacher’s language, with the projector running. Keep the sermon replay figures in the evaluation report. They cover selected excerpts on one computer.

For English with Moonshine Small, demonstrate a named reference, a range and a repeated verse number after a recent reading. The offline listener covers the names of all 66 books. Keep timing claims and measured recognition rates in the replay report. The offline number check can confirm a suggestion while leaving the transcript unchanged. Show the operator checking Preview before sending the passage live. Verify that the intended desktop installer includes the number listener with no separate download or setting. See `scripts/fetch-speech-runtime.mjs`, `electron/asr/streamingLocal.ts`, `electron/asr/bookCues.ts`, `electron/asr/verseNumbers.ts`, `processBookCue` and `processNumber` in `electron/engine/referenceResolver.ts`.

Show how **Settings → Language** lets the operator check the default Bible. The service preset also sets Bible reference rules, commands and lyric matching. The menus stay in English and saved songs stay as written. Hindi has no bundled Bible. Verify every translation on the computer used for the guide.

Use the microphone and troubleshooting guides for switching models. Deepgram is optional (Nova-3 by default; the Nova-2 setup churches used before stays one click away) and sends audio and enabled preacher vocabulary off the computer. Avoid claims about perfect accuracy, guaranteed speed, free cloud usage or the privacy of unrelated account features. Verify platform availability in a published build before announcing the change.

When explaining a slowdown, distinguish a storage warning during installation from a speech worker falling behind during a service. Automatic paraphrase suggestions can pause while the worker catches up. Keep manual scripture search visible in the demonstration. Verify this behaviour in the release before publishing.

Evidence includes `SpeechModels.tsx`, `electron/asr/speechLibrary.ts`, `electron/asr/speechHints.ts`, `electron/asr/speechProcess.ts`, `suggestAllusion` in `electron/main.ts`, `scripts/speech-models-smoke.cjs`, `shared/serviceLanguage.ts`, `evals/sermon-replay/README.md` and the `speech.configure-engine` and `speech.configure-language` lessons.

## Finding files and checking storage · December 23, 2026

Show **Settings → Storage** on a service computer with a picture in two saved services. Search for its name, expand **files inside**, then choose **Show in folder**. Use sample paths. Explain that each .tri counts once and that separate local copies count too. Removing a media card keeps its file.

The desktop checks the default Services folder, the active service and up to 12 recent files, plus media, backgrounds, slides and imported copies. **Per file** starts at 10 MB and **Combined size** at 1 GB. Show the review for a large Media selection before copying. Pick **Cancel** to leave the files out.

See `FileStorage.tsx`, `electron/packages/fileStorage.ts`, `electron/media/mediaImport.ts` and the `files.storage` lesson. The local Electron check used disposable files and simulated native dialog and file manager responses. Verify both systems and the release version before replacing the lesson’s unreleased marker.
