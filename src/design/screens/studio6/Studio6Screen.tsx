import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { EngineProvider, useEngine } from '../engine';
import { ProjectorProvider, useProjector, type LiveItem } from '../projector';
import { RunProvider, useRun, type QueueItem, type RunSegment } from '../run';
import { useOutputsStatus, AUTOMATIC, NO_SCREEN, saveDisplay } from '../dashboard/outputs/fromEngine';
import { useMobileRemote } from '../useMobileRemote';
import { bookIdFromName } from '../../../lib/books';
import { Toolbar, type Destination } from './Toolbar';
import { Library, type LibraryView } from './Library';
import type { Span } from './Verses';
import { sameChapter } from '../../../lib/chapterList';
import { LiveOutput } from './LiveOutput';
import { Dock, type Found } from './Dock';
import { Shortcuts } from './Shortcuts';
import { useOperatorKeys } from './useOperatorKeys';
import { useVerses, type VerseRow } from './useVerses';
import { useMic } from './useMic';
import { useWallTheme } from './useWallTheme';
import { itemReference, queueItemToLive, splitReference, verseItem } from './items';
import paperGrain from './field-paper.png';
import { toast } from 'sonner';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import './studio6.css';
import './app.css';

/*
 * The Live screen of Studio v6, running on the real engine.
 *
 * Markup and classes are the canvas's (design/studio-canvas, board "Live
 * screen 2"); behaviour is the engine's. Nothing here reaches the wall by
 * itself: a catch is staged to Ready and waits for Go live (the owner's
 * rule, docs/engineering/STUDIO-V6-DECISIONS.md). The old LIVE screen is a
 * `localStorage tri.screen = classic` away until this one has everything.
 */
export function Studio6Screen() {
  return (
    <EngineProvider>
      <ProjectorProvider>
        <RunProvider>
          <Screen />
        </RunProvider>
      </ProjectorProvider>
    </EngineProvider>
  );
}

/** The last words heard, for the finders: the partial first, else the last line. */
const lastHeard = (spoken: { lines: { text: string }[]; partial: string }) => spoken.partial || spoken.lines[spoken.lines.length - 1]?.text || '';

const spanOf = (item: LiveItem | null): Span | null => {
  const ref = itemReference(item);
  return ref ? splitReference(ref) : null;
};

/* The system typed it: a bare book waits this long, a finished reference
   this long after the wall is cleared, before the search empties itself. */
const BARE_BOOK_MS = 11_000;
const AFTER_CLEAR_MS = 7_000;

