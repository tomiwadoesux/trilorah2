# Offline reference recognition

## Final replay on the 8 GB Apple M1 Mac

The final build caught all **19 complete references** in excerpts from six Nigerian preachers. **18 arrived in under two seconds** of the last spoken number. That includes all five ranges and all four verse-only follow-ups. The final replay delivered every audio frame to the speech worker. None of the four commentary controls triggered a preview. No scripture went live.

The one flagged preview was the correct quotation of Psalm 34:1, 443 ms before the hand-labelled end of the spoken correction. The explicit correction arrived 2.632 seconds after that label. The scorer assigns the early quote to the preceding Psalm 36:1 window because it falls 93 ms outside the 350 ms allowance. This leaves **17 clean calls** under the fixed scoring rules. The repeated 1 Kings address was a requested translation change from KJV to NLT. The final run produced no unrelated destination.

The 12 complete references caught by both builds had a median delay of 977 ms before the changes and 873 ms in the final run. Eight got faster and four got slower. The new build also caught seven calls the baseline missed, changing the makeup of the overall median. The strongest improvement was reliability. In particular, Mark 5:25–34 took 1.935 seconds from “34” and 3.035 seconds from “25” in the final replay. The complete range had arrived in 1.582 seconds on the baseline.

| Result | Before | First update | Repeat check | Final |
| --- | ---: | ---: | ---: | ---: |
| Opening verse in under 2 s | 8 / 19 | 17 / 19 | 15 / 19 | 16 / 19 |
| Complete address in under 2 s | 9 / 19 | 19 / 19 | 17 / 19 | 18 / 19 |
| Complete address within 8 s | 12 / 19 | 19 / 19 | 18 / 19 | 19 / 19 |
| Clean catches in under 2 s | 8 / 19 | 18 / 19 | 16 / 19 | 17 / 19 |
| Full ranges in under 2 s | 2 / 5 | 5 / 5 | 4 / 5 | 5 / 5 |
| Verse-only follow-ups in under 2 s | 0 / 4 | 4 / 4 | 4 / 4 | 4 / 4 |
| Flagged previews | 3 | 2 | 1 | 1 |
| Repeated destinations | 1 | 2 | 1 | 1 |
| Median complete delay, hits only | 976.5 ms | 880.0 ms | 1,107.5 ms | 1,054.0 ms |
| Peak outstanding audio | 2,816 ms | 1,024 ms | 2,048 ms | 2,304 ms |
| Input timer p99 | 926 ms | 13 ms | 43 ms | 103 ms |

### Delay after the last spoken number

All times below are in seconds. A dash indicates no complete match within eight seconds. The first verse and range completion are scored independently in the [paired results](nigeria-books.json).

| Preacher | Call | Before | First update | Repeat check | Final |
| --- | --- | ---: | ---: | ---: | ---: |
| Adeboye | Psalms 30:4–5 | 4.87 | 1.77 | 1.78 | 1.58 |
| Adeboye | John 11:25 | 0.67 | 0.54 | 0.48 | 0.70 |
| Adeboye | John 11:39–45 | 1.36 | 0.42 | 0.42 | 0.52 |
| Adeboye | Mark 5:25–34 | 1.58 | 1.01 | 1.11 | 1.94 |
| Kumuyi | Isaiah 40:28 | — | 0.01 | 0.02 | 0.06 |
| Kumuyi | Isaiah 40:29 | — | 1.18 | 1.18 | 1.26 |
| Kumuyi | Isaiah 40:30 | — | 1.08 | 1.10 | 1.14 |
| Kumuyi | Isaiah 40:31 | — | 1.93 | 1.95 | 1.98 |
| Kumuyi | Jeremiah 33:3 | — | 0.88 | 1.31 | 1.41 |
| Kumuyi | Jeremiah 33:6 | — | 0.76 | 1.20 | 1.05 |
| David Oyedepo | Ecclesiastes 10:5 | 0.83 | 0.78 | 0.79 | 0.78 |
| Paul Enenche | Psalms 32:7 | 0.97 | 0.93 | 0.85 | 0.78 |
| Paul Enenche | Psalms 36:1 | 0.92 | 0.58 | 0.60 | 0.60 |
| Paul Enenche | Psalms 34:1 | 0.00 | 0.00 | 2.71 | 2.63 |
| Paul Enenche | 2 Corinthians 11:21 | 0.79 | 1.51 | 0.89 | 0.97 |
| Sam Adeyemi | 1 Kings 18:41–46 | 5.23 | 1.56 | 1.62 | 1.43 |
| Sam Adeyemi | Acts 5:42 | 0.98 | 0.72 | 0.51 | 0.57 |
| Poju Oyemade | Mark 6:31 | 2.05 | 0.78 | 1.96 | 1.52 |
| Poju Oyemade | Genesis 25:29–30 | — | 0.96 | — | 0.96 |

