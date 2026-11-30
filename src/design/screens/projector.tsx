import { loadScriptureChapter } from '../../lib/loadScriptureChapter';
import { BOOKS } from '../../lib/books';
import { buildVerseSlides } from '../../../shared/verseDisplay';
import { fitRules } from '../../lib/slideRules';
import { useScriptureMemoryStore } from '../../stores/scriptureMemoryStore';
import type { ReadAlongGuard } from '../../../shared/readAlongGuard';
import type { MediaPlayback } from '../../../shared/mediaPlayback';
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { VerseSlide } from '../../../shared/verseDisplay';
import { publishLiveItem } from '../../lib/publishLiveItem';
import { withdrawRecognizedPreview } from '../../lib/recognitionWithdrawal';
import { liveKey, spanKey } from '../../lib/liveKey';

/*
 * What is on the projector, and what is about to be.
 *
 * This used to live inside each browser — scriptures held a `live` index,
 * songs held a `live` id — and that is the wrong shape for it twice over.
 *
 * There is one projector. Two sources each owning a "live" can disagree, and
 * nothing in either of them is able to notice. Worse in practice: the tabs
 * unmount when you switch, so a verse pushed from scriptures was forgotten
 * the moment the operator went to queue the next song. Mid-service, being
 * unable to see what the congregation is currently reading is the wrong
 * direction to fail in.
 *
 * So it is lifted to one owner above the tabs. Sources propose; the projector
 * holds. Only one thing can be live because only one value exists.
 *
 * TWO SLOTS, not one. The original held only `live`, and "preview" meant a
 * highlighted row inside whichever browser you happened to be in — which is
 * not a preview of anything, because it vanished when you switched tabs and
 * nothing ever drew it. A preview that the operator cannot LOOK at is not
 * doing the job the word promises. Staging and pushing are now two values
 * and two acts, which is also the only arrangement in which a stray click
 * cannot reach a congregation.
 */

export type LiveSource = 'scripture' | 'song' | 'media' | 'presentation' | 'background';

/** Who put it there. The operator has to be able to tell. */
export type Origin = 'operator' | 'engine' | 'auto';

/** Borrowed from the app's own ScreenState — same four words, same meaning. */
export type ScreenState = 'live' | 'clear' | 'black' | 'logo';
export const isScreenState = (s: unknown): s is ScreenState =>
  s === 'live' || s === 'clear' || s === 'black' || s === 'logo';

export interface LiveItem {
  source: LiveSource;
  /** Unique within its source — a verse index, a section id. */
  id: string;
  /** Human-readable, for anything that has to say what is showing. */
  label: string;

  /*
   * The content, added so the thing can be DRAWN rather than merely named.
   *
   * All of it optional and every field additive: the original three are what
   * the four existing callers pass, and a caller that passes no content gets
   * a routing token that behaves exactly as it did before. Something that
   * only wants to know "is this row live" never has to learn about slides.
   */
  reference?: string;
  version?: string;
  /** The whole reading, unsliced — for the run of service and the log. */
  text?: string;
  /**
   * Pre-sliced by buildVerseSlides, the projector's own splitter.
   *
   * Sliced here rather than in the renderer because the split depends on
   * settings the renderer does not have, and because preview and live must
   * be sliced identically or the operator's "2 of 3" is not the
   * congregation's. One slicer, one result, passed to both.
   */
  slides?: VerseSlide[];
  /** The reading verse by verse — what lets a range be re-sliced together
      or apart without going back to the database. */
  verses?: { verse: number; text: string }[];
  origin?: Origin;
  /** Identifies an automatically staged provisional speech suggestion. */
  recognitionSuggestionId?: string;
  /** Guard for an automatic step; stripped after delivery. */
  followFrom?: ReadAlongGuard;

