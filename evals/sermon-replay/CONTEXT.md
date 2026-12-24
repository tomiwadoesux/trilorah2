# Speech context checks

Run these on the development build. Keep the recording, models and transcript logs in a private local directory. The two desktop harnesses use disposable profiles. They leave the microphone and the congregation's screen alone.

## What to check

- “Look at verse seven, Nahum chapter one” should offer Nahum 1:7, even when the previous reading was John 3:16. “Verse twenty-eight of Romans chapter eight” should offer Romans 8:28.
- “Nahum verse seven” is incomplete. Every chapter has a verse seven. The chapter can come from a distinctive passage in the reading or from the preacher naming it. A shared phrase or a pronunciation aside should leave the operator alone.
- A repeat can bring an existing tab back to the front. An already selected tab keeps its evidence. A verse on the congregation's screen should stay where the operator put it.
- In English, check what the operator actually reads. For example, “three tins of milk” stays literal and “all these tins shall be added” can display as “all these things shall be added.” The voice command, song and reference matchers keep their original inputs.

## Run on a Mac

Set `MODELS` to the directory containing the installed Moonshine Small pack. Set `WORK` to a fresh local folder. Use the [paired replay instructions](OFFLINE-BOOKS.md#how-to-reproduce-the-comparison) for the recordings of Nigerian preachers.

```sh
npm run build
node_modules/.bin/electron scripts/sermon-commands-smoke.cjs
say -v Samantha -r 168 -o "$WORK/nahum.wav" --file-format WAVE --data-format LEI16@16000 -f evals/sermon-replay/verse-order.txt
node_modules/.bin/electron evals/sermon-replay.cjs moonshine-small "$MODELS" "$WORK/nahum.wav" "$WORK/nahum.jsonl" --capture
```

The first test drives the running app with transcript events. It checks slide commands, late ranges, the active catch, the readable caption and the unchanged words underneath. The second plays a [synthetic example](verse-order.txt) through a silent audio stream at normal speed. It includes capture processing, the offline speech workers and the operator window. The original Nahum recording was unavailable.

Check both `on-verse-preview` and `card-frame`. In the cross-book sequence, the visible heading should go from Nahum 1:7 to John 3:16 and back to Nahum 1:7, then to Romans 8:28. A repeat of a heading already on screen needs no new frame. Check the preview log for the explicit call after the pronunciation aside. The capture probe records heading changes, so another preview event alone cannot establish what the operator saw.

## Development replay on the 8 GB M1 Mac

The previous build offered Nahum 1:11 and Romans 8:1 on the synthetic recording. A first fix corrected both preview events but left John selected when Nahum returned. The final capture showed Nahum 1:7, John 3:16, Nahum 1:7 again and Romans 8:28 in order. The first Nahum card appeared about 0.84 s after “one.” The Romans card appeared about 0.74 s after “eight.” The pronunciation aside produced no preview and the explicit repeat refreshed the same destination.

The [paired recordings](nigeria-paired.json) cover six Nigerian preachers. The same Moonshine Small pack, 256 ms audio frames and [scoring rules](nigeria-paired.cjs) were used in each run. Delay starts at the labelled end of the last spoken number and ends at the preview event. A clean catch also requires no competing address in the scoring window.

| Measure | Previous build | First context run | Repeat during development | After the repeated-book fix |
| --- | ---: | ---: | ---: | ---: |
| Complete reference under 2 s | 18/19 | 19/19 | 19/19 | 19/19 |
| Clean catch under 2 s | 17/19 | 19/19 | 18/19 | 19/19 |
| Median delay | 1,054 ms | 843 ms | 867 ms | 816 ms |
| Peak audio outstanding | 2,304 ms | 1,280 ms | 768 ms | 512 ms |

During development a draft briefly offered Mark 6:13. On the last replay the recognizer still produced that draft, but the only preview was Mark 6:31, 662 ms after the spoken number. All four commentary controls stayed quiet. Two destinations recurred. Psalm 34:1 appeared as a quotation and then as an explicit reference. The speaker requested a different translation of 1 Kings 18:41–46.

Measured from the first verse number, 18/19 came in under two seconds. The exception was 1 Kings 18:41–46 at 2.262 s from “41” and 1.512 s from “46.” The scorer allows up to 350 ms of label uncertainty and rounds accepted early matches up to zero. Run-to-run changes in queueing and frame timing affect these measurements.

In the separate muted capture check, the complete Mark 5:25–34 card appeared 1.213 s after “34” in the short Adeboye clip described in [the capture instructions](OFFLINE-BOOKS.md#when-the-operator-actually-sees-the-result). This time includes rendering. The paired test uses the preview event with a different cut of the same sermon.

## Limitations

The [resolver cases](../../electron/engine/verseOrder.test.ts) exercise all 66 titles as text and check each chapter of Nahum using installed wording. They do not establish acoustic accuracy for all the names. The paired recordings exercise the reference path. They never put a verse live, so they cannot measure the accuracy benefit of live vocabulary hints. A bad final transcript can still disagree with a correct reference suggestion, particularly on book names and numbers.