All four measured runs used identical audio and 256 ms frames at normal speed. The three updates are successive builds with changes described below. This is a development set. The next useful measurement is a new sermon, with long gaps, manual lookups, repeated numbers and ordinary speech near book names. Report the rate of incorrect suggestions per hour alongside timing.

## What the first comparison showed

The [first complete paired results](nigeria-books-first.json) compare a build with Moonshine Small and the existing number helper against a build with book and range recognition, chapter recovery, correction handling and translation handling. Both ran on the same 8 GB M1 Mac.

We count a **clean catch** when the complete reference appears in under two seconds and the window contains no conflicting preview. Each window runs from 350 ms before the first label to the earlier of the next call window and eight seconds after the final number. The same reference arriving again, including a translation change, counts separately as a repeat. This metric is stricter than measuring time to the first correct suggestion.

The baseline produced 8 clean catches from 19 calls. The first update produced 18. All 19 addresses appeared under two seconds in that run. The remaining problem was a changing draft around Mark 6:31. The app briefly suggested Mark 6:13 and John 1:31. A second change now holds an incomplete repeated chapter and waits for a final when an adjacent book echoes the same verse number. The two cases are covered in [the resolver tests](../../electron/engine/bookListener.test.ts).

In both runs, a matching quotation of Psalm 34:1 just preceded the labelled end of the preacher's spoken correction. The score clips that small lead to zero. It cannot establish zero speech recognition latency. The first update also produced a second event for the explicit correction and an NLT update to 1 Kings 18:41–46.

On the [next full recording](nigeria-books-repeat.json), the spurious Mark and John destinations did not appear. The scoring script still flagged one preview. Psalm 34:1 matched a quotation 372 ms before the end of the correction, 22 ms outside the tolerance. The next explicit confirmation arrived 2.71 seconds after the correction. These events make two windows fail the strict clean metric. Both were the correct scripture.

The same run caught 18 complete references, 17 under two seconds and 16 clean. Genesis 25:29 appeared without its endpoint. Moonshine produced 29–30 twice before revising the endpoint to 13. The second listener confirmed 29–30 nine milliseconds after the revision. The updated resolver now accepts a very recent earlier range only when the new endpoint descends, the sounds correspond to a teen and its matching multiple of ten, and the independent listener confirms the full earlier range. Valid corrections take priority.

### Load and repeatability

The original run had a 926 ms 99th-percentile input scheduling delay and 2,816 ms peak outstanding audio. The first update had 13 ms and 1,024 ms respectively. These include separate sources of delay. A late input timer means the app has yet to receive those samples. Outstanding audio is already in the software waiting for recognition or for acknowledgement. Differences in load preclude attributing all timing changes to the listener. The recordings were used during development and cannot estimate accuracy on unseen sermons.