  /** A song section's words, one slide's worth. What the projector draws. */
  lines?: string[];
  /** The song's title and the section's own name, kept apart from `label`
      (which joins them for the operator) because the wall shows them apart. */
  title?: string;
  section?: string;
  /** A picture's or a video's file (file://, local-media:// or a bare path). */
  path?: string;
  deckPaths?: string[];
  deckIndex?: number;
  deckId?: string;
  /** Whether `path` is a still or a clip — the wall plays one and paints the other. */
  mediaKind?: 'photo' | 'video';
  /** The library song a section came from, so main can dress it in the look the song remembers. */
  songId?: string;
  /** A background this one row carries onto the wall (shared/looks), over the song's look. */
  background?: string;
  /** Media: how the clip plays on the wall (shared/mediaPlayback). */
  playback?: MediaPlayback;
}

/* Sends use the engine's confirmed output path. Engine events use reflect,
   so receiving a verse never publishes it a second time. */
function clearWall(): void {
  const api = typeof window === 'undefined' ? undefined : window.api;
  void api?.clearMedia?.();
}

interface ProjectorValue {
  /** Apply the staged theme before any desktop or mobile Go live action. */
  beforeSend: (prepare: () => Promise<void>) => () => void;
  reflect: (item: LiveItem | null) => void;
  /** On the projector right now. */
  live: LiveItem | null;
  /** Staged, seen only by the operator. */
  preview: LiveItem | null;
  /** Which slide of the staged/live reading is showing. */
  slide: number;
  delivery: number;
  /** Blacked, cleared, logo, or showing what is live. */
  screen: ScreenState;

  /** Put something in the preview box. Never reaches the congregation. */
  stage: (item: LiveItem | null) => void;
  /** Stage an engine catch unless the operator's own pick is in the box, or
      this reading already is. Decided on the box as it is when React applies
      it, not as a render saw it — a step's own stage can still be queued. */
  stageUnlessOperator: (item: LiveItem) => void;
  /** Retract only an automatic preview from this provisional suggestion. */
  withdrawRecognition: (suggestionId: string) => void;
  /** Put something on the projector, staged or not. */
  send: (item: LiveItem) => Promise<void>;
  /** Publish an already-applied background without pushing the staged text theme. */
  sendBackground: (item: LiveItem & { source: 'background' }) => Promise<void>;
  /** The local half of a push: what was staged becomes what is live. */
  promote: () => Promise<void>;
  clear: () => void;
  setSlide: (n: number) => void;
  stepScripture: (delta: -1 | 1) => Promise<void>;
  /** Step within the live reading, clamped. Returns whether it moved. */
  stepSlide: (delta: -1 | 1) => boolean;
  setScreen: (s: ScreenState) => void;

  /** Is this exact thing on the projector right now? */
  isLive: (source: LiveSource, id: string) => boolean;
  /** Is this exact thing staged? */
  isStaged: (source: LiveSource, id: string) => boolean;
}

const ProjectorContext = createContext<ProjectorValue | null>(null);

