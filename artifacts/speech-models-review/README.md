## UI Checklist Review

Trilorah desktop 0.4.18 working tree · December 21, 2026 · Apple M1 with 8 GB memory

Reviewed the built Electron app with a new profile and an [upgrade profile](upgrade.png). See [first use](first-run.png), [download progress](downloading.png), [checked](checked.png), [compact window](compact.png), [Spanish setup](spanish.png) and [Language settings](language.png).

### Top 3 Priorities

1. **Give the operator one clear download.** Addressed. The first screen on this Mac names Moonshine Small, gives the memory and processor count behind the recommendation, and shows a single 142 MB download. Advanced and cloud choices start closed.
2. **Keep a working church setup intact.** Addressed. The selected model can differ from the recommendation. The operator chooses when to switch. Selecting a service language updates the default Bible without displacing a Bible the operator has already chosen on Live.
3. **Keep the top toolbar readable at 1024 pixels.** Open. The existing Settings label is clipped and the guide hint ends early. Collapse the active view label to its icon sooner or reserve enough space for the complete word. The speech controls fit at this size.

### Findings by Category

**Getting Started — Pass**

The English setup gives the reason for the download before it starts. First listen uses that model. Progress and Cancel appear in Settings. Spanish points to one multilingual download and identifies the RVR Bible. The Hindi setting warns that this build has no local Hindi Bible.

**Typography — Pass**

The recommendation, model name and size are legible at the tested sizes. The checked state reports the words heard and the speed, then directs the operator to test a verse on Live.

**Layout — 1 issue**

The compact capture shows the existing toolbar clipping. The model rows passed the horizontal overflow check at 1024 × 720. The main captures use a 1360 × 900 window. The extra models use a disclosure in the page, so a volunteer can reach the primary action without scrolling past a list.

**Color — Pass**

The primary action has the strongest contrast. Words identify the selected model, progress, readiness and warnings, including the Hindi Bible limitation.

**Style — Pass**

The recommendation uses the app’s existing spacing and accent color. Speed checks leave other models collapsed. Model changes and removal remain explicit actions.

**Imagery — N/A**

The model size, computer specifications and sample result supply the evidence the operator needs.

**Elements — Pass**

The six language options use a labelled select. The test switched languages, verified the Bible choices, kept a temporary override and restored the English selection. Listening blocked language and model changes. A synthetic microphone and voice training exercised the offline recognizer. The optional cloud key stayed private when read back through the settings APIs. Cloud switching used a dummy key and made no paid transcription call.

**Tactics — 1 field check**

The hardware thresholds are estimates. Test a church Windows computer with the projector and soundboard running. A recording check cannot measure room acoustics, microphone routing or a preacher’s accent.

### Summary

The service computer gives one recommendation with a reason and a way to check it. Existing users can keep their setup. The compact toolbar and physical service conditions remain the two areas to check before release. See the [sermon replay report](../../evals/sermon-replay/README.md) for verse accuracy and timing.

### Reproduce

Build with `npm run build`. Run `node_modules/.bin/electron scripts/speech-models-smoke.cjs` on a supported computer with the local Bibles. The default run downloads Small and Tiny in a temporary profile. Set `TRILORAH_SPEECH_REVIEW` to an existing output directory to save captures.

For this review, `TRILORAH_TEST_MODELS` pointed at the verified packs used in the replays. With `TRILORAH_TEST_FIRST_USE=1`, the test streams those files through the installer and its integrity checks to simulate a fresh download. With `TRILORAH_TEST_LEGACY=1` instead, it starts with a saved Whisper Base English selection and installed models. The smoke test expects the review machine to qualify for Moonshine Small. Unit tests cover limited memory, limited processors, storage pressure, speed and a live backlog.