function Screen() {
  const engine = useEngine();
  const projector = useProjector();
  const run = useRun();
  const api = typeof window === 'undefined' ? undefined : window.api;
  const theme = useWallTheme();
  const outputs = useOutputsStatus();
  /* The desk, shared: the phone remote and the floating console read what is
     live and ready through this, and their presses land here. Without it the
     console's Prev/Next and Undo have nothing to hold on to. */
  useMobileRemote();

  /* The Bible in use: the session's, else the first the engine has. */
  const [versions, setVersions] = useState<string[]>([]);
  const [version, setVersionState] = useState('KJV');
  useEffect(() => {
    let alive = true;
    void api?.getAvailableVersions().then((list) => { if (alive && list.length) setVersions(list); }).catch(() => undefined);
    void api?.getSessionVersion?.().then((v) => { if (alive && v) setVersionState(v); }).catch(() => undefined);
    return () => { alive = false; };
  }, [api]);
  const setVersion = useCallback((v: string) => { setVersionState(v); void api?.setSessionVersion?.(v).catch(() => undefined); }, [api]);

  const verses = useVerses(version);
  const inputRef = useRef<HTMLInputElement>(null);
  /* The highlighted row is kept by its reference: its index moves whenever a
     chapter joins the list above it. */
  const [cursor, setCursor] = useState<string | null>(null);
  const cursorIndex = useMemo(() => (cursor ? verses.list.findIndex((r) => r.ref === cursor) : -1), [cursor, verses.list]);
  useEffect(() => { setCursor(null); }, [verses.place, verses.found]);

  const [view, setView] = useState<LibraryView>('Verses');
  const [wide, setWide] = useState(false);
  const [aspect, setAspect] = useState('16:9');
  const [fit, setFit] = useState(false);
  const [keys, setKeys] = useState(false);
  const [pinnedPeek, setPinnedPeek] = useState(false);
  const [found, setFound] = useState<Found[] | null>(null);
  /* A passing word to the operator: a toast over the dock, never a modal. */
  const say = useCallback((text: string) => { toast(text, { duration: 2600 }); }, []);
  /* Microphone trouble stays up until it is over. */
  useEffect(() => {
    if (engine.asr === 'error' && engine.asrMessage) toast.error(engine.asrMessage, { id: 'asr', duration: Infinity });
    else toast.dismiss('asr');
  }, [engine.asr, engine.asrMessage]);

  /* ---- the wall and this window agree ------------------------------- */
  useEffect(() => engine.onEngineLive((item) => projector.reflect(item)), [engine, projector]);
  useEffect(() => {
    if (!api?.onVerseAutoDismiss) return;
    return api.onVerseAutoDismiss(() => { if (projector.live?.source === 'scripture') projector.reflect(null); });
  }, [api, projector]);

  /* ---- a catch goes to Ready, never to the wall ---------------------- */
  const systemTyped = useRef<{ at: number; timer?: number } | null>(null);
  const latest = engine.proposals.find((p) => !p.missing);
  useEffect(() => {
    if (!latest) return;
    projector.stageUnlessOperator({
      source: 'scripture', id: latest.reference, label: latest.reference, reference: latest.reference, version: latest.version,
      text: latest.text, slides: latest.slides, verses: latest.verses, origin: 'engine', recognitionSuggestionId: latest.id,
    });
    /* The system types what it heard into the search, so the operator is
       already on the page; it empties itself unless the operator touched it. */
    const split = splitReference(latest.reference);
    const book = split ? bookIdFromName(split.book) : null;
    if (book && split && document.activeElement !== inputRef.current) {
      verses.browse(book.id, split.chapter, { verse: split.first, end: split.last });
      window.clearTimeout(systemTyped.current?.timer);
      systemTyped.current = { at: Date.now() };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latest?.id]);
  useEffect(() => engine.onProposalExpired((id) => projector.withdrawRecognition(id)), [engine, projector]);
  useEffect(() => {
    if (!engine.bookQuestion) return;
    /* Only a book was heard: the page turns to it and waits. */
    const book = bookIdFromName(engine.bookQuestion.books[0] ?? '');
    if (!book || document.activeElement === inputRef.current) return;
    verses.browse(book.id, engine.bookQuestion.chapter || 1);
    window.clearTimeout(systemTyped.current?.timer);
    const timer = window.setTimeout(() => { verses.settle(); systemTyped.current = null; }, BARE_BOOK_MS);
    systemTyped.current = { at: Date.now(), timer };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine.bookQuestion]);
  useEffect(() => {
    /* The wall was cleared: what the system typed stays a little longer. */
    if (projector.live || !systemTyped.current) return;
    window.clearTimeout(systemTyped.current.timer);
    const timer = window.setTimeout(() => { verses.settle(); systemTyped.current = null; }, AFTER_CLEAR_MS);
    systemTyped.current = { at: Date.now(), timer };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projector.live]);

  /* ---- Ready and Live, with a way back ------------------------------- */
  const history = useRef<(LiveItem | null)[]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const remember = useCallback(() => {
    history.current = [...history.current.slice(-19), projector.live];
    setCanUndo(true);
  }, [projector.live]);
  const send = useCallback(() => {
    if (!projector.preview) return say('Nothing is ready. Pick a verse first.');
    remember();
    void projector.promote();
  }, [projector, remember, say]);
  const undo = useCallback(() => {
    const prev = history.current.pop();
    setCanUndo(history.current.length > 0);
    if (prev === undefined) return say('Nothing to undo.');
    if (prev) void projector.send(prev); else projector.clear();
  }, [projector, say]);
  const stepLive = useCallback((d: -1 | 1) => {
    if (!projector.live) return;
    remember();
    if (!projector.stepSlide(d)) void projector.stepScripture(d);
  }, [projector, remember]);
  const toggleText = useCallback(() => projector.setScreen(projector.screen === 'clear' ? 'live' : 'clear'), [projector]);
  const blackout = useCallback(() => projector.setScreen(projector.screen === 'black' ? 'live' : 'black'), [projector]);
  const qr = useCallback(() => { void api?.showQr?.().then((r) => { if (r && !r.success) say(r.error ?? 'The QR code could not be shown.'); }); }, [api, say]);

  /* ---- the Verses library --------------------------------------------- */
  const live = useMemo(() => spanOf(projector.live), [projector.live]);
  const ready = useMemo(() => spanOf(projector.preview), [projector.preview]);
  const stageRows = useCallback((rows: VerseRow[]) => {
    if (!rows.length) return;
    const r = rows[0];
    projector.stage(verseItem(r.book, r.chapter, rows.map((v) => ({ verse: v.verse, text: v.text })), r.version || version));
  }, [projector, version]);
  const pick = useCallback((row: VerseRow, extend: boolean) => {
    if (extend && ready && ready.book === row.book && ready.chapter === row.chapter && !verses.searching) {
      const lo = Math.min(ready.first, row.verse), hi = Math.max(ready.last, row.verse);
      return stageRows(verses.list.filter((v) => sameChapter(v, row) && v.verse >= lo && v.verse <= hi));
    }
    stageRows([row]);
  }, [ready, stageRows, verses.list, verses.searching]);
  /** Where the keys start when no row is highlighted: the verse a reference
      named while it is in view, else the row at the top of the view. */
  const startIndex = useCallback(() => {
    const view = verses.inView.current?.();
    if (!view) return 0;
    const { named } = verses.place;
    const at = named && !verses.searching ? verses.list.findIndex((r) => sameChapter(r, verses.place) && r.verse === named.verse) : -1;
    return at >= view.first && at <= view.last ? at : view.first;
  }, [verses.inView, verses.list, verses.place, verses.searching]);
  const readyNow = useRef(projector.preview);
  useEffect(() => { readyNow.current = projector.preview; }, [projector.preview]);
  const { list: verseList, searching: phrase, beside, browse } = verses;
  const stepReady = useCallback((d: -1 | 1) => {
    const book = ready ? bookIdFromName(ready.book) : null;
    if (!ready || !book) {
      const row = verseList[startIndex()];
      if (row) { stageRows([row]); setCursor(row.ref); }
      return;
    }
    const from = { bookId: book.id, chapter: ready.chapter, verse: d > 0 ? ready.last : ready.first };
    const at = phrase ? -1 : verseList.findIndex((r) => sameChapter(r, from) && r.verse === from.verse);
    const next = at < 0 ? undefined : verseList[at + d];
    if (next) { stageRows([next]); setCursor(next.ref); return; }
    /* Past what the list holds: fetch the verse, unless Ready changes first. */
    const before = projector.preview;
    void beside(from, d).then((row) => {
      if (!row || readyNow.current !== before) return;
      stageRows([row]);
      if (!phrase) browse(row.bookId, row.chapter, { verse: row.verse });
    });
  }, [beside, browse, phrase, projector.preview, ready, stageRows, startIndex, verseList]);
  const showInVerses = useCallback(() => {
    const span = live ?? ready;
    const book = span ? bookIdFromName(span.book) : null;
    if (!span || !book) return;
    setView('Verses');
    verses.browse(book.id, span.chapter, { verse: span.first, end: span.last });
  }, [live, ready, verses]);

  /* ---- the Schedule ----------------------------------------------------- */
  const [shown, setShown] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    const item = projector.live;
    if (!item) return;
    const keys = run.segments.flatMap((s) => s.items.filter((q) => { const l = queueItemToLive(q); return l && l.source === item.source && l.id === item.id; }).map((q) => q.key));
    if (keys.length) setShown((prev) => { const next = new Set(prev); keys.forEach((k) => next.add(k)); return next; });
  }, [projector.live, run.segments]);
  const matches = useCallback((q: QueueItem, item: LiveItem | null) => { const l = item && queueItemToLive(q); return !!l && !!item && l.source === item.source && l.id === item.id; }, []);
  const stateOf = useCallback((s: RunSegment): 'Live' | 'Ready' | 'Done' | '' => {
    if (s.items.some((q) => matches(q, projector.live))) return 'Live';
    if (s.items.some((q) => matches(q, projector.preview))) return 'Ready';
    if (s.items.length && s.items.every((q) => shown.has(q.key))) return 'Done';
    return '';
  }, [matches, projector.live, projector.preview, shown]);
  const stageItem = useCallback((q: QueueItem) => {
    const item = queueItemToLive(q);
    if (!item) return say(`${q.label} has nothing to show yet.`);
    if (item.source === 'scripture' && !item.slides) {
      const span = splitReference(item.reference ?? '');
      const book = span ? bookIdFromName(span.book) : null;
      if (book && span) { setView('Verses'); verses.browse(book.id, span.chapter, { verse: span.first, end: span.last }); }
      void engine.lookup(span?.book ?? '', span?.chapter ?? 1, span?.first ?? 1, span?.last, version).then((reading) => {
        if (reading) projector.stage(verseItem(span!.book, span!.chapter, reading.verses, reading.version ?? version));
        else say(`${q.label} is not in this Bible.`);
      });
      return;
    }
    projector.stage(item);
  }, [engine, projector, say, verses, version]);
  const nowNext = useMemo(() => {
    const at = run.segments.findIndex((s) => s.items.some((q) => matches(q, projector.live)));
    const i = at < 0 ? 0 : at;
    return { now: run.segments[i]?.label ?? null, next: run.segments[i + 1]?.label ?? null };
  }, [matches, projector.live, run.segments]);

  /* ---- Listening ------------------------------------------------------- */
  const mic = useMic(useCallback(() => {
    if (engine.asr === 'listening' || engine.asr === 'connecting') { engine.listen(false); window.setTimeout(() => engine.listen(true), 400); }
  }, [engine]));
  const prepare = useCallback((f: Found) => {
    setFound(null);
    const span = splitReference(f.reference);
    const book = span ? bookIdFromName(span.book) : null;
    if (book && span) verses.browse(book.id, span.chapter, { verse: span.first, end: span.last });
    void engine.lookup(span?.book ?? '', span?.chapter ?? 1, span?.first ?? 1, span?.last, f.version || version).then((reading) => {
      if (reading && span) projector.stage(verseItem(span.book, span.chapter, reading.verses, reading.version ?? f.version));
      else projector.stage({ source: 'scripture', id: f.reference, label: f.reference, reference: f.reference, version: f.version, text: f.text, origin: 'operator' });
    });
  }, [engine, projector, verses, version]);
  const findReference = useCallback(() => {
    const heard = lastHeard(engine.spoken);
    if (!heard) return say('Nothing heard yet.');
    void api?.findHeardScripture?.(heard, true, true).then((r) => {
      if (!r?.matches?.length) return say('No scripture in the last words heard.');
      setFound(r.matches.slice(0, 6).map((m) => ({ reference: m.reference, version: m.version, text: m.text, heard: r.heard })));
    }).catch(() => say('The search did not answer.'));
  }, [api, engine.spoken, say]);
  const findSong = useCallback(() => say('Finding songs comes with the Songs view.'), [say]);
  const [transcript, setTranscript] = useState(false);

  /* ---- keys ------------------------------------------------------------- */
  const focusSearch = useCallback((initial?: string) => {
    const input = inputRef.current;
    setView('Verses');
    if (!input) return;
    input.focus();
    if (initial) { verses.setQuery(initial); requestAnimationFrame(() => input.setSelectionRange(input.value.length, input.value.length)); }
  }, [verses]);
  const escape = useCallback(() => {
    if (keys) return setKeys(false);
    if (transcript) return setTranscript(false);
    if (found) return setFound(null);
    if (pinnedPeek) return setPinnedPeek(false);
    if (document.activeElement === inputRef.current) { if (verses.query) return verses.clear(); inputRef.current?.blur(); return; }
    if (projector.preview) projector.stage(null);
  }, [found, keys, pinnedPeek, projector, transcript, verses]);
  const highlight = useCallback((d: -1 | 1) => {
    const n = verses.list.length;
    if (!n) return;
    if (cursorIndex < 0) return setCursor(verses.list[verses.searching ? (d > 0 ? 0 : n - 1) : startIndex()].ref);
    if (d < 0 && cursorIndex === 0 && !verses.searching) verses.extend(-1);
    setCursor(verses.list[Math.max(0, Math.min(n - 1, cursorIndex + d))].ref);
  }, [cursorIndex, startIndex, verses]);
  const select = useCallback(() => {
    const { list, place } = verses;
    if (cursorIndex >= 0) return stageRows([list[cursorIndex]]);
    if (verses.searching) return stageRows(list.slice(0, 1));
    const here = list.filter((r) => sameChapter(r, place));
    /* What the search says wins; with nothing typed, what is in view does. */
    const start = list[startIndex()];
    const { named } = place;
    if (named && (verses.query || (start && sameChapter(start, place) && start.verse === named.verse))) {
      const span = here.filter((r) => r.verse >= named.verse && r.verse <= named.end);
      if (span.length) return stageRows(span);
    }
    const row = (verses.query ? here[0] : undefined) ?? start;
    if (row) stageRows([row]);
  }, [cursorIndex, stageRows, startIndex, verses]);
  const { holding, armed } = useOperatorKeys({
    overlay: keys || transcript,
    searching: false,
    escape,
    shortcuts: () => setKeys((k) => !k),
    focusSearch,
    select,
    highlight,
    stepReady,
    stepLive,
    send,
    undo,
    toggleText,
  });

  const openDestination = useCallback((to: Destination) => {
    if (to === 'Live') return;
    say(`${to} comes next; this build is the Live screen.`);
  }, [say]);
  const openConsole = useCallback(() => {
    void api?.controlCommand?.({ kind: 'console.open' }).catch(() => say('The console could not be opened.'));
  }, [api, say]);
  const chooseDisplay = useCallback((choice: string) => {
    if (!outputs) return;
    const main = outputs.outputs.find((o) => o.id === 'main') ?? outputs.outputs[0];
    if (!main) return;
    const id = choice === NO_SCREEN ? 'none' : choice === AUTOMATIC ? null : outputs.displays.find((d) => d.name === choice)?.id ?? null;
    void saveDisplay(main.id, id);
    if (id !== 'none' && !main.open) engine.openProjector();
  }, [engine, outputs]);

  const count = run.segments.reduce((n, s) => n + s.items.length, 0);
  const sameAsLive = !!projector.preview && !!projector.live && projector.preview.source === projector.live.source && projector.preview.id === projector.live.id && projector.screen === 'live';
  const platform = typeof navigator !== 'undefined' && /^Win/.test(navigator.platform) ? 'win32' : 'other';
  const style = { '--grain': `url(${paperGrain})` } as CSSProperties;

  return (
    /* Two roots on purpose: the sheet is scoped to .s6 and, inside @scope, a
       selector like ".live2 .glass" or "[data-controls=classic] .ad-row" needs
       its first compound on a DESCENDANT of the scope root — the root itself
       only answers to ":scope". So the tokens sit on the outer, the state
       classes on the inner, and every rule from the canvas matches. */
    <div className="s6 dark" data-tone="Dark" data-controls="classic" data-platform={platform} style={style}>
    <TooltipProvider delayDuration={350}>
    <div className="s6-root live2" data-tone="Dark" data-controls="classic">
      <div id="app">
        <div className={'work whole' + (wide ? ' wide' : '')}>
          <Library
            view={view} setView={setView} wide={wide} toggleWide={() => setWide((w) => !w)} count={count}
            verses={{ pages: verses.pages, place: verses.place, searching: verses.searching, query: verses.query, setQuery: (t) => { window.clearTimeout(systemTyped.current?.timer); systemTyped.current = null; verses.setQuery(t); }, inputRef, versions, version, setVersion, cursor, cursorIndex, live, ready, pick, extend: verses.extend, inView: verses.inView, stand: verses.stand, error: verses.error, ending: verses.ending }}
            schedule={{ segments: run.segments, stateOf, isNow: (q) => matches(q, projector.live), isOpen: run.isOpen, toggleOpen: run.toggleOpen, stageItem, importProgramme: () => say('Importing a programme comes with the Schedule view.'), addItem: () => run.loadSundayTemplate() }}
          />
          <Toolbar current="Live" open={openDestination} shortcuts={() => setKeys(true)} console={openConsole} />
          <LiveOutput
            theme={theme} live={projector.live} slide={projector.slide} screen={projector.screen} ready={projector.preview}
            peek={holding || pinnedPeek} outputs={outputs} chooseDisplay={chooseDisplay} openProjector={engine.openProjector}
            aspect={aspect} setAspect={setAspect} fit={fit} toggleFit={() => setFit((f) => !f)} mic={mic}
            stepLive={stepLive} showInVerses={showInVerses} undo={undo} canUndo={canUndo} toggleText={toggleText} blackout={blackout} qr={qr} armed={armed}
          />
          <Dock
            theme={theme} ready={projector.preview} canSend={!!projector.preview && !sameAsLive} send={send} togglePeek={() => setPinnedPeek((p) => !p)} peeking={pinnedPeek}
            openSchedule={() => { setView('Schedule'); setWide(false); }} now={nowNext.now} next={nowNext.next}
            asr={engine.asr} level={engine.level} spoken={engine.spoken} listen={engine.listen} mic={mic}
            proposals={engine.proposals} found={found} prepare={prepare} findReference={findReference} findSong={findSong} history={() => setTranscript(true)}
          />
        </div>
      </div>
      <Toaster position="bottom-center" offset={{ bottom: 196 }} />
      <Shortcuts open={keys} close={() => setKeys(false)} />
      <TranscriptDialog open={transcript} lines={engine.transcript} close={() => setTranscript(false)} />
    </div>
    </TooltipProvider>
    </div>
  );
}

/** Everything heard this service, newest at the bottom (shadcn Dialog + ScrollArea). */
function TranscriptDialog({ open, lines, close }: { open: boolean; lines: string[]; close: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent className="dark sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Everything heard</DialogTitle>
          <DialogDescription>The last {Math.min(lines.length, 200)} lines the microphone heard.</DialogDescription>
        </DialogHeader>
        {lines.length ? (
          <ScrollArea className="max-h-[60vh] pr-3">
            <div className="space-y-1.5 text-sm leading-relaxed">{lines.slice(-200).map((l, i) => <p key={i}>{l}</p>)}</div>
          </ScrollArea>
        ) : (
          <Empty className="py-8"><EmptyHeader><EmptyTitle>Nothing heard yet</EmptyTitle><EmptyDescription>Press play in the Listening card to listen to the room.</EmptyDescription></EmptyHeader></Empty>
        )}
      </DialogContent>
    </Dialog>
  );
}