An earlier baseline attempt stopped at the eight-second queue limit. An early updated attempt stalled after about 104 seconds during heavy system load and was stopped. Another trial ended at about 27 seconds. They are excluded from the paired timing statistics. In the stalled trial Mark 5:25–34 took 2.14 seconds after the final number. Pauses between numbers and audio processing delays are separate.

## What the voice assistants teach us

OpenAI describes the August 2026 GPT-Live system behind ChatGPT Voice as full duplex. It streams audio both ways. The voice model keeps listening while it speaks, and slower reasoning, tools and storage can proceed separately. OpenAI also describes keeping a provisional view of the conversation for the interface and finalizing it later. [OpenAI engineering report](https://openai.com/index/continuous-voice-interaction-with-gpt-live/)

Some other systems make an explicit decision about the end of a turn. For example, OpenAI's Realtime API supports both silence detection and a classifier that can wait longer if the speaker sounds unfinished. [Realtime turn detection](https://developers.openai.com/api/docs/guides/realtime-vad/)

Anthropic describes Claude listening continuously in hands-free mode, responding at natural pauses, and stopping when the user starts talking again. Its Trust Center lists ElevenLabs for text-to-speech in Claude for Work. These sources leave the speech recognition model, internal scheduling and response latency unspecified. [Claude voice guide](https://support.claude.com/en/articles/11101966-use-voice-mode) · [Anthropic Trust Center](https://trust.anthropic.com/subprocessors)

## How that applies in Trilorah

A preacher can speak for several minutes without yielding a turn. The end of a reference may come halfway through a sentence. Trilorah can begin preparing a suggestion as the address becomes clear. “Twenty” may still become “twenty-nine.” A later “to verse 26” can extend a completed verse 23. The operator needs a reliable address, and the transcript should remain free to change.

* The English Moonshine Small provider copies each audio frame to the optional offline helper after dispatching it to Moonshine. Both recognizers stay loaded. The helper uses two Vosk grammars and one existing acoustic model. One grammar listens for verse numbers and the other covers the 66 book names, numbered books, chapters, verses and ranges.
* A grammar forces noisy sounds toward its vocabulary. The helper's candidate can be wrong even with good number recognition. During the Mark example it initially supplied Amos with the right numbers. A candidate by itself ordinarily stays internal. The resolver checks the book, chapter, verse and range against the draft and validates the address. The wordings of quotations still go through the existing Bible text matchers.
* Under backlog, the resolver can act on two spoken repetitions of the same full address when there is no active conflicting draft. Two revisions of one audio segment do not count. A phonetic spelling or a single high decoder score cannot use this path.
* The helper also supports a missing introduction when both streams give the same explicitly marked chapter and verse, or a matching introduction and chapter. The operator should still verify the book. A recognized passage goes to Preview. The helper never issues a command to send it live.
* The two audio paths share a computer. A stalled application, overloaded CPU, memory pressure or a late input frame can affect both. The helper discards results more than one second behind its own audio feed and stops if its queue exceeds five seconds. Moonshine has its own eight-second guard.

## Coverage from Genesis through Revelation

The [full synthetic replay](synthetic-books-first.json) read one KJV-verified address in each book plus eight sentences that were not requests. The Samantha voice ran at 185 words per minute. This is a vocabulary and integration check. One synthesized voice says little about accent coverage.

* The desktop caught 65/66 addresses in under two seconds, with a median of 601 ms among matches. There were 64 clean calls. An announcement about giving James two copies started a chapter timer. It expired during the next clip, showing James 2:1 before Matthew 5:44. The scorer records the erroneous event during Matthew.
* Internally the small listener produced the right full address in 65 windows. It missed Malachi 3:10, which Moonshine still recovered. Moonshine had recognized Nehemiah in an early draft but revised the spelling, so the desktop missed Nehemiah 8:10 despite the correct helper result.
* The resolver now checks ordinary counted objects before starting a chapter timer. It also checks the earlier spelling against the other listener when the final spelling changes vowels. The [repeat of the affected 74.31-second section](synthetic-books-retest.json) caught 15/15 under two seconds, with no other previews. The recognizer itself produced a better spelling of Nehemiah in this shorter replay.
* A [separate resolver-only check](synthetic-books-resolver.json) used the saved drafts and cues from the original 323.67-second recording, including the misspelling. The updated resolver returned the expected references for all 66 windows without an unexpected destination or standalone chapter. This keeps the original audio hypotheses fixed. It is a functional regression test, separate from elapsed audio-to-preview timing.

## When the operator actually sees the result

A separate replay ran the same Adeboye excerpt through the desktop microphone processing graph. A muted MediaStream supplied the recording in a hidden window. The observation code checked the transcript and card on animation frames. Times are relative to the estimated end of “34.” The clip starts at 232.448 seconds in `continuous.wav`. The label is 242.8 seconds, or 10.352 seconds into this cut.

| Observation | Before | With book listener and repeated-book check |
| --- | ---: | ---: |
| First correct full draft | 682 ms | 616 ms |
| Preview event | 689 ms | 620 ms |
| Correct transcript in the viewport | 694 ms | 658 ms |
| Correct card in the viewport | Unmeasured | 688 ms |

The earlier run measured only transcript frames. The adapter used 4,096 samples per frame in both runs. These are short, separate runs with different surrounding context from the six-preacher comparison. They illustrate how to locate delay inside Trilorah. They do not measure a physical mic, sound desk, monitor refresh or the congregation's screen.

To make the 20.552-second clip, read 328,832 mono samples starting at sample 3,719,168 in `continuous.wav` and save them in a 16 kHz, 16-bit mono PCM WAV. Run the desktop replay command below with that file and append `--capture`. Keep the transcript log private.

## How to reproduce the comparison

Use the original prepared files from the [Nigerian sermon tests](README.md) in a private working directory. The input names are `continuous.wav`, `new-a.wav` and `heldout.wav`. Run each desktop build separately on the same computer and recording. Use the same installed Moonshine Small weights and Vosk runtime. Keep the raw logs local because they contain transcripts.

```sh
python3 evals/sermon-replay/prepare.py "$WORK" "$WORK/paired.wav" --paired
# For each build, set LABEL to before or after and run from that build's root.
node_modules/.bin/electron evals/sermon-replay.cjs moonshine-small "$MODELS" "$WORK/paired.wav" "$WORK/$LABEL.jsonl"
# After both runs, use the updated scorer.
node evals/sermon-replay/nigeria-paired.cjs "$WORK/before.jsonl" "$WORK/after.jsonl"
```

The [cut list](nigeria-paired.json) keeps 195.85 seconds of actual preaching from E. A. Adeboye, W. F. Kumuyi, David Oyedepo, Paul Enenche, Sam Adeyemi and Poju Oyemade. There are 20 cuts with 1.1 seconds of silence after each, giving a 217.85-second file. The cut preceding Isaiah clips about a tenth of a second from the introductory “we're.” The reference itself is audible. The shorter gaps make this an easier test of context retention than a complete sermon.

The harness feeds 4,096-sample frames of 16 kHz mono audio at normal speed to the desktop audio input, with cloud access blocked, a disposable profile, muted output and no physical microphone. It checks for unexpected live display events. Timings end at the preview event. Speaker-to-microphone acoustics, physical display latency, operator response time and projection are outside that measurement. The separate [synthetic fixture](SYNTHETIC-BOOKS.md) checks a call in every book using one computer-generated voice.

The scorer accepts a matching preview up to 350 ms ahead of the hand-estimated number ending, clips those small negative delays to zero and records the original event time. The first verse clock starts at the first number's end. The complete range clock starts at the last number's end. A miss after eight seconds stays a miss. The two-second cutoff is strict. An extra preview can be a plausible quotation, a repeated suggestion, a translation update or a genuinely wrong address. Inspect the event list alongside the totals. Internal grammar hints never earn credit.
