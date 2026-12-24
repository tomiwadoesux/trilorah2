# Synthetic speech check for all 66 books

Use this controlled test to spot book-name or number regressions. A local macOS voice reads one explicit chapter and verse per book, including the ordinal in names such as First John. The script checks the targets against the local KJV and interleaves eight ordinary remarks containing names or numbers. Results describe these 74 utterances in one synthetic voice. Use the [sermon replays](README.md) separately for natural pronunciation, room noise, speech rate and accent.

Generate private fixtures on macOS with Python 3.9 or newer. The default is the installed Samantha voice at 185 words per minute. The generator always directs `say` to a file. No microphone, playback or remote service is involved.

```sh
WORK=$(mktemp -d /tmp/trilorah-books.XXXXXXXX)
python3 evals/sermon-replay/synthetic-books.py "$WORK"
```

After building the app, set `MODELS` to the local speech model directory described in the [replay instructions](README.md). Keep the WAV, labels and raw replay logs outside the repository. Reuse the same WAV when comparing two builds. Different macOS voice revisions can produce different audio.

```sh
node_modules/.bin/electron evals/sermon-replay.cjs moonshine-small "$MODELS" "$WORK/books.wav" "$WORK/run.jsonl"
python3 evals/sermon-replay/synthetic-books.py "$WORK" --score "$WORK/run.jsonl"
```

For the separate capture test, use the four shorter files made from the same utterances. Each run starts with a fresh app profile. Custom voices, rates or gaps can exceed the capture test’s 90-second limit per file.

```sh
for n in 1 2 3 4; do
  node_modules/.bin/electron evals/sermon-replay.cjs moonshine-small "$MODELS" "$WORK/part-$n/books.wav" "$WORK/run-$n.jsonl" --capture
done
python3 evals/sermon-replay/synthetic-books.py "$WORK" --score "$WORK"/run-[1-4].jsonl
```

## Reading the results

- The generator splits the synthesized audio at pauses of at least one second, trims quiet edges and inserts 2.25 seconds of silence between calls. Labels use the end of the last active 10 ms interval at an RMS threshold of approximately −60 dBFS. This estimates the end of the spoken verse number.
- The scorer checks the WAV hash and completion event. It scores the first matching desktop preview with the exact book, chapter and single verse from 150 ms before that endpoint through eight seconds after it. A slightly early match counts as zero delay. `under2s` requires less than two seconds. Median delay covers matched calls only.
- An exact late match stays with its original call. Other previews are listed under `unmatched` against the most recent utterance onset. They include wrong destinations, extra ranges and early guesses. `cleanUnder2s` excludes calls with any such extra preview in their window. `controlsWithUnmatched` counts ordinary remarks with one or more unmatched suggestions. `repeated` lists duplicate correct suggestions.
- With `--capture`, `visibleCards` scores the in-viewport card heading separately from the preview event. A hidden replay cannot measure physical screen refresh or microphone hardware latency.

The `internalOnly` section counts provisional full addresses from the small offline listener between consecutive speech onsets. A name can be correct on one draft and wrong on another. The operator sees only previews that pass the resolver. The scorer verifies the recording hash and checks that the speech worker consumed all the audio.

## Rechecking a saved decode

Use the full synthetic input and its original desktop log to replay exactly the same recognizer hypotheses without rerunning speech recognition. The script reads from the local Bible and reports only the matched count, unexpected addresses, unresolved chapter events and the input hash.

```sh
node --import tsx evals/sermon-replay/recheck-books.ts "$WORK/books.json" "$WORK/run.jsonl"
```

This isolates the reference resolver. The clock follows recorded events, so this check cannot measure latency or prove what the desktop displayed. The app's timer for a standalone chapter is outside the resolver. Any such chapter is listed separately.
