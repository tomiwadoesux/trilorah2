# Why a long service felt slow, and what changed (2026-12-04)

The owner's report: after Trilorah has run a while it starts hanging, other apps on the PC lag,
and the audio "becomes slower". This is what the code said, what a running app showed, what
changed, and how to measure it next time without guessing.

## What the code said

- **Listening to "device audio" captured the whole screen all service long.** Chromium hands
  over device (loopback) audio only beside a screen capture (`getDisplayMedia({ video: true,
  audio: true })`). The picture was never used, but the track stayed alive, so the PC encoded
  its own screen continuously: a steady GPU and CPU cost that every other app felt.
- **The microphone's samples were packed on the page's thread.** A `ScriptProcessorNode`
  (deprecated for exactly this) ran in the main window's renderer, so every 4096-sample chunk
  waited behind whatever the window was drawing before it could be sent on. Late chunks are
  what "the audio got slower" feels like.
- **The allusion models ran on the main process's thread.** Two ONNX models (`SemanticMatcher`)
  were loaded and run in `electron/main.ts`, the one thread every audio chunk crosses on its way
  from the window to the speech engine. While a sentence became a vector, the chunks queued.
- Three windows are created with `backgroundThrottling: false` and play video backgrounds; the
  reasons are written beside each (clocks, the phone remote, sound behind vMix). Left as they
  are, measured, not changed blind.

## What changed

| Change | Where |
| --- | --- |
| The screen-capture video track is stopped the moment the device audio arrives. | `src/lib/micCapture.ts` |
| Samples are packed on the audio thread by an `AudioWorklet`; the page-thread processor stays as the fallback, and the main log says which is in use (`🎙️ Audio capture: …`). | `public/audio/pcm-worklet.js`, `src/lib/micCapture.ts` |
| The allusion models run in their own Electron utility process; the main process only awaits. If that process dies, allusion matching switches off with a line in the log. | `electron/engine/semanticHost.ts`, `semanticRemote.ts`, `semanticModels.ts` |
| Once a minute the app writes how long its main loop was blocked (p50/p99/max), each process's CPU and memory, and what it was doing. | `electron/diagnostics/health.ts` → `userData/health/health-<day>.jsonl`; read with `node scripts/health-report.mjs` |
| Everything the main process says is kept in `userData/logs/trilorah-<day>.log`, two weeks. | `electron/diagnostics/logFile.ts` |
| The Windows inspector server is killed with its whole tree when stopped. | `controller/recipes/inspect.ts` |

## How it was measured

On the owner's PC, the development app, a practice sermon spoken by Windows TTS played on a
loop through the speakers, the default microphone listening (whisper-local, base model), and a
sentence fed through the speech path every 15 s (`trilorah hear …`) so the matchers ran. An
external sampler (`Get-Process` once a minute) recorded every Electron process's CPU seconds and
memory; from the fix onward the app's own health log recorded the main loop's blocked time.

**Before the fix** the baseline told less than hoped: `listen start` from the CLI opens the
*default microphone*, not device audio, and in that run no audio reached the speech engine at
all, so the app sat idle (every process under 2% of a core, memory flat over 15 minutes). The
renderer had, however, burned 684 CPU-seconds in the 28 minutes before the run while the owner
used the app — about 40% of a core, the hot state the report describes. A proper before-number
for the main loop does not exist, because the loop was not instrumented before this change.

**After the fix** — the numbers below are from the health log and the sampler over the hour
after 11:16.

From the app's health log (91 minutes across three starts) and the external sampler:

- **The main process is no longer in the way.** Event-loop blocked time: p99 median 39 ms, no
  minute over 250 ms; the worst single stall (about 2 s) was at start-up while the Bible and
  the models loaded. Main-process memory flat (184 → 172 MB). The allusion models answered from
  their own process ("Allusion matching ready in its own process") and the microphone was
  packed on the audio thread ("Audio capture: worklet (audio thread)"); whisper transcribed the
  sermon through that path.
- **But the window was the real cost, and it had nothing to do with listening.** With the app
  idle and its window in the background, the main window's renderer used ~73% of a core and the
  GPU process ~97%; stopping listening changed neither. Hot-reload experiments:

  | Change (window in the background) | Renderer | GPU |
  | --- | --- | --- |
  | as shipped | 73% | 97% |
  | status orb at 1 frame/s instead of 30 | 35% | 51% |
  | every CSS animation off | 22% | 37% |
  | every CSS transition off (animations on) | 35% | 60% |
  | **shipped fix: away state** (orb 2 frames/s, CSS animations paused after 5 s without focus) | **24%** | **42%** |

  So the orb and the page's decorative animations (empty-state art, pulses, the caret blink)
  were the lag other apps felt. The remaining quarter of a core is still unexplained: the
  one-second clocks, the orb's two frames and whatever Chromium repaints under them are the
  next suspects, best found with a Chromium performance trace rather than more guessing.
- **Memory climbs in the window.** The main window's renderer grew from about 245 MB to about
  550 MB over an hour of listening (≈ 300 MB per hour) in two separate runs. That is the slow
  climb the report describes and it is not fixed; the health log will show it on any PC now.
  Prime suspects: the transcript roll and catches lists kept without a cap, and detached DOM
  from the catch cards' enter/leave animations. Next step is a heap snapshot an hour in.
- **Whisper itself is heavy.** With whisper-local (base) transcribing, machine CPU sat at
  78–93%; it fell to the low thirties when listening stopped. That is the price of free
  offline speech on an ordinary PC and is not a bug; Deepgram moves it off the machine.

**What was not proven:** a clean before-number for the main loop (never instrumented before),
and the fixes against a real Deepgram session (no key on this PC). The worklet, the models'
process and the away state were each proven on the running app as described above.

## What to do the next time a service feels slow

1. `node scripts/health-report.mjs` — the blocked-loop figures and memory slopes for the day.
2. `userData/logs/trilorah-<day>.log` — the `🐢` lines say which minute was blocked and which
   process was busiest; `🎙️ Audio capture:` says whether the audio thread was in use.
3. Only then change something.
