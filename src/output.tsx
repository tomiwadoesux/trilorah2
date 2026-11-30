import { BackgroundVideo } from './components/BackgroundVideo';
import { videoSpeed, videoBass } from './lib/backgroundPlayback';
import { Fragment, StrictMode, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { fetchVerseParts, formatRef, sameRef } from './lib/verse';
import { outputRestore } from './lib/outputRestore';
import { buildVerseSlides, PAGE_VERSES, PAGE_WORDS, splitVerseNumbers, type VerseSlide } from '../shared/verseDisplay';
import { useFitText } from './lib/useFitText';
import { useBackgroundCrossfade } from './lib/useBackgroundCrossfade';
import { formatTimerDisplay } from '../shared/timerDisplay';
import { extrapolateFaceMs } from '../shared/timerFace';
import { getTimerColor } from '../shared/timerColor';
import { OVERRUN_CAP_MS } from '../shared/timerBounds';
import { OVERRUN_HEADLINE, overrunSubline } from '../shared/overrunMessage';
import { isVideoUrl, cssImageUrl, fileToDisplayUrl, toDisplayUrl } from '../shared/mediaUrl';
import { mediaImageSource } from './lib/mediaImage';
import type { LiveContent } from '../shared/liveContent';
import type { MediaPlayback } from '../shared/mediaPlayback';
import { clampTransitionMs, isTextTransition, type TextTransition } from '../shared/textTransitions';
import { resolveTextAlign, resolveTextPosition, type TextAlignOption } from '../shared/textPosition';
import { clampTextWidth, textWidthFrame, TEXT_WIDTH } from '../shared/textWidth';
import { formatDisplayText, resolveTextCase, type TextCase } from '../shared/textCase';
import { LYRIC_TYPE, lyricLetterSpacing, resolveTextSpacing, TEXT_SPACING, type TextSpacing } from '../shared/textSpacing';
import './output.css';
import { LEGACY_FACES, SCRIPTURE_FACES, TEXT_OUTLINE, TEXT_SHADOW, clampTextOutline, clampTextShadow, verseTextOutline, verseTextShadow } from '../shared/displayFont';
import { watchVersionCredits } from './lib/versionCredits';

/**
 * How long a reading waits for its second translation before going up
 * without it. A Bible on this computer answers in a few milliseconds; an
 * online one whose chapter is not kept yet can take seconds, and the wall
 * should not sit on the bare reference for them — the line joins when it
 * comes.
 */
const SECONDARY_GRACE_MS = 150;

/**
 * The projector / stream / stage window: a transparent surface that fades
 * scripture in and out, applies the church's display theme (Themes tab),
 * and can show presentation slides / media images full-bleed. Multiple
 * outputs are distinguished by ?outputId=…, and each one asks main which
 * *role* it plays (BUILD-MAP 2.11):
 *
 *   projector  full-screen verse over the theme background
 *   stream     lower-third on a transparent canvas — OBS / vMix capture it
 *              with "allow transparency" and the verse rides over the camera
 *   stage      confidence monitor: verse, clock, what's coming next
 *
 * On top of that, the screen state (live / clear / black / logo) and the
 * message-alert bar apply to every role. Everything uses the same theme
 * variables, so a verse, an alert, and the logo card always look like one
 * system — EasyWorship's "one theme, every slide".
 */

const outputId = new URLSearchParams(window.location.search).get('outputId') ?? '';
document.body.dataset.outputId = outputId;

interface Shown {
  detection: VerseDetection;
  /** Slices produced by shared/verseDisplay — null while the text loads. */
  slides: VerseSlide[] | null;
  isPreview: boolean;
}

interface Theme {
  fontFamily: string;
  scale: number;
  weight: number;
  /** The dark glow behind the words, 0–100 (shared/displayFont). */
  shadow: number;
  /** The dark edge around each letter, 0–100 (shared/displayFont). */
  outline: number;
  color: string;
  backgroundUrl: string;
  backgroundBlur: number;
  videoSpeed: number;
  videoBass: number;
  videoSound: boolean;
  overlayOpacity: number;
  backgroundFit: string;
  backgroundPosition: string;
  logoUrl: string;
  churchName: string;
  streamLayout: 'lower-third' | 'full';
  stageShowClock: boolean;
  stageShowNext: boolean;
  /** How a reading is cut into slides — see shared/verseDisplay.ts. */
  breakOnVerse: boolean;
  showVerseNumbers: boolean;
  referenceMode: 'each' | 'last' | 'first' | 'none';
  showTranslation: boolean;
  maxCharsPerSlide: number;
  secondaryVersion: string;
  stageShowVerseText: boolean;
  stageShowTimer: string;
  verseLayout: string;
  safeMargin: number;
  textWidth: number;
  /** The lines within the block — 'auto' follows the position. */
  textAlign: TextAlignOption;
  textCase: TextCase;
  textSpacing: TextSpacing;
  /** The reference line's own size, independent of the verse body's. */
  refScale: number;
  /** Space between the verse and its reference, in ems of the reference. */
  refGap: number;
  /** How words arrive on the wall. See TEXT_TRANSITIONS in shared/textTransitions.ts. */
  textTransition: TextTransition;
  textTransitionMs: number;
}

/* Every face a church can pick — the curated Google faces AND the legacy
   presets older builds wrote. Settings' 'cormorant' used to miss this table
   and quietly fall back to Georgia on the wall. The faces themselves are
   loaded with their full weight ranges in output.html. */
const FONT_PRESETS: Record<string, string> = Object.fromEntries(
  [...SCRIPTURE_FACES, ...LEGACY_FACES].map((f) => [f.id, f.stack]),
);

const DEFAULT_THEME: Theme = {
  fontFamily: FONT_PRESETS['display-serif'],
  scale: 1,
  // Scripture reads at a distance, over a background: a step above regular.
  weight: 600,
  shadow: TEXT_SHADOW.default,
  outline: TEXT_OUTLINE.default,
  color: '#ffffff',
  backgroundUrl: '',
  backgroundBlur: 0,
  videoSpeed: 1,
  videoBass: 0,
  videoSound: false,
  overlayOpacity: 0.3,
  backgroundFit: 'cover',
  backgroundPosition: 'center',
  logoUrl: '',
  churchName: '',
  streamLayout: 'lower-third',
  stageShowClock: true,
  stageShowNext: true,
  breakOnVerse: false,
  showVerseNumbers: false,
  referenceMode: 'each',
  showTranslation: true,
  maxCharsPerSlide: 0,
  secondaryVersion: '',
  stageShowVerseText: true,
  stageShowTimer: '',
  verseLayout: 'center',
  safeMargin: 10,
  textWidth: TEXT_WIDTH.default,
  textAlign: 'auto',
  textCase: 'none',
  textSpacing: 'normal',
  refScale: 1,
  /* 4vh was this gap's hard-coded value before it became a control; as an
     em of the reference it lands in the same place at the default size. */
  refGap: 0.9,
  textTransition: 'fade',
  textTransitionMs: 450,
};

function themeFromSettings(s: Record<string, unknown>): Theme {
  const preset = typeof s.scriptureFontPreset === 'string' ? s.scriptureFontPreset : 'display-serif';
  return {
    fontFamily:
      FONT_PRESETS[preset] ??
      (typeof s.defaultFontFamily === 'string' && s.defaultFontFamily !== 'serif'
        ? s.defaultFontFamily
        : DEFAULT_THEME.fontFamily),
    scale: typeof s.defaultFontSize === 'number' && s.defaultFontSize > 0 ? s.defaultFontSize : 1,
    weight: typeof s.defaultFontWeight === 'number' ? s.defaultFontWeight : DEFAULT_THEME.weight,
    shadow: clampTextShadow(s.textShadow),
    outline: clampTextOutline(s.textOutline),
    color: typeof s.defaultTextColor === 'string' && s.defaultTextColor ? s.defaultTextColor : '#ffffff',
    backgroundUrl: toDisplayUrl(typeof s.defaultBackgroundUrl === 'string' ? s.defaultBackgroundUrl : ''),
    backgroundBlur: typeof s.backgroundBlur === 'number' ? Math.max(0, Math.min(40, s.backgroundBlur)) : 0,
    videoSpeed: videoSpeed(s.backgroundVideoSpeed),
    videoBass: videoBass(s.backgroundVideoBass),
    videoSound: s.backgroundVideoSound === true,
    overlayOpacity:
      typeof s.overlayOpacity === 'number' ? Math.min(1, Math.max(0, s.overlayOpacity)) : 0.3,
    backgroundFit: typeof s.backgroundFit === 'string' && s.backgroundFit ? s.backgroundFit : 'cover',
    backgroundPosition:
      typeof s.backgroundPosition === 'string' && s.backgroundPosition ? s.backgroundPosition : 'center',
    logoUrl: typeof s.churchLogoUrl === 'string' ? s.churchLogoUrl : '',
    churchName: typeof s.churchName === 'string' ? s.churchName : '',
    streamLayout: s.streamLayout === 'full' ? 'full' : 'lower-third',
    stageShowClock: s.stageShowClock !== false,
    stageShowNext: s.stageShowNext !== false,
    breakOnVerse: s.breakOnVerse === true,
    showVerseNumbers: s.showVerseNumbers === true,
    referenceMode:
      s.referenceMode === 'last' || s.referenceMode === 'first' || s.referenceMode === 'none'
        ? s.referenceMode
        : 'each',
    showTranslation: s.showTranslation !== false,
    maxCharsPerSlide: typeof s.maxCharsPerSlide === 'number' && s.maxCharsPerSlide > 0 ? s.maxCharsPerSlide : 0,
    secondaryVersion: typeof s.secondaryVersion === 'string' ? s.secondaryVersion : '',
    stageShowVerseText: s.stageShowVerseText !== false,
    stageShowTimer: typeof s.stageShowTimer === 'string' ? s.stageShowTimer : '',
    verseLayout: typeof s.verseLayout === 'string' ? (s.verseLayout as string) : 'center',
    safeMargin: typeof s.safeMargin === 'number' && s.safeMargin > 0 ? s.safeMargin : 10,
    textWidth: clampTextWidth(s.textWidth, 100 - 2 * (typeof s.safeMargin === 'number' && s.safeMargin > 0 ? s.safeMargin : 10)),
    textAlign: resolveTextAlign(s.textAlign),
    textCase: resolveTextCase(s.textCase),
    textSpacing: resolveTextSpacing(s.textSpacing),
    /* Both default when a theme saved before these existed is read back, so
       an older church file keeps the wall it already had. */
    refScale: typeof s.refScale === 'number' && s.refScale > 0 ? s.refScale : 1,
    refGap: typeof s.refGap === 'number' && s.refGap >= 0 ? s.refGap : 0.9,
    textTransition: isTextTransition(s.textTransition) ? s.textTransition : 'fade',
    textTransitionMs: clampTransitionMs(s.textTransitionMs),
  };
}

/** The church's display version, for when a detection carries none. */
function primaryVersion(settings: Record<string, unknown>): string {
  return typeof settings.displayVersion === 'string' && settings.displayVersion
    ? settings.displayVersion
    : 'KJV';
}

function useClock(enabled: boolean): string {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!enabled) return;
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, [enabled]);
  return now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/* A reading's words with its verse numbers raised, the way a printed Bible
   sets them: a space, the small number above the line, then the verse. */
