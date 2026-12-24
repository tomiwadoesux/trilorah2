# Offline sermon replay

The live checks measure elapsed time to a desktop preview. The separate transcript check measures how much recorded speech the reference resolver and quotation matcher need. The saved scores need no audio or model downloads.

For verse-first calls, the missing chapter in “Nahum verse seven” and an operator returning to a previously caught verse, see [the context checks](CONTEXT.md).

## Offline book listener · December 23, 2026

See the [66-book check and paired Nigerian sermon replay](OFFLINE-BOOKS.md) for the current listener, timings from each end of a range and known errors. The earlier tests below used longer cuts and different starting points.

## Parallel offline number check · December 22, 2026

Moonshine Small still writes the English transcript. A separate process receives a copy of the same microphone frames and runs [Vosk small English 0.15](https://alphacephei.com/vosk/models) with a [restricted vocabulary](https://github.com/alphacep/vosk-api/blob/master/src/vosk_api.h). The grammar includes “verse” and “in verse” with spoken numbers 1–99 and a path for other speech. The build includes the native library and model, about 80 MiB installed on Apple Silicon. No Nigerian training audio or speaker names are encoded in the model. The helper cannot name a book, change the transcript, send a navigation command or operate the projector.

A stable single number can confirm an open number in a compatible Moonshine reference. A repeated cue can continue a recent single verse only when the session and resolver agree, and the address exists. Skipping ahead requires two matching numbers or corroboration from the main transcript. A different named chapter, a range or stale context blocks independent continuation. Slow or missing helper results leave the main recognizer running. The raw cues in the reports include rejected numbers.

### How to read the scores

The goal is a correct first verse in **less than 2,000 ms** from the end of its spoken number. We timed the event sent to the desktop preview, with a 350 ms allowance for manual labels. The app ran offline in a fresh profile for each file. Recorded audio arrived at 1× speed through the desktop input, with real microphone input intercepted. This does not measure sound travelling across a church, a physical microphone, rendering or projection. The computer remained in normal use. The independent number helper and Moonshine saw audio only. All labels stayed outside the application.

We retain all previews, including duplicates and competing story or quotation suggestions. A wrong range endpoint cannot earn a fast hit. A correct first verse can earn one while a range is still being spoken. A later correct answer does not erase a wrong suggestion. The eight-second window tracks slower catches. Median delays exclude misses.

### Final desktop replay on the 8 GB Apple M1 Mac

The [full run with the number listener](nigeria-numbers.json) processed **21,184,512 of 21,184,512 bytes**. Peak outstanding audio was 6.144 seconds. The recorder sent frames 362 ms late at the 99th percentile and 1.845 s late at worst. The run includes these delays. Six of ten calls arrived under two seconds. The median was 1.26 seconds. All ten arrived within eight seconds, including all three ranges.

| Pastor | Call | Previous full run | With number listener | Correct range after first number |
| --- | --- | ---: | ---: | ---: |
| Adeboye | Psalm 30:4–5 | 4.32 s | 2.92 s | 3.31 s |
| Adeboye | John 11:25 | 1.15 s | 1.26 s | |
| Adeboye | John 11:39–45 | 3.88 s | 3.99 s | 3.99 s |
| Adeboye | Mark 5:25–34 | 2.21 s* | 5.26 s | 5.26 s |
| Kumuyi | Isaiah 40:28 | 0.92 s | 1.27 s | |
| Kumuyi | Isaiah 40:29 | Miss | 1.14 s | |
| Kumuyi | Isaiah 40:30 | Miss | 1.02 s | |
| Kumuyi | Isaiah 40:31 | Miss | 0.67 s | |
| Kumuyi | Jeremiah 33:3 | 4.32 s | 0.91 s | |
| Kumuyi | Jeremiah 33:6 | 2.90 s | 2.48 s | |

\* The [previous full run](nigeria-live.json) recorded Mark’s first start even though the preview ended at 30. The correct endpoint arrived at 4.94 s. The revised scorer excludes incorrect endpoints. “Miss” means no correct preview within eight seconds. The earlier 6.95 s for Isaiah 40:29 came from a shorter replay, not the full baseline. Timing differences reflect both recognition changes and system load.

On the final run the first audio cue for 29 came 297 ms after the label, the repeated cue at 1.08 s and the correct preview at 1.14 s. Moonshine still had 2.304 seconds of audio outstanding. No 1 John preview followed. The entire run included 24 preview events, with repeats from quotations, a return to the first verse of the Psalm range on a repeated call, and an extra named Lazarus passage at John 11:38–44. The rejected cues in the log show why individual numbers alone cannot be treated as instructions.

### Four additional speakers

The [latest two additional desktop recordings](nigeria-extra-numbers.json) covered nine calls. Six met the two-second target and all nine appeared within eight seconds. No wrong destination or range endpoint appeared in these two recordings. All three controls stayed quiet, including a mention of the year 2026. The two previews marked late were repeats of Ecclesiastes 10:5 and 1 Kings 18:41–46 after an earlier correct preview. Both files completed with every audio byte acknowledged. Peak outstanding audio was 4.096 s and 1.024 s respectively.

| Preacher | What was called | First correct preview | Full range after last number |
| --- | --- | ---: | ---: |
| [David Oyedepo](https://oyedepo.podbean.com/e/self-discipline/) | Ecclesiastes 10:5 | 1.09 s | |
| [Paul Enenche](https://podcasters.spotify.com/pod/show/dr-pastor-paul-enenche/episodes/Your-Praise-and-Your-Preservation-e3ukssk) | Psalm 32:7 | 1.38 s | |
| Paul Enenche | Psalm 36:1 | 2.94 s | |
| Paul Enenche | Correction to Psalm 34:1 | 2.22 s from the reading | |
| Paul Enenche | 2 Corinthians 11:21 | 1.33 s | |
| [Sam Adeyemi](https://daystarchristiancentre.podbean.com/e/persistent-prayer-iv-audio-pastor-sam-adeyemi-sunday-service-october-25-2026/) | 1 Kings 18:41–46 | 2.44 s | 1.69 s |
| [Sam Adeyemi](https://daystarchristiancentre.podbean.com/e/house-to-house-iv-sam-adeyemi/) | Acts 5:42 | 0.69 s | |
| [Poju Oyemade](https://www.onewaytv.com/podcast?speaker=Poju+Oyemade) | Mark 6:31 | 0.83 s | |
| Poju Oyemade | Genesis 25:29–30 | 0.52 s | 2.90 s |

The timing of the Psalm correction counts the two spoken addresses separately. For Genesis, Moonshine's descending “29 to 13” conflicted with a separate reading of 25:29–30. The resolver checks the chapter, start, possible teen/tens confusion and actual endpoint before extending the range. The whole range arrived 3.62 s after the starting verse.

Across the latest completed desktop runs for the two sets, the median was **1.27 s**. **12/19** first verses were under two seconds, **19/19** were within eight seconds and all five ranges were completed. This combines separate runs with different system load. The four additional speakers were rerun after fixes for [premature chapter defaults and chapter echoes](nigeria-extra-before-followup.json) and a later range revision. The original recordings' saved transcript and number updates were checked again with the final resolver, retaining the ten correct calls. Their desktop timings are from the earlier complete run. This small development set cannot establish a general accuracy rate for Nigerian speakers or reliability under all loads.

### Development runs

* The first short Isaiah run caught 30 in 1.09 s but briefly went backwards to 11 during 31. The helper had missed the opening audio during startup. It now buffers those frames, and a conflicting backwards number in an unfinished draft waits for confirmation.
* The first continuous run stopped with 548.35 s of input sent when the primary worker reached the eight-second guard. It had previewed Isaiah 40:28–31 individually in 1.39, 1.15, 1.12 and 0.77 s. At verse 29, 3.07 seconds of Moonshine audio were still outstanding. A separate passage suggestion of 1 Corinthians 15:12–14 during the discussion of Lazarus was unrelated. The run is incomplete and excluded from the finished-run totals.
* On the first pass through the four additional speakers, [4/9 calls were under two seconds and 7/9 arrived within eight](nigeria-extra-first.json). One of three control windows triggered a passage. Both the original sermons and these additional recordings subsequently informed changes, so further runs are development checks.

After that first pass the primary worker could drain up to four seconds already waiting in one read. It still sends idle frames immediately and stops at the same eight-second limit. A short window after a reference now protects the preview from broad stories and weak quotations in another chapter. A chapter immediately followed by an isolated “was five” can use a simultaneous “verse five” from the number listener.

The second continuous attempt stopped at 417.02 seconds of input. Isaiah 40:29 had appeared after 1.09 s, but a delayed draft briefly replaced it with 1 John 2:29. In the final build, a conflicting interim book with the same number waits for the final transcript. The regression test includes the original event order and pauses. During catch-up, Trilorah still handles explicit references and commands on drafts. It waits for finals to search quotations and gives the speech worker a short recovery period before resuming speculative searches. The eight-second audio guard remains active. A completed run does not guarantee that a busy computer can sustain a whole service.

### Repeating the additional recordings

The [additional labels](nigeria-extra.json) list each public source, audio prefix and hash, clip boundaries, control windows and target times. Use the same decoding instructions as for the original Nigerian recordings below, naming each WAV for its source key. Keep audio and all raw transcripts outside the checkout. The historical filename `heldout` identifies the second file, which was unseen on the first pass only.

```sh
python3 evals/sermon-replay/prepare.py "$WORK" "$WORK/new-a.wav" --new-a
python3 evals/sermon-replay/prepare.py "$WORK" "$WORK/heldout.wav" --heldout
for name in new-a heldout; do
  node_modules/.bin/electron evals/sermon-replay.cjs moonshine-small "$MODELS" "$WORK/$name.wav" "$WORK/$name.jsonl"
done
node evals/sermon-replay/nigeria-extra.cjs "$WORK/new-a.jsonl" "$WORK/heldout.jsonl"
```

## Live audio queue and number recognition · December 22, 2026

The desktop runs used one disposable offline profile at a time on an 8 GB Apple M1 Mac. We fed recorded 16 kHz mono PCM to the desktop microphone input in 4,096-sample frames at normal speed. The app used Moonshine Small and a KJV preview. No service notes, reference labels, physical microphone or online recognizer supplied hints. Build jobs and model comparisons finished before the live runs. Other programs on the Mac remained open.

The previous worker could queue a separate transcription request for each fragment of speech. Trilorah now combines waiting audio into batches of at most two seconds while a Moonshine read is running. Idle workers still receive the next frame immediately. The worker skips completed transcript lines, acknowledges the audio before sending the text updates and preserves the eight-second limit. The replay checks every byte against the worker's acknowledgement, including the silent tail. A complete run measures processing capacity. Recognition can still miss words.

### Full desktop replay

The recording combines 644 seconds of English preaching by [E. A. Adeboye](https://rss.com/podcasts/pastoreaadeboye/1122432/) and [W. F. Kumuyi](https://dclm.org/sermons/global-crusade-with-kumuyi/2026-christs-wonder-working-power/), 12 seconds of silence between and after clips, then a six-second tail. The first full attempt with batching hit the guard at 281.6 seconds. We then limited Moonshine Small to one inference thread on Apple Silicon Macs with at most 8 GB of memory and paused automatic semantic searches when at least a second of audio was outstanding. That build completed the full replay.

The [saved desktop results](nigeria-live.json) include all 29 previews, including repeated, incorrect and subsequently revised suggestions. The worker acknowledged **21,184,512 of 21,184,512 bytes** in 1,495 batches from 2,586 input frames. The highest outstanding audio was **6.976 seconds**. At the 99th percentile the input driver sent frames 482 ms late, with a worst delay of 1.19 s. The median delay on seven successful calls was **2.90 seconds**, including that scheduling delay. A single run on this computer cannot establish service reliability.

| Requested passage | First correct preview after the verse number | Result within eight seconds |
| --- | ---: | --- |
| Psalm 30:4–5 | 4.32 s | Full range at 5.22 s |
| John 11:25 | 1.15 s | Correct |
| John 11:39–45 | 3.88 s | Full range |
| Mark 5:25–34 | 2.21 s | Initially ended at 30, corrected at 4.94 s |
| Isaiah 40:28 | 0.92 s | Correct despite the split chapter |
| Isaiah 40:29 | Missed | The final number broke into six incorrect previews |
| Isaiah 40:30 | Missed | Initially suggested 11, recognized from the reading after 12.76 s |
| Isaiah 40:31 | Missed | Recognized from the reading after 45.44 s |
| Jeremiah 33:3 | 4.32 s | Correct |
| Jeremiah 33:6 | 2.90 s | Correct |

All six named references and three ranges arrived within eight seconds, along with one of four verse-only calls. A separate semantic suggestion of Genesis 25:19–28 during commentary was unrelated. There was also a named Lazarus passage in the John segment.

**Subsequent parser check.** We fixed the number burst after observing it. Replaying exactly the captured transcript updates through the revised resolver returned 6/6 named calls and 2/4 follow-ups. The earlier stable “in verse 29” needed the opening words of the verse as confirmation. The resolver also waited out Mark's provisional endpoint and withheld the new backwards jump to 11 after the verse cue disappeared. The separate quotation-only check on these updates found 9/11 readings. The [original live results](nigeria-live.json) retain the actual desktop misses. These clips were used during development.

### Fresh live check of Isaiah 40

We ran the same Kumuyi excerpts twice through the desktop app, starting with no passage selected. In the first run Moonshine dropped “Isaiah” from the final introduction. The second build keeps an introduced book briefly for the next explicit, valid chapter. If a repeated verse number gets a conflicting book during transcription, the resolver checks the opening words against both passages before continuing the reading.

| Call | First run | After the additional number and book checks |
| --- | --- | --- |
| Isaiah 40:28 | 18.90 s from the quotation | 1.28 s, after a chapter preview of 40:1 |
| Isaiah 40:29 | Switched to 1 John 2 | 6.95 s, confirmed by the reading |
| Isaiah 40:30 | 7.96 s from the quotation | 8.57 s from the quotation |
| Isaiah 40:31 | Showed 1 John 2:1 | No preview in this clip |
| Peak outstanding audio | 5.94 s | 4.40 s |

Both runs processed all 4,096,000 bytes. The second showed 40:1 for about 0.42 s before 40:28 and repeated 40:28 when the quotation matched. It made no jump to 1 John. Only verses 28 and 29 met the eight-second target on that run. Moonshine produced no usable spoken number for 30 or 31. The timing difference for the quotation of verse 30 is small relative to the uncertainty in the labels and variation between runs.

To repeat, join seconds 128–160, 205–229, 252–273 and 289–318 of the decoded Kumuyi recording below, with four seconds of silence after each excerpt. The resulting 122-second WAV has SHA-256 `a27046e16ee40cf3d2d576bfbd0624a09be06e2800db6ad85ee1f795e57eda7b`. Use the desktop replay command below with that file. Measure the first correct previews from 11.1, 44.5, 70.6 and 94.3 seconds respectively. The full-recording scoring command uses different timestamps.

#### Why verse 29 took nearly seven seconds

In the 6.95-second run, the first transcript update containing 29 arrived 6.006 seconds after the spoken number. The preview event followed 940 ms later. Those logs recorded peak audio backlog for the whole run. They cannot tell us the queue depth or RAM pressure at that specific instant.

The old wording check scanned the bundled Bible table twice to compare Isaiah 40:29 with 1 John 2:29. Trilorah now supplies the version codes for indexed lookups. The replay also logs `outstandingMs` at each transcript and preview event. This counts audio already sent to the speech process that it has yet to acknowledge.

We replayed the first 60 seconds of the same Isaiah file with the updated build. Isaiah 40:28 appeared after 0.84 s, followed by Isaiah 40:29 after **5.39 s**. All 2,113,536 bytes including the silent tail were acknowledged. Outstanding audio peaked at 512 ms. The timeline below starts at 44.5 seconds in the clip, when the first spoken call for verse 29 ended.

| Elapsed | Outstanding audio | Event |
| ---: | ---: | --- |
| 2.313 s | 0 ms | First 29 alongside a conflicting 1 John 2:1–9 |
| 2.885 s | 256 ms | Draft changed to 1 John 1:1–12 |
| 5.377 s | 0 ms | The repeated 29 and first three words of the reading identified Isaiah |
| 5.386 s | 0 ms | Trilorah sent the Isaiah 40:29 preview |

The 9 ms between the last two events measures the app through dispatch of the preview. The two replays received different drafts under different system loads, so the full timing difference cannot be attributed to the database change. Replaying the same saved full-sermon transcripts gave identical detection scores before and after that change.

### Short live check

The same 54-second WAV used in the two earlier short attempts contains 46 seconds of preaching and two four-second gaps. The original worker stopped at 21.25 seconds in a fresh baseline. Limiting the original process to one inference thread still hit the guard at 58.11 seconds including the tail. The two runs below used the new queue and normal thread settings. The earlier baseline also disabled graphics acceleration, so these observations cannot isolate a single performance change.

| Desktop preview or queue measure | Updated queue and speech cues | With the reading check too |
| --- | ---: | ---: |
| John 11:25 | 1.61 s | 1.74 s |
| John 11:39–45 | 2.05 s | 2.65 s |
| Jeremiah 33:3 | Missed | 6.85 s |
| Peak audio waiting or in progress | 2.82 s | 6.14 s |
| PCM bytes processed / sent | 1,925,120 / 1,925,120 | 1,925,120 / 1,925,120 |

Both runs first previewed Jeremiah 33:1 as the chapter opened. In the first, Moonshine revised “looking at” to “Luke 18” and the preview changed to Luke 18:3. In the second, the words following the disputed number matched the beginning of Jeremiah 33:3. The resolver used the recently announced chapter and preserved the spoken verse number. It leaves the transcript unchanged. Different recognition updates and system load can affect every replay.

We also compared vocabulary hints on cut-down number calls. Boosting whole lists of chapter and verse numbers introduced spurious numbers in an unclear passage. The app uses short English cues such as “in verse” and “from verse” locally. A separate repair for split tens uses a nearby explicit verse and checks the verse bounds of both chapters. It keeps the literal chapter when both addresses exist.

To repeat the full desktop check, prepare `continuous.wav` following the Nigerian recording instructions below. Run the build first and finish any other benchmarks. The first command writes a private log outside the checkout. The second emits only reference and timing data after verifying that the worker processed the full input.

```sh
node_modules/.bin/electron evals/sermon-replay.cjs moonshine-small "$MODELS" "$WORK/continuous.wav" "$WORK/live.jsonl"
node evals/sermon-replay/score.cjs --nigeria "$WORK/live.jsonl"
```

## Earlier Nigerian transcript comparison · December 22, 2026

Moonshine Small transcribed 10 minutes 44 seconds of English preaching by [E. A. Adeboye](https://rss.com/podcasts/pastoreaadeboye/1122432/) and [W. F. Kumuyi](https://dclm.org/sermons/global-crusade-with-kumuyi/2026-christs-wonder-working-power/6412-the-unshakable-assurance-of-gods-wonder-working-power/?player=audio). Both versions of Trilorah received the same 1,093 transcript updates, including 168 finals. We used these three clips to refine the rules. They give us a development check on these speakers, with no coverage of Yoruba or Nigerian Pidgin.

| Measurement | Earlier matching rules, KJV and BSB | Updated rules, seven English editions |
| --- | ---: | ---: |
| Named references within 8 seconds of audio | 5/6 | 5/6 |
| Complete ranges within those calls | 3/3 | 3/3 |
| Follow-up calls such as “verse six” | 0/4 | 2/4 |
| Readings with the correct quotation match | 10/11 | 10/11 |
| Readings that also returned another reference | 1/11 | 1/11 |
| Extra distinct valid references from the resolver | 3 | 0 |
| Median audio after the first verse number on the five named hits | 1.72 s | 1.42 s |

The [per-call scores](nigeria-scores.json) show where the difference came from.

- Adeboye's John 11:39–45 took 1.42 seconds of speech after the first verse number, down from 2.45. Mark 5:25–34 took 2.01 seconds, down from 4.06. A repeat of the Mark range had also produced Mark 10:25–34. That extra reference disappeared.
- Moonshine heard chapter four when Kumuyi called Isaiah 40:28. Isaiah 4:28 failed the database check. The wording of the reading identified 40:28 after 17.72 seconds of the reading. The final match restored the chapter in time for “verse 29” and two changing partials no longer produced 1 John 2:1–9 and 1 John 2:29. Verse 29 was the one reading missed by the quotation matcher alone.
- The calls for Isaiah 40:30 and 40:31 were still missed. The quotations identified them 9.77 and 41.34 seconds into their respective windows. Those are late catches.
- Kumuyi reread Jeremiah 33:3 over 90 seconds after naming it. Refreshing that chapter recovered his next “verse six.” Both matchers also found the end of the previous reading in the opening update of the 33:6 window.

**Before the queue change**, on a busy 8 GB Mac, transcription alone took 18 minutes 19 seconds for 11 minutes 2 seconds of input including silence, about 1.66 times the audio duration. Two desktop runs using a shorter selection from the same recordings hit the eight-second backlog guard after 12.03 and 13.57 seconds of input. The audio positions above cannot tell us when a volunteer would see a preview.

Two further desktop attempts used only Adeboye at 369–399 seconds and Kumuyi at 604–620 seconds with four seconds of silence after each. Both hit the guard during the silent tail. These are the preview events observed before the runs stopped.

| Same 54-second input | Before final repeat fix | After final repeat fix |
| --- | ---: | ---: |
| John 11:25 first preview | 1.69 s | 2.04 s |
| John 11:39–45 first full preview | 5.33 s | 3.00 s |
| Jeremiah 33:3 | Missed | Missed |
| Audio sent before guard stopped the run | 55.04 s | 57.09 s |

In the first run, a revised repeat changed John 11:39–45 to 19–45 and the last repeat cut off the range. In Kumuyi's clip, a partial changed “looking” to “Luke” and triggered Luke 18:3. After the fix, both the original captured updates replayed through the resolver and the new desktop run kept 39–45 intact and held back Luke. The desktop showed the chapter's opening verse, Jeremiah 33:1, while waiting for a verse number. It never reached 33:3 in either short run. The recognizer produced different partials in the two runs, so their timings cannot isolate the effect of the fix.

### Reproducing the Nigerian recording check

The [labels](nigeria.json) give source times, MP3 prefix sizes and SHA-256 hashes. The repository contains no sermon audio or raw transcript. Use a private working directory outside the checkout. From the linked publishers, take the first 9,000,001 bytes of the Adeboye episode as `a.mp3` and the first 14,500,001 bytes of the Kumuyi recording as `kfull.mp3`. On macOS, with `WORK` pointing to that directory and `MODELS` pointing to the installed speech packs, run from the project root with Node 22.13 or later and the local Moonshine runtime.

```sh
for name in a kfull; do
  afconvert -d LEI16@16000 -c 1 -f WAVE "$WORK/$name.mp3" "$WORK/$name.wav"
done
python3 evals/sermon-replay/prepare.py "$WORK" "$WORK/continuous.wav" --nigeria
node --import tsx evals/sermon-replay/transcribe.ts "$WORK/continuous.wav" "$MODELS" "$WORK/continuous.jsonl"
node --import tsx evals/sermon-replay/nigeria.ts "$WORK/continuous.jsonl"
```

The three excerpts run for 253, 234 and 157 seconds. Each has four seconds of silence at the end. The transcriber feeds 4,096 samples per frame with the standard English hints, no service notes and six seconds of silence to finish. The scoring script uses the current code. The stored baseline used the earlier resolver and two-edition matcher.

We marked the first verse numbers by ear before scoring, with about 0.3 seconds of uncertainty. A repeated call counts once. A hit can fall from 0.35 seconds before the label to eight seconds after it. The resolver keeps context within a clip and can use strong final quotation matches. The separate quotation check starts each window with an empty buffer and no supplied reference. It counts a correct top result on any interim or final update through 1.5 seconds beyond the marked end, and records other top results too. The 11 windows include repeated readings of Psalm 30:5 and Jeremiah 33:3. These checks exclude the desktop preview filters and do not measure transcription word error rate.

## Rerun after the parser change · December 21, 2026

Run `node evals/sermon-replay/score.cjs --after` to compare the desktop rerun with the original timings. Omit `--after` for the original results.

**1 Corinthians 12:3 reached the preview 4.1 seconds sooner with Moonshine Small.** The original and updated builds used the same recordings, timings, labels and scoring rules. The delay on this call dropped from 5.20 to 1.09 seconds. The change in Small’s overall median was 76 ms, well within the uncertainty of this test. It caught the same 15 starts before the next call and the same 16 starts within eight seconds.

| Offline model | Download | In time | In time within 2 s | By 8 s | Median on hits | Complete ranges in time |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Moonshine Small | 142 MB | 15/17 | 10/17 | 16/17 | 1.56 s | 2/4 |
| Whisper Base.en | 148 MB | 4/17 | 1/17 | 5/17 | 3.41 s | 1/4 |
| Moonshine Tiny | 45 MB | 13/17 | 10/17 | 13/17 | 1.16 s | 2/4 |
| Moonshine Medium | 269 MB | 16/17 | 12/17 | 16/17 | 1.31 s | 3/4 |

**Comparing the same verse calls** helps when one model misses more than another. Among the five starts both Small and the old Whisper Base.en setup found by eight seconds, Small was first on all five, with a median of 1.88 seconds against 3.41. Tiny was first on nine of its 12 shared hits with Small. Small was first on eight of 15 shared hits with Medium.

**Keep Small as the usual English recommendation.** Medium got one more start in time and one more complete range. It caught Galatians 1:15–16, which Small misidentified as 2 Corinthians 1:15–16, and missed Hebrews 8:1, which Small caught. Its Acts 6:3 preview came 217 ms before the estimated next number. Small’s came 701 ms after it. Both Medium and Base.en again inserted profanity that was absent from the audio at the abrupt end of clip E. Check the transcript before sharing it. A correct preview can coexist with incorrect words or suggestions.

**Performance under load.** An earlier attempt with Small stopped about 34 seconds into playback when the worker’s eight-second backlog limit was reached. The table uses the completed retry with the same limit. All four completed runs delivered 1,430 frames each. The 99th percentile delay in feeding the frames was 70 ms for Small, 12 ms for Base.en, 76 ms for Tiny and 25 ms for Medium. This measures input scheduling separately from speech processing. The largest single scheduling delay was 423 ms.

**Recommendation rules.** These are conservative defaults for setup. This one Mac cannot establish a universal hardware cutoff. English starts with Small on supported machines with at least 6 GiB of memory and four available logical processors. Tiny is the first choice on smaller systems or when Small would leave less than 64 MiB of free space. A recording check on Small takes precedence over the hardware estimate. No words or more than 70% of the recording duration spent processing suggests Tiny. A live Small backlog takes precedence until the next successful check or app restart. The app preserves installed selections, checks available space again before downloading, and leaves cloud speech opt-in.

## Original results from December 21, 2026

| Offline model | Download | In time | By 8 seconds | Median on hits | Complete ranges in time |
| --- | ---: | ---: | ---: | ---: | ---: |
| Moonshine Small | 142 MB | 15/17 | 16/17 | 1.6 s | 2/4 |
| Whisper Base.en | 148 MB | 3/17 | 5/17 | 3.5 s | 0/4 |
| Moonshine Tiny | 45 MB | 13/17 | 13/17 | 1.3 s | 2/4 |
| Moonshine Medium | 269 MB | 16/17 | 16/17 | 1.4 s | 3/4 |

In the original run, Small and Medium found the same number of starts by eight seconds. Medium caught Galatians 1:15–16 but missed Hebrews 8:1. Its one-call timing advantage depends on Acts 6:3 arriving just 64 ms before the estimated end of the next verse number. That margin is smaller than our timing uncertainty. Across their 15 common hits, Small was faster on nine.

The two preachers produced different results. Within eight seconds, both Small and Base.en found all three targets in clip B. For Antwi's 14, Small found 13 and Base.en found two. On the cut-off phrase at the end of clip E, Medium and Base.en introduced profanity absent from the recording. This was in the transcript, separate from the Bible text. Keep operator review in the loop.

## Recordings

Five excerpts contain 5 minutes 36 seconds of English preaching. These passages were picked for frequent references, including quick lists, a correction, repeats, music, room echo and a quieter reading. The sample is small and deliberately difficult. David Antwi accounts for 14 of the 17 named targets.

| Clip | Recording | Source window | Replay start |
| --- | --- | --- | --- |
| A | David Antwi, [One Body One Spirit](https://yetanothersermon.host/_/kc/sermons/70276/) | 59:08–1:00:34 | 0:00 |
| B | Pastor Kenoyer, [Saved by Grace Alone](https://yetanothersermon.host/_/mbccolumbus/sermons/92260/saved-by-grace-alone/) | 14:46–17:12 | 1:30 |
| C | David Antwi, [One Body One Spirit](https://yetanothersermon.host/_/kc/sermons/70276/) | 1:04:14–1:04:54 | 4:00 |
| D | David Antwi, [The Doctrine Of Christ](https://yetanothersermon.host/_/kc/sermons/101138/the-doctrine-of-christ/) | 17:19–17:48 | 4:44 |
| E | David Antwi, [One Body One Spirit](https://yetanothersermon.host/_/kc/sermons/70276/) | 1:08:43–1:09:18 | 5:17 |

The recording windows and expected calls were selected before inspecting the models' detections. I checked the references by ear. A separate [Wav2Vec2 model](https://huggingface.co/Xenova/wav2vec2-base-960h) helped locate the words. Timing annotations in [labels.json](labels.json) estimate the end of the first verse number, in seconds on the replay clock. Allow a few tenths of a second for annotation and input framing. Short timing differences can reverse on another run.

## Measurement

The local development build (0.4.18 on an 8 GB Apple M1 Mac) ran each model separately in a clean profile. English used the default hints, English reference rules, KJV display and the existing local quote and passage matchers. The network and cloud speech were disabled. Each model received identical 16 kHz mono PCM in 4,096-sample frames, paced at real time through the app's audio IPC. Each excerpt retains its recorded sound. Four seconds of silence follow each, then four more at the end. The six-minute file gets six seconds of silent input and three seconds to finish processing.

This measures the **whole local path to a preview event**. Moonshine streams partial results with vocabulary hints. The previous Whisper Base.en integration waits for about five seconds of audio per batch. Chunk boundaries can split a reference. The results include those differences, exclude startup, microphone and projector delays, and describe one completed run per model on each build.

- Count each distinct book, chapter and opening verse on its first fully named call. A repeat or context-only follow-up can close the previous window but adds no target. The corrected destination in clip B is 1 Thessalonians 1:4–6.
- **In time** means a correct `on-verse-preview` event within eight seconds and before the next annotated verse number finishes, including a repeat. The secondary eight-second score includes late recoveries, even if a repeat has started. A correct quote preview can qualify. Earlier matches more than 350 ms before the label are excluded.
- **Median delay** uses the first matching preview per hit in the eight-second window. Misses are excluded. A start counts even if its range is incomplete. Full ranges need the correct last verse before the deadline.
- This measures target recall. It does not measure overall transcription accuracy, every false suggestion, how long a suggestion stays visible, or the outcome of projecting a verse. Incidental quotes and allusions are outside the labelled set.

[previews.json](previews.json) and [after.json](after.json) contain only run timing metadata and preview rows in the order `[elapsed milliseconds, starting reference, final verse, source]`. Replay logs, transcripts, recordings and weights stay outside the repository.

## Where the time went in the original build

On the five targets Small and Base.en both found within eight seconds, the median delays were about 1.7 and 3.5 seconds respectively. Small was faster on four. In clip A it proposed 2 Corinthians 1:15–16 in place of Galatians 1:15–16. In clip E it caught Acts 6:3 after the preacher had already finished calling Acts 6:5. Fast first hits can also be followed by a competing preview.

The exception on speed was 1 Corinthians 12:3 in clip B. The first number ended at about 135.8 seconds. The correct partial appeared by 136.24, 136.35 and 136.46 seconds with Tiny, Small and Medium respectively. All three previews waited until about 141 seconds. Base.en sent its preview at 139.09 seconds. In an isolated [resolver](../../electron/engine/referenceResolver.ts) check, adding “and” before a continuing sentence held the verse until final transcription. The new resolver looks past the connector when the following words close the reference. It keeps open numbers and unfinished ranges pending. Repeated partial transcripts of a list no longer replay the entire list of earlier previews.

### Timing the same verse after the fix

Clip B contains 1 Corinthians 12:3. The clock starts at the estimated end of the spoken number. **First correct** means that a partial transcript contained the correct number. **Closed** means that the next words confirmed that the number was complete. The last column includes the full interval from the spoken number to the event sent to the operator.

| Model | Initial guess | First correct | Closed | Preview before | Preview after |
| --- | ---: | ---: | ---: | ---: | ---: |
| Moonshine Small | 1 | 537 ms | 1,091 ms | 5,195 ms | 1,094 ms |
| Moonshine Tiny | 15 | 441 ms | 1,034 ms | 5,080 ms | 1,038 ms |
| Moonshine Medium | 16 | 622 ms | 1,184 ms | 5,314 ms | 1,186 ms |
| Whisper Base.en | 3 | 3,005 ms | 3,005 ms | 3,293 ms | 3,009 ms |

Publishing the first partial would have offered the wrong verse on all three streaming models. The elapsed time from the transcript update that closed the number to the preview event was 2–4 ms. These event timestamps exclude drawing the preview on the screen.

## Language checks

For the separate Spanish test I used 1:00–2:50 of Pastor Arturo Muñoz's [La presentación más grande](https://iglesiacristianabautista.com/pastor-arturo-munoz/la-presentacion-mas-grande/). Each run used the same 110-second file, multilingual Whisper Base, `es-MX`, Spanish commands and reference rules, and RVR display. The same passage is spoken twice. The first Luke 2:8 call at replay time 18.9 seconds was missed on every pass. The second, at about 89.6 seconds, produced a preview matching the RVR row in the bundled Bible database each time.

| Run | Repeat preview | Delay |
| --- | ---: | ---: |
| Original | 92.958 s | 3.36 s |
| With the RVR quote index | 92.871 s | 3.27 s |
| After tightening translated quote matching | 92.844 s | 3.24 s |

In the middle run a short, approximate match suggested 2 Thessalonians 1:9 while the preacher read Luke. Translated fragments now use common words for the selected language and need at least six matched words when the wording differs. On the final full replay the three events were the named Luke 2:8, a quote of Luke 2:8 and a quote of Luke 2:9. These timing differences are within the uncertainty of the test. The English measurements above use the previous build with the same English resolver and speech workers. After those measurements, the quote rule changed only for translated entries. Setup and song-search changes do not run on the measured English path.

Run `node --import tsx evals/sermon-replay/languages.ts` with Node 22.13+ to check the post-transcription steps. The six text examples resolved to John 3:16. The database contained Spanish RVR, French APEE, Portuguese AA and Chinese CUV alongside English versions. It contained no Hindi Bible. The original lyric check passed in five languages. Unspaced Chinese failed the automatic song matcher's word count. All six lyric examples now pass. The updated check also resolved exact local John 3:16 wording in English, Spanish, French, Portuguese and Chinese and passed the CUV cross-check used before offering lyrics. The Chinese test removes spaces from the same writing system used in the local text. It does not test conversion between simplified and traditional characters. These are text checks. The Spanish clip is the only non-English audio in this test and none of the examples use recorded singing.

## Reproduce on macOS

1. Build with `npm run build` and make the offline packs available in a model directory. Use the app's model manager or `downloadPack` in [speechFiles.ts](../../electron/asr/speechFiles.ts). The previous model also needs the local whisper.cpp executable.
2. Use the publishers' MP3 downloads linked above. Name the files `oneBody.mp3`, `grace.mp3` and `doctrine.mp3` in a private working directory. Compare their SHA-256 digests with [labels.json](labels.json). Keep the recordings and all console logs private. Set `WORK` to that directory and `MODELS` to the directory containing the installed packs.
3. From the repository root, run each model once. The script requires fresh output files. The preparation step checks the exact waveform digest because different decoders can shift the audio.

```sh
for name in oneBody grace doctrine; do
  afconvert -d LEI16@16000 -c 1 -f WAVE "$WORK/$name.mp3" "$WORK/$name.wav"
done
python3 evals/sermon-replay/prepare.py "$WORK" "$WORK/replay.wav"
for model in moonshine-small whisper-base.en moonshine-tiny moonshine-medium; do
  caffeinate -i node_modules/.bin/electron evals/sermon-replay.cjs "$model" "$MODELS" \
    "$WORK/replay.wav" "$WORK/$model.jsonl" > "$WORK/$model.log" 2>&1 || break
done
node evals/sermon-replay/score.cjs "$WORK"/{moonshine-small,whisper-base.en,moonshine-tiny,moonshine-medium}.jsonl
```

Use `--extract` before the JSONL paths to print only the small preview dataset. Use `--after` before fresh log paths to compare them with the original timings. To repeat the separate Spanish check, use model ID `whisper-base` and the indicated 110-second Spanish WAV excerpt with a fresh log path. Use `node evals/sermon-replay/spanish.cjs "$WORK/whisper-base.jsonl"` for the Spanish file with Node 22.13 or later. It checks the recording hash, completion, language settings, times and RVR text. Use the regular scorer only with the six-minute English file.