export function ProjectorProvider({ children }: { children: ReactNode }) {
  const prepareOutput = useRef<(() => Promise<void>) | null>(null);
  const beforeSend = useCallback((prepare: () => Promise<void>) => {
    prepareOutput.current = prepare;
    return () => { if (prepareOutput.current === prepare) prepareOutput.current = null; };
  }, []);
  const [delivery, setDelivery] = useState(0);
  const [live, setLive] = useState<LiveItem | null>(null);
  const [preview, setPreview] = useState<LiveItem | null>(null);
  const [slide, setSlideIndex] = useState(0);
  const slideRef = useRef(0);
  const previewRef = useRef<LiveItem | null>(null);
  const [screen, setScreen] = useState<ScreenState>('live');
  /*
   * The live item as of the last set, readable inside a callback, and the
   * readings this window is pushing right now — counted, because a step and
   * a double-click can both be under way. Together they are how reflect()
   * knows the engine's echo of this window's own push from news (liveKey).
   */
  const liveRef = useRef<LiveItem | null>(null);
  const inFlight = useRef(new Map<string, number>());

  /* The engine owns the screen state; this panel follows it. A change made
     anywhere else — the phone code going up over a cleared screen, a remote
     press — used to leave the LIVE panel drawing the old state. */
  useEffect(() => {
    const api = window.api;
    let heard = false;
    const off = api?.onScreenState?.((next: string) => {
      if (isScreenState(next)) { heard = true; setScreen(next); }
    });
    /* And asked once on mount. A reload (the default menu's Cmd+R ships)
       started this panel at 'live' over a held black, and the preview's ✕
       decides from it — it could have turned the black into a clear. A
       change heard before the answer lands is newer, so it wins. */
    void api?.getScreenState?.()
      .then((s) => { if (!heard && isScreenState(s)) setScreen(s); })
      .catch(() => undefined);
    return off;
  }, []);

  const stage = useCallback((item: LiveItem | null) => { previewRef.current = item; setPreview(item); }, []);
  const stageUnlessOperator = useCallback((item: LiveItem) => {
    setPreview((cur) => ((cur?.origin === 'operator' && cur.source !== 'scripture') ||
      (cur?.source === 'scripture' && cur.id === item.id && cur.version === item.version) ? cur : item));
  }, []);
  useLayoutEffect(() => { previewRef.current = preview; }, [preview]);
  const withdrawRecognition = useCallback((suggestionId: string) => {
    setPreview(current => withdrawRecognizedPreview(current, suggestionId));
  }, []);
  /*
   * The engine says what is on the wall. Every push this window makes comes
   * back this way too, a moment before or after send() has set it — and
   * taken twice, the LIVE words remounted twice and their entrance started
   * over halfway in: the blink on every "next". So this window's own push,
   * in flight or just landed, is not news. A push made anywhere else (a
   * catch sent by reference, another window, a Stream Deck) still is, and a
   * clear always is.
   */
  const reflect = useCallback((item: LiveItem | null) => {
    // clear-media is also the confirmation echo of a background-only push.
    // Keeping that marker leaves Go live and the LIVE panel in agreement.
    if (!item && (liveRef.current?.source === 'background' || [...inFlight.current.keys()].some(key => key.startsWith('background:')))) return;
    if (item && (inFlight.current.has(spanKey(item)) || liveKey(item) === liveKey(liveRef.current))) return;
    liveRef.current = item;
    if (item) useScriptureMemoryStore.getState().record(item);
    setLive(item); stage(item); setDelivery(n => n + 1); slideRef.current = 0; setSlideIndex(0);
  }, []);

  /* Which send is the newest. A verse in an online Bible can wait on its
     chapter while a later song or verse goes up; when it comes back it must
     not write over the newer one here (main drops it from the wall too). */
  const sends = useRef(0);
  const deliver = useCallback(async (item: LiveItem, prepareTheme: boolean) => {
    const sent = ++sends.current;
    if (prepareTheme && !item.followFrom) await prepareOutput.current?.();
    const key = spanKey(item);
    inFlight.current.set(key, (inFlight.current.get(key) ?? 0) + 1);
    let delivered: LiveItem | null;
    try {
      delivered = await publishLiveItem(item);
    } finally {
      const left = (inFlight.current.get(key) ?? 1) - 1;
      if (left > 0) inFlight.current.set(key, left);
      else inFlight.current.delete(key);
    }
    if (!delivered || sent !== sends.current) return;
    liveRef.current = delivered;
    useScriptureMemoryStore.getState().record(delivered);
    setLive(delivered);
    stage(delivered);
    setDelivery(n => n + 1);
    /* A new reading starts at its first slide. Carrying the old index over
       lands the congregation on slide 3 of a reading that has two. */
    slideRef.current = 0; setSlideIndex(0);
    /* Pushing lifts a clear, the way the app's own screen state machine
       does when content arrives — but deliberately NOT a black or a logo.
       Those are held on purpose and only a person lifts them. */
    if (item.source !== 'background') setScreen((s) => (s === 'clear' ? 'live' : s));
  }, []);

  const send = useCallback((item: LiveItem) => deliver(item, false), [deliver]);
  const sendBackground = useCallback((item: LiveItem & { source: 'background' }) => deliver(item, false), [deliver]);

  const promote = useCallback(async () => {
    if (preview) await deliver(preview, true);
  }, [preview, deliver]);

  const clear = useCallback(() => {
    clearWall();
    liveRef.current = null;
    setLive(null);
    slideRef.current = 0; setSlideIndex(0);
  }, []);

  const setSlide = useCallback((n: number) => {
    const next = Math.max(0, Math.min(n, (liveRef.current?.slides?.length ?? 1) - 1));
    slideRef.current = next;
    setSlideIndex(next);
    window.api?.setLiveSlide?.(next);
  }, []);

  const stepSlide = useCallback((delta: -1 | 1) => {
    const next = slideRef.current + delta;
    if (next < 0 || next >= (liveRef.current?.slides?.length ?? 0)) return false;
    setSlide(next);
    return true;
  }, [setSlide]);

  // All scripture controls use the same queue. Fast presses remain ordered.
  const navigation = useRef(Promise.resolve());
  const stepScripture = useCallback((delta: -1 | 1) => {
    const move = async () => {
      const item = previewRef.current?.source === 'scripture' ? previewRef.current : liveRef.current;
      if (item?.source !== 'scripture') return;
      const match = item.reference?.match(/^(.+?) (\d+):(\d+)(?:[-–](\d+))?$/);
      if (!match) return;
      const same = liveKey(item) === liveKey(liveRef.current);
      const page = (same ? slideRef.current : 0) + delta;
      if (page >= 0 && page < (item.slides?.length ?? 0)) {
        if (!same) await send(item);
        setSlide(page);
        return;
      }
      const book = BOOKS.indexOf(match[1]);
      if (book < 0) return;
      const chapter = Number(match[2]);
      const version = item.version ?? 'KJV';
      const result = await loadScriptureChapter(window.api, book, chapter, version);
      if (result.error) throw new Error(result.error);
      const first = Number(match[3]), last = Number(match[4] ?? match[3]);
      const row = delta > 0 ? result.data.find(row => row.id > last) : [...result.data].reverse().find(row => row.id < first);
      if (!row) return;
      const verses = [{ verse: row.id, text: row.text }];
      const reference = `${match[1]} ${chapter}:${row.id}`;
      await send({ source: 'scripture', id: reference, label: reference, reference, version, text: row.text,
        verses, slides: buildVerseSlides({ book: match[1], chapter, version }, verses, fitRules(verses)), origin: 'operator' });
    };
    const pending = navigation.current.then(move);
    navigation.current = pending.catch(() => undefined);
    return pending;
  }, [send, setSlide]);

  const isLive = useCallback(
    (source: LiveSource, id: string) => live?.source === source && live.id === id,
    [live],
  );
  const isStaged = useCallback(
    (source: LiveSource, id: string) => preview?.source === source && preview.id === id,
    [preview],
  );

  const value = useMemo(
    () => ({
      delivery,
      beforeSend,
      reflect,
      live,
      preview,
      slide,
      screen,
      stage,
      stageUnlessOperator,
      withdrawRecognition,
      send,
      sendBackground,
      promote,
      clear,
      setSlide,
      stepSlide,
      stepScripture,
      setScreen,
      isLive,
      isStaged,
    }),
    [delivery, beforeSend, live, preview, slide, screen, stage, stageUnlessOperator, withdrawRecognition, send, sendBackground, promote, clear, setSlide, stepSlide, stepScripture, isLive, isStaged],
  );
  return <ProjectorContext.Provider value={value}>{children}</ProjectorContext.Provider>;
}

export function useProjector(): ProjectorValue {
  const ctx = useContext(ProjectorContext);
  if (!ctx) throw new Error('useProjector must be used inside a ProjectorProvider');
  return ctx;
}