function VerseWords({ text }: { text: string }) {
  return (
    <>
      {splitVerseNumbers(text).map((part, i) =>
        part.kind === 'verse'
          ? <sup key={i} className="output-verse-num">{part.verse}</sup>
          : <Fragment key={i}>{part.text}</Fragment>,
      )}
    </>
  );
}

function OutputSurface() {
  // `shown` keeps the last verse during fade-out; `visible` drives opacity.
  const [delivery, setDelivery] = useState(0);
  const [shown, setShown] = useState<Shown | null>(null);
  const [visible, setVisible] = useState(false);
  const [media, setMedia] = useState<string | null>(null); // data URL
  // A video is streamed (local-media://), never base64'd like a picture: a
  // clip is hundreds of megabytes and would not survive the trip over IPC.
  const [video, setVideo] = useState<string | null>(null);
  /* How the clip plays — repeat, trim, volume — as the row or shelf card
     said (shared/mediaPlayback). Applied to the element it mounts. */
  const [clipPlayback, setClipPlayback] = useState<MediaPlayback | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  // The operator's sound button for a clip on the wall. Kept here rather than
  // on the element, so the next clip starts with the same choice.
  const [soundOff, setSoundOff] = useState(false);
  // A song section. One of verse / media / song is up at a time: each arrival
  // takes the other two down, mirroring what main remembers as live.
  const [song, setSong] = useState<LiveContent | null>(null);
  /* The settings as read, not the theme: a song can carry a look of its own
     (shared/looks), spread over the settings only while that song is up. */
  const [settings, setSettings] = useState<Record<string, unknown> | null>(null);
  const theme = useMemo<Theme>(
    () => (settings ? themeFromSettings({ ...settings, ...(song?.look ?? {}) }) : DEFAULT_THEME),
    [settings, song],
  );
  const [role, setRole] = useState<OutputRole>('projector');
  const [screen, setScreen] = useState<ScreenState>('live');
  const [alert, setAlert] = useState<ScreenAlert | null>(null);
  // Stage only: the verse awaiting approval and the engine's queue.
  const [upNext, setUpNext] = useState<VerseDetection | null>(null);
  const [queue, setQueue] = useState<VerseQueueItem[]>([]);
  const [slideIndex, setSlideIndex] = useState(0);
  const [timers, setTimers] = useState<TimerSnapshot[]>([]);
  const takenAt = useRef(Date.now());
  const [, setTimerTick] = useState(0);

  useEffect(() => {
    const api = window.api;
    if (!api) return;

    let themeRevision = 0;
    // Image reads can finish after a newer verse or slide has arrived.
    // Only the latest content event may replace what is on the output.
    let contentRevision = 0;
    const loadTheme = () => {
      const revision = ++themeRevision;
      void api.getSettings().then((s) => { if (revision === themeRevision) setSettings(s as Record<string, unknown>); }).catch(() => undefined);
      /* The job is read with the theme, not once at open: outputRoles is on
         the engine's repaint list, and a job changed from the dashboard's
         outputs card has to reach a window that is already on the wall. */
      void api.getOutputRole?.(outputId).then((r) => r && setRole(r)).catch(() => undefined);
    };
    loadTheme();
    void api.getScreenState?.().then((s) => s && setScreen(s)).catch(() => undefined);
    void api.getAlert?.().then((a) => setAlert(a ?? null)).catch(() => undefined);
    void api.getVerseQueue?.().then((q) => setQueue(q ?? [])).catch(() => undefined);
    const takeTimers = (t: TimerSnapshot[]) => {
      takenAt.current = Date.now();
      setTimers(t ?? []);
    };
    void api.listTimers?.().then((t) => takeTimers(t ?? [])).catch(() => undefined);
    /* Reconciliation. Broadcasts are the fast path, but a window can miss
       one — sent mid-load, a hiccuped renderer — and a stale snapshot is a
       clock frozen on the wall while the booth counts on (owner,
       2026-11-29). A slow re-read heals any miss within seconds. */
    const timerPoll = window.setInterval(() => {
      void api.listTimers?.().then((t) => takeTimers(t ?? [])).catch(() => undefined);
    }, 5000);

    const display = (detection: VerseDetection, isPreview: boolean) => {
      setDelivery(n => n + 1);
      contentRevision++;
      setMedia(null); // scripture supersedes a slide
      setVideo(null);
      setSong(null);
      setShown({ detection, slides: null, isPreview });
      setVisible(true);
      setSlideIndex(0);
      setUpNext((n) => (n && sameRef(n, detection) ? null : n));
      // The theme decides how the reading is cut up; this only fetches the
      // words. Read the options from settings at fetch time rather than
      // closing over `theme`, so the effect need not re-subscribe on a theme
      // change (which would drop every engine listener mid-service).
      void (async () => {
        const settings = await api.getSettings().catch(() => null);
        if (!settings) return;
        const opts = themeFromSettings(settings as Record<string, unknown>);
        const primary = await fetchVerseParts(detection);
        if (primary.length === 0) return;
        const secondaryVersion = opts.secondaryVersion;
        const secondaryFetch =
          secondaryVersion && secondaryVersion !== (detection.version ?? primaryVersion(settings))
            ? fetchVerseParts(detection, secondaryVersion)
            : Promise.resolve([]);
        const build = (secondaryVerses: { verse: number; text: string }[]) => buildVerseSlides(
          {
            book: detection.book,
            chapter: detection.chapter,
            version: detection.version ?? primaryVersion(settings),
          },
          primary,
          {
            breakOnVerse: opts.breakOnVerse,
            /* A range shown together always carries its verse numbers,
               raised (owner, 2026-10-07: "before the next verse ... 12 at
               the top"), as the operator's preview does; the church's
               verse-numbers setting still adds one to a single verse. */
            showVerseNumbers: opts.showVerseNumbers || (!opts.breakOnVerse && primary.length > 1),
            referenceMode: opts.referenceMode,
            showTranslation: opts.showTranslation,
            maxCharsPerSlide: opts.maxCharsPerSlide,
            /* A long range together is pages of whole verses, the same
               pages the operator's preview shows (engine.tsx SLIDE_RULES). */
            maxWordsPerSlide: PAGE_WORDS,
            maxVersesPerSlide: PAGE_VERSES,
            secondary:
              secondaryVerses.length > 0
                ? { version: secondaryVersion, verses: secondaryVerses }
                : null,
          },
        );
        const show = (slides: VerseSlide[]) => setShown((current) =>
          current?.detection === detection ? { ...current, slides } : current,
        );
        /* The reading goes up with its second line when that answers at
           once, else without it — and again, same pages, when it arrives. */
        const quick = await Promise.race([
          secondaryFetch,
          new Promise<null>((resolve) => window.setTimeout(() => resolve(null), SECONDARY_GRACE_MS)),
        ]);
        show(build(quick ?? []));
        if (quick === null) {
          const late = await secondaryFetch;
          if (late.length > 0) show(build(late));
        }
      })();
    };

    const displayMedia = (imagePath: string, kind?: 'photo' | 'video', playback?: MediaPlayback) => {
      const revision = ++contentRevision;
      if (kind === 'video') {
        setVisible(false);
        setSong(null);
        setMedia(null);
        setClipPlayback(playback ?? null);
        const url = fileToDisplayUrl(imagePath);
        // The same clip sent again is a press of go live: play it from the
        // start. Same state, so React would otherwise leave it where it was —
        // on its last frame, if it had ended.
        const v = videoRef.current;
        if (v && v.getAttribute('src') === url) {
          v.currentTime = playback?.start ?? 0;
          void v.play().catch(() => undefined);
        }
        setVideo(url);
        return;
      }
      setVideo(null);
      const applyImage = (dataUrl: string | null) => {
        if (revision !== contentRevision || !dataUrl) return;
        setVisible(false);
        setSong(null);
        setMedia(dataUrl);
      };
      void mediaImageSource(imagePath, path => api.readImageDataUrl(path))
        .then(applyImage).catch(() => undefined);
    };

    const displayContent = (content: LiveContent) => {
      setDelivery(n => n + 1);
      if (content.kind === 'slide' && content.path) {
        displayMedia(content.path, 'photo');
        return;
      }
      contentRevision++;
      setVisible(false);
      setMedia(null);
      setVideo(null);
      setSong(content);
    };

    const restore = outputRestore(
      () => api.getOutputContent ? api.getOutputContent() : Promise.resolve({ verse: null, content: null }),
      ({ verse, content }) => {
        if (verse) display(verse, false);
        else if (content) displayContent(content);
      },
    );
    const subs: ((() => void) | undefined)[] = [
      // Previews stay in the operator's app — the congregation only ever
      // sees a verse after an operator Push to Live fires
      // on-verse-detected. The stage monitor is the one exception: it shows
      // the pending verse as "up next" so the preacher knows it's coming.
      api.onVerseDetected((d) => { restore.invalidate(); display(d, false); }),
      // An operator's own push passes through the preview on its way up; as
      // "up next" it flashed "awaiting approval" for the verse already going live.
      api.onVersePreview((d) => setUpNext(d.operatorPush ? null : d)),
      api.onVerseAutoDismiss(() => { restore.invalidate(); contentRevision++; setVisible(false); }),
      api.onShowCleanBackground(() => {
        restore.invalidate();
        contentRevision++;
        setVisible(false);
        setMedia(null);
        setVideo(null);
        setSong(null);
      }),
      api.onThemeChanged?.(loadTheme),
      api.onScreenState?.((s) => setScreen(s)),
      api.onAlert?.((a) => setAlert(a)),
      api.onQueueUpdated?.((q) => setQueue(q)),
      api.onTimers?.((t) => takeTimers(t ?? [])),
      // The engine's next/previous voice commands walk multi-slide readings.
      api.onExternalCommand?.((cmd) => {
        if (cmd.command === 'slide-next') setSlideIndex((i) => i + 1);
        if (cmd.command === 'slide-previous') setSlideIndex((i) => Math.max(0, i - 1));
      }),
      // The operator's pager on the live panel: a long reading is pages.
      api.onLiveSlide?.((index) => setSlideIndex(index)),
      api.onMediaControl?.((action) => {
        // Sound holds even with no clip up: it is for the next one too.
        if (action.type === 'mute') {
          setSoundOff(Boolean(action.value));
          if (videoRef.current) videoRef.current.muted = outputId !== 'main' || Boolean(action.value);
          return;
        }
        const v = videoRef.current;
        if (!v) return;
        if (action.type === 'seek' && typeof action.value === 'number') {
          v.currentTime = Math.min(Math.max(0, action.value), Number.isFinite(v.duration) ? v.duration : action.value);
        } else if (action.type === 'play') void v.play().catch(() => undefined);
        else if (action.type === 'pause') v.pause();
        else if (action.type === 'toggle') v.paused ? void v.play().catch(() => undefined) : v.pause();
        else if (action.type === 'restart') {
          v.currentTime = 0;
          void v.play().catch(() => undefined);
        } else if (action.type === 'volume' && typeof action.value === 'number') {
          v.volume = Math.min(1, Math.max(0, action.value));
        } else if (action.type === 'loop') v.loop = Boolean(action.value);
      }),
      api.onLiveContent?.((content) => {
        restore.invalidate();
        displayContent(content);
      }),
      api.onShowMedia?.((imagePath, kind, playback) => {
        restore.invalidate();
        displayMedia(imagePath, kind, playback);
      }),
    ];
    // Subscribe first: a live push during startup must beat an older snapshot.
    void restore.restore();

    return () => {
      themeRevision++;
      contentRevision++;
      restore.dispose();
      window.clearInterval(timerPoll);
      for (const unsub of subs) unsub?.();
    };
  }, []);

  const isStage = role === 'stage';
  const isStream = role === 'stream';
  const isTimer = role === 'timer';

  /* The stage output's corner clock counts too: without its own tick it only
     repainted on engine broadcasts, which is a number frozen at whatever the
     last mutation said. */
  const stageCornerTicking = isStage && Boolean(theme.stageShowTimer) && timers.some((t) => t.state === 'running');

  useEffect(() => {
    if (!isTimer && !stageCornerTicking) return;
    const interval = window.setInterval(() => setTimerTick((n) => n + 1), 1000);
    return () => window.clearInterval(interval);
  }, [isTimer, stageCornerTicking]);

  const clock = useClock((isStage && theme.stageShowClock) || isTimer);
  const showAlert = alert && (alert.target === 'all' || alert.target === role || (isTimer && alert.target === 'stage'));
  // Stream never paints the theme background: the capture wants alpha.
  const paintBackground = !isStream && theme.backgroundUrl;
  /* The old picture stays up until the new one has decoded, then the new
     fades in over it (lib/useBackgroundCrossfade). */
  const backgroundLayers = useBackgroundCrossfade(paintBackground ? theme.backgroundUrl : '');
  const contentVisible = visible && screen === 'live';
  const nextLabel = upNext ? formatRef(upNext) : queue[0]?.ref ?? null;
  // Clamp rather than wrap: walking past the end of a reading should rest on
  // the last slide, not silently loop back to the top mid-sermon.
  const slides = shown?.slides ?? null;
  const slide = slides && slides.length > 0 ? slides[Math.min(slideIndex, slides.length - 1)] : null;
  const stageTimer = theme.stageShowTimer
    ? timers.find((t) => t.id === theme.stageShowTimer || t.name === theme.stageShowTimer) ?? null
    : null;

  const { justifyContent: stageJustify, alignItems: stageAlign, textAlign: stageTextAlign, horizontal: stageAnchor, referenceAbove } = resolveTextPosition(theme.verseLayout, theme.textAlign);
  const atBottom = !referenceAbove;
  /* The width frame anchors on the POSITION; the alignment override only
     moves the lines within it. */
  const textFrame = textWidthFrame(theme.safeMargin, theme.textWidth, stageAnchor);
  const textSpacing = TEXT_SPACING[theme.textSpacing];

  /* Words that fit the screen (lib/useFitText): a reading too tall for the
     stage shrinks to fit. Scripture always retains its full wording; long
     ranges are paginated before fitting. The
     key is everything that changes how the words wrap. */
  const verseStage = useRef<HTMLDivElement>(null);
  const verseWords = useRef<HTMLDivElement>(null);
  const songStage = useRef<HTMLDivElement>(null);
  const songWords = useRef<HTMLDivElement>(null);
  const wrapKey = JSON.stringify([theme.fontFamily, theme.scale, theme.weight, theme.safeMargin, theme.textWidth,
    theme.textCase, theme.textSpacing, theme.refScale, theme.refGap, theme.verseLayout, role, theme.streamLayout, screen]);
  useFitText(verseStage, verseWords, JSON.stringify([wrapKey, delivery, slideIndex, slide?.lines, slide?.reference, slide ? null : shown?.detection]), undefined, true);
  useFitText(songStage, songWords, JSON.stringify([wrapKey, delivery, song?.kind, song?.title, song?.label, song?.lines]), song?.kind === 'song' ? LYRIC_TYPE.floor : undefined, true);

  const themedStage = {
    '--verse-font': theme.fontFamily,
    '--verse-scale': String(theme.scale),
    '--verse-weight': String(theme.weight),
    '--verse-shadow': verseTextShadow(theme.shadow),
    '--verse-stroke-width': verseTextOutline(theme.outline).width,
    '--verse-stroke-color': verseTextOutline(theme.outline).color,
    '--verse-color': theme.color,
    '--safe-margin': `${theme.safeMargin}%`,
    '--text-width': `${textFrame.width}%`,
    '--text-letter-spacing': textSpacing.letterSpacing,
    '--text-line-spacing': String(textSpacing.lineHeightDelta),
    '--lyric-scale': String(LYRIC_TYPE.scale),
    '--lyric-weight': String(LYRIC_TYPE.weight),
    '--lyric-line-height': String(LYRIC_TYPE.lineHeight),
    '--lyric-letter-spacing': lyricLetterSpacing(theme.textCase, theme.textSpacing),
    '--text-left': `${textFrame.left}%`,
    '--ref-scale': String(theme.refScale),
    '--ref-gap': `${theme.refGap}em`,
    '--tx-ms': `${theme.textTransition === 'cut' ? 0 : theme.textTransitionMs}ms`,
    '--stage-justify': stageJustify,
    '--stage-align': stageAlign,
    '--stage-text-align': stageTextAlign,
  } as React.CSSProperties;

  const rootClass = [
    'output-root',
    `role-${role}`,
    `screen-${screen}`,
    isStream ? `layout-${theme.streamLayout}` : '',
    `tx-${theme.textTransition}`,
  ]
    .filter(Boolean)
    .join(' ');

  if (isTimer) {
    const activeTimer = timers.find((t) => t.state === 'running') ?? timers[0] ?? null;
    /* The one shared extrapolation (shared/timerFace.ts): it stops where the
       store stops (the overrun cap) and parks at the extension boundary for
       the engine's handover broadcast, so this wall and the booth's tile can
       never disagree about the same clock. */
    const ms = activeTimer ? extrapolateFaceMs(activeTimer, takenAt.current) : 0;
    // Colour by the phase the store says we are in, not by durationSec. Once
    // the agreed time is spent and grace was granted, remainingMs belongs to
    // the EXTENSION, so dividing it by the sermon's full length would read
    // 3:00 of a 45-minute sermon as 6% and paint the extension red from its
    // first second — exactly the green restart the two-phase design exists
    // to give the preacher.
    const phaseTotalMs = activeTimer
      ? activeTimer.phaseTotalMs || (activeTimer.durationSec ?? 0) * 1000
      : 0;
    const color = activeTimer ? getTimerColor(ms, phaseTotalMs) : '#22c55e';
    // Trust the store's own verdict for the phase flip. Interpolating locally
    // past zero would declare OVERTIME EXCEEDED on the tick the sermon runs
    // out, a second before the snapshot arrives that would have started the
    // extension counting down in green.
    const isOverrun = Boolean(
      activeTimer &&
        (activeTimer.overrunning ||
          (activeTimer.kind === 'countdown' && !activeTimer.inExtension && !activeTimer.extraSec && ms < 0)),
    );
    /* Ten minutes over, and the clock stops counting (shared/timerBounds).
       The store says so; the interpolated value is allowed to tip it over
       too, because between snapshots nothing else is counting. */
    const pastCap = Boolean(activeTimer && isOverrun && ((activeTimer as { pastCap?: boolean }).pastCap || ms <= -OVERRUN_CAP_MS));
    // "OF 45:00" during the extension would be a lie — the big number is
    // counting the grace, not the sermon — so the caption follows the phase.
    const targetDisplay = phaseTotalMs > 0 ? formatTimerDisplay(phaseTotalMs) : null;
    const activeDisplay = activeTimer ? (activeTimer.state === 'running' ? formatTimerDisplay(ms) : activeTimer.display) : null;
    // Grace the preacher was granted is news the room should keep seeing —
    // including after the extension itself runs out, which is precisely when
    // someone will ask why the clock is red. It says EXTRA TIME while the
    // extension is the thing counting down, so the big number is unambiguous.
    const extensionLabel =
      activeTimer && activeTimer.extraSec && activeTimer.extraSec > 0
        ? `+${Math.round(activeTimer.extraSec / 60)} MIN ${activeTimer.inExtension ? 'EXTRA TIME' : 'EXTENSION'}`
        : null;

    return (
      <div className={`output-root role-timer screen-${screen}`}>
        {/* Top bar: Timer title + Sanctuary clock */}
        <div className="timer-screen-topbar">
          <div className="timer-screen-title">
            {activeTimer ? activeTimer.name : 'SANCTUARY TIMER'}
          </div>
          <div className="timer-screen-clock">
            {clock}
          </div>
        </div>

        {/* Center: Giant Countdown Display */}
        <div className="timer-screen-center">
          {activeTimer ? (
            pastCap ? (
              /* Past the cap the digits stop meaning anything, so the screen
                 says the thing in words instead. Same sentence as the
                 standalone Stage Timer (shared/overrunMessage.ts): a
                 preacher glancing between two screens must not be told two
                 different things. */
              <>
                <div
                  className="timer-screen-digits"
                  style={{ color: '#ef4444', textShadow: '0 0 35px rgba(239, 68, 68, 0.6)', fontSize: 'clamp(2.5rem, 11vw, 14vw)' }}
                >
                  {OVERRUN_HEADLINE}
                </div>
                <div className="timer-screen-overtime-label">
                  {overrunSubline(ms)}
                </div>
              </>
            ) : isOverrun ? (
              <>
                {targetDisplay && (
                  <div className="timer-screen-target-top">
                    TARGET: {targetDisplay}
                  </div>
                )}
                <div
                  className="timer-screen-digits"
                  style={{ color: '#ef4444', textShadow: '0 0 35px rgba(239, 68, 68, 0.6)' }}
                >
                  {activeDisplay}
                </div>
                <div className="timer-screen-overtime-label">
                  OVERTIME EXCEEDED
                </div>
                {extensionLabel && (
                  <div className="timer-screen-extension-badge">{extensionLabel}</div>
                )}
              </>
            ) : (
              <>
                <div
                  className="timer-screen-digits"
                  style={{ color, textShadow: `0 0 30px ${color}60` }}
                >
                  {activeDisplay}
                </div>
                {targetDisplay && (
                  <div className="timer-screen-target-top" style={{ marginTop: '2vh', fontSize: 'clamp(1.2rem, 2.5vw, 3.2vw)' }}>
                    OF {targetDisplay}
                  </div>
                )}
                {extensionLabel && (
                  <div className="timer-screen-extension-badge">{extensionLabel}</div>
                )}
              </>
            )
          ) : (
            <>
              <div
                className="timer-screen-digits"
                style={{ color: '#22c55e', textShadow: '0 0 30px rgba(34, 197, 94, 0.4)' }}
              >
                {clock}
              </div>
              <div className="timer-screen-target-top" style={{ marginTop: '2vh', letterSpacing: '0.25em' }}>
                STANDBY · SERVICE READY
              </div>
            </>
          )}
        </div>

        {/* Bottom bar: Live cue pill or status */}
        <div className="timer-screen-bottombar">
          <div className="timer-screen-verse-cue">
            {shown && shown.detection ? (
              <span>LIVE: {formatRef(shown.detection)} {shown.detection.version || ''}</span>
            ) : (
              <span>STAGE TIMER</span>
            )}
          </div>
          <div>
            {activeTimer ? (
              <span style={{ textTransform: 'uppercase', letterSpacing: '0.15em', fontWeight: 600 }}>
                {activeTimer.state}
              </span>
            ) : null}
          </div>
        </div>

        {/* Black / logo overlays */}
        <div className={`output-black ${screen === 'black' || screen === 'logo' ? 'visible' : ''}`}>
          {screen === 'logo' && (
            <div className="output-logo">
              {theme.logoUrl ? (
                <img src={theme.logoUrl} alt="" />
              ) : (
                <div className="output-logo-name">{theme.churchName || 'Trilorah'}</div>
              )}
            </div>
          )}
        </div>

        {/* Message alerts (nursery / stage alert) */}
        <div className={`output-alert ${showAlert ? 'visible' : ''}`} aria-live="polite">
          {alert && <span className="output-alert-text">{formatDisplayText(alert.text)}</span>}
        </div>

        {!window.api && <div className="output-disconnected">output · engine not connected</div>}
      </div>
    );
  }

  return (
    <div className={rootClass} style={themedStage}>
      {paintBackground && backgroundLayers.map((layer) => (
        <div
          key={layer.key}
          className={layer.entering ? 'output-background output-background-enter' : 'output-background'}
          style={{
            backgroundImage: isVideoUrl(layer.url) ? undefined : cssImageUrl(layer.url),
            backgroundSize: theme.backgroundFit === 'fill' ? '100% 100%' : theme.backgroundFit,
            backgroundPosition: theme.backgroundPosition,
            filter: theme.backgroundBlur ? `blur(${theme.backgroundBlur}px)` : undefined,
            transform: theme.backgroundBlur ? 'scale(1.04)' : undefined,
          }}
        >
          {isVideoUrl(layer.url) && <BackgroundVideo
            src={layer.url} speed={theme.videoSpeed} bass={theme.videoBass}
            audible={theme.videoSound && outputId === 'main' && layer.url === theme.backgroundUrl}
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: theme.backgroundFit === 'fill' ? 'fill' : theme.backgroundFit === 'contain' ? 'contain' : 'cover', objectPosition: theme.backgroundPosition }}
            onError={() => window.api?.reportOutputMediaFailure?.('video', true)}
            onLoadedData={() => window.api?.reportOutputMediaFailure?.('video', false)}
          />}
          <div className="output-dim" style={{ opacity: isStage ? 0.75 : theme.overlayOpacity }} />
        </div>
      ))}
      {media && screen === 'live' && (
        <div className="output-media">
          <img src={media} alt="" onError={() => window.api?.reportOutputMediaFailure?.('image', true)} onLoad={() => window.api?.reportOutputMediaFailure?.('image', false)} />
        </div>
      )}
      {video && screen === 'live' && (
        <div className="output-media">
          {/* Sound from ONE window only. Every output gets the same broadcast,
              and three windows each playing the soundtrack is three copies a
              few milliseconds apart — an echo through the house PA. The main
              output carries the audio; the stream and stage copies are mute.
              When it ends it rests on its last frame; the operator clears it. */}
          <video
            ref={videoRef}
            key={video}
            src={video}
            onError={() => window.api?.reportOutputMediaFailure?.('video', true)}
            onPlaying={() => window.api?.reportOutputMediaFailure?.('video', false)}
            autoPlay
            playsInline
            loop={!!clipPlayback?.loop && clipPlayback.end === undefined}
            muted={outputId !== 'main' || soundOff || !!clipPlayback?.muted}
            /* The clip's own trim and volume, applied once the element knows its length. */
            onLoadedMetadata={(event) => {
              const v = event.currentTarget;
              if (clipPlayback?.start) v.currentTime = Math.min(clipPlayback.start, Number.isFinite(v.duration) ? v.duration : clipPlayback.start);
              if (typeof clipPlayback?.volume === 'number') v.volume = clipPlayback.volume;
            }}
            /* A trimmed end: loop back to the start, or rest there, as the clip asked. */
            onTimeUpdate={(event) => {
              const v = event.currentTarget;
              const end = clipPlayback?.end;
              if (end === undefined || v.currentTime < end) return;
              if (clipPlayback?.loop) { v.currentTime = clipPlayback.start ?? 0; void v.play().catch(() => undefined); }
              else v.pause();
            }}
          />
        </div>
      )}
      {song && (
        <div ref={songStage} className={`output-stage ${screen === 'live' ? 'visible' : ''} output-song ${song.kind === 'song' ? 'output-lyric' : ''}`}>
          {/* Keyed by what is showing, so each new section re-mounts and the
              entrance plays again, including when the same section is sent again. */}
          <div ref={songWords} className="output-enter" key={`${delivery}|${song.title}|${song.label}|${song.lines?.[0] ?? ''}`}>
          {formatDisplayText(song.lines?.join('\n') ?? '', theme.textCase).split('\n').map((line: string, i: number) => (
            <div key={i} className="output-verse" data-fit-line={song.kind === 'song' ? '' : undefined}>
              {line}
            </div>
          ))}
          {/* A lyric screen has no citation: the song's name is a small credit
              at the foot, and the section is the operator's business. */}
          {song.kind === 'song' ? (
            song.title && <div className="output-credit">{song.title}</div>
          ) : (
            <div className="output-ref">
              {formatDisplayText(song.title, theme.textCase)}
              {song.label && <span className="output-version">{formatDisplayText(song.label, theme.textCase)}</span>}
            </div>
          )}
          </div>
        </div>
      )}
      <div ref={verseStage} className={`output-stage ${contentVisible ? 'visible' : ''} ${atBottom ? '' : 'ref-above'}`}>
        {shown && (
          <div ref={verseWords} className="output-enter" key={`${delivery}|${formatRef(shown.detection)}|${slideIndex}`}>
            {shown.isPreview && <div className="output-preview-mark">preview</div>}
            {slide ? (
              <>
                {!atBottom && slide.reference && <div className="output-ref">{formatDisplayText(slide.reference, theme.textCase)}</div>}
                {slide.lines.map((line, i) => (
                  <div
                    key={line.version + i}
                    className={i === 0 ? 'output-verse' : 'output-verse output-verse-secondary'}
                    data-fit-body={i === 0 ? '' : undefined}
                  >
                    <VerseWords text={formatDisplayText(line.text, theme.textCase)} />
                  </div>
                ))}
                {atBottom && slide.reference && <div className="output-ref">{formatDisplayText(slide.reference, theme.textCase)}</div>}
                {/* An online Bible's copyright line (YouVersion's terms): the
                    last line of the block, small — in the flow, so no layout
                    can put it under the words. The operator's preview draws
                    the same. */}
                {slide.credit && <div className="output-credit">{slide.credit}</div>}
                {slide.total > 1 && (
                  <div className="output-slide-count">
                    {slide.index} / {slide.total}
                  </div>
                )}
              </>
            ) : (
              // Before the text arrives, the reference alone is better than a
              // blank screen — the congregation can already open their Bibles.
              <div className="output-ref">
                {formatRef(shown.detection)}
                {shown.detection.version && (
                  <span className="output-version">{shown.detection.version}</span>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Stage confidence strip: clock on the left, what's next on the right. */}
      {isStage && (theme.stageShowClock || theme.stageShowNext) && (
        <div className="output-stage-strip">
          {theme.stageShowClock && <span className="output-clock">{clock}</span>}
          {stageTimer && (
            <span
              className={`output-stage-timer ${stageTimer.overrunning ? 'overrunning' : ''}`}
              title={stageTimer.name}
            >
              {formatTimerDisplay(extrapolateFaceMs(stageTimer, takenAt.current))}
            </span>
          )}
          {theme.stageShowNext && (
            <span className="output-next">
              {nextLabel ? (
                <>
                  <span className="output-next-label">{upNext ? 'awaiting approval' : 'queued'}</span>
                  {nextLabel}
                </>
              ) : (
                <span className="output-next-label">nothing queued</span>
              )}
            </span>
          )}
        </div>
      )}

      {/* Black / logo sit above everything except the alert bar. */}
      <div className={`output-black ${screen === 'black' || screen === 'logo' ? 'visible' : ''}`}>
        {screen === 'logo' && (
          <div className="output-logo">
            {theme.logoUrl ? (
              <img src={theme.logoUrl} alt="" />
            ) : (
              <div className="output-logo-name">{theme.churchName || 'Trilorah'}</div>
            )}
          </div>
        )}
      </div>

      {/* Message alert: theme font, high-contrast band, bottom edge. */}
      <div className={`output-alert ${showAlert ? 'visible' : ''}`} aria-live="polite">
        {alert && <span className="output-alert-text">{formatDisplayText(alert.text)}</span>}
      </div>

      {!window.api && <div className="output-disconnected">output · engine not connected</div>}
    </div>
  );
}

// An online Bible's copyright line, for every slide this window cuts (shared/verseDisplay).
watchVersionCredits();

const rootEl = document.getElementById('output-root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <OutputSurface />
    </StrictMode>,
  );
}
