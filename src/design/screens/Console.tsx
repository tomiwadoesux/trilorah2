import { useCallback, useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { EngineProvider } from './engine';
import { ProjectorProvider } from './projector';
import { RunProvider } from './run';
import { ScriptureSearch } from './ScriptureCatches';
import { ScriptureTools } from './ScriptureTools';
import { CatchesPane } from './CatchesPane';
import type { ControlCommand, ControlResult, ControlSnapshot, ControlTarget, ControlVerse } from '../../../shared/control/schema';
import { RECIPE_FORMAT, type Ability, type Recipe } from '../../../controller/recipes/schema';
import { QUESTIONS, stepsFromTrail, type WatchRecord } from '../../../controller/recipes/teach';

/*
 * The console: the terminal-looking workspace from the app-control plan.
 *
 * Everything here goes through window.api.controlCommand — the same typed
 * dispatcher the `trilorah` CLI speaks to — so this view is the command
 * layer made visible, not a second path into the engine. Results carry a
 * fresh snapshot, which is the only state this view trusts; emitter events
 * (transcript, catches) stream in between commands.
 *
 * Its look is deliberately its own: the one allowed exception (like the
 * stage backdrop and the phone pages) to the plain-ground rule — a green
 * black canvas, mono type, panels in Trilorah's deep green. Typing here can
 * never put a verse on the wall: Enter stages, only Ctrl/⌘Enter or the go-live
 * key takes.
 */

const INK = '#E5F3F2';
const DIM = 'rgba(229,243,242,0.72)';
const FAINT = 'rgba(229,243,242,0.52)';
const ACCENT = '#E4D87A';
const PANEL = '#07271C';
const CANVAS = '#010806';
const LINE = 'rgba(229,243,242,0.12)';

type LogRow = { id: number; kind: 'in' | 'ok' | 'err' | 'note'; text: string };

const refOf = (v: ControlVerse | null | undefined) =>
  v ? `${v.book} ${v.chapter}${v.verse ? `:${v.verse}${v.endVerse && v.endVerse !== v.verse ? `–${v.endVerse}` : ''}` : ''}` : null;

/** Words typed at the prompt, turned into a command. Anything else is a reference. */
function parsePrompt(raw: string, listening: boolean): ControlCommand | { help: true } | null {
  const text = raw.trim();
  if (!text) return null;
  const [head, ...rest] = text.toLowerCase().split(/\s+/);
  if (head === 'help' || head === '?') return { help: true };
  if (head === 'status') return { kind: 'status' };
  if (head === 'listen') {
    if (rest[0] === 'start') return { kind: 'listen.start' };
    if (rest[0] === 'stop') return { kind: 'listen.stop' };
    return { kind: listening ? 'listen.stop' : 'listen.start' };
  }
  if (head === 'take' || head === 'go' || head === 'live') {
    const reference = raw.trim().slice(head.length).trim();
    return reference ? { kind: 'live.take', reference } : { kind: 'live.take' };
  }
  if (head === 'clear') return { kind: 'live.clear' };
  if (head === 'black') return { kind: 'screen.set', state: 'black' };
  if (head === 'logo') return { kind: 'screen.set', state: 'logo' };
  if (head === 'wall') return { kind: 'screen.set', state: 'live' };
  if (head === 'next') return { kind: 'live.next' };
  if (head === 'prev' || head === 'previous' || head === 'back') return { kind: 'live.previous' };
  if (head === 'song') {
    const tail = text.slice(4).trim();
    if (/^take\s/i.test(tail)) {
      const title = tail.slice(4).trim().replace(/^"(.*)"$/, '$1');
      return title ? { kind: 'song.stage', title } : null;
    }
    return tail ? { kind: 'song.search', words: tail } : { kind: 'song.search' };
  }
  return { kind: 'scripture.stage', reference: raw.trim() };
}

/* ------------------------------------------------------------------------ */
/* Teaching Trilorah another app: six small rehearsals of Sunday.            */
/* Each answer is the whole trail of clicks it takes — opening Collections,  */
/* the Scripture tab, then the search box — ended by "that's it". The last   */
/* click is the target; the rest are the way there. Nothing here presses     */
/* anything — it only watches and remembers. A taught app can be revisited:  */
/* one ability alone (a missed question, a moved button), or started over.   */
/* ------------------------------------------------------------------------ */

type RunningApp = { name: string; id: string; pid: number };
type TaughtApp = { id: string; name: string; source: 'shipped' | 'catalog' | 'taught'; abilities: string[]; taughtAt: string; recipe: Recipe };
type TeachStage = 'pick' | 'revisit' | 'ask' | 'checking' | 'done';
interface TeachState {
  stage: TeachStage;
  apps: RunningApp[];
  taught: TaughtApp[];
  platform: 'macos' | 'windows';
  app?: RunningApp;
  /** Re-teaching one ability of an already taught app: everything else is kept as it was. */
  only?: Ability;
  /** The recipe being revisited; answered abilities replace its, the rest stay. */
  base?: Recipe;
  q: number;
  answers: Partial<Record<Ability, WatchRecord[]>>;
  skipped: Ability[];
  waiting: boolean;
  /** The confirmed trail, as words: "the tab "Collections" → the text field "Search"". */
  got?: string;
  needed?: boolean;
  /** The watcher itself failed (not a timeout, not a skip): the reason, shown on the question. */
  trouble?: string;
  note?: string;
  /** What was written, for the done screen: its abilities decide the test button. */
  saved?: Recipe;
  result?: { verified: boolean; broken: Array<{ ability: string; label?: string; problem: string }>; file?: string };
  testing?: boolean;
  tested?: boolean;
}

const QUESTION_TITLE: Record<Ability, string> = {
  findVerse: 'How do you pull up a verse?',
  findSong: 'How do you pull up a song?',
  show: 'How do you put it on the screen?',
  clear: 'How do you take it off?',
  next: 'Next',
  previous: 'Previous',
  restore: 'Put back what was on before',
};

const SKIP_WORDS: Record<Ability, string> = {
  findVerse: 'skip — verses are not searched here',
  findSong: 'skip — songs are not searched here',
  show: 'cancel',
  clear: 'skip — no clear here',
  next: 'skip — no next here',
  previous: 'skip — no previous here',
  restore: 'skip — no put back here',
};

/** What a recorded click gets called in the flow: "the Go Live button". */
function nameOf(record: WatchRecord): string {
  const name = [record.title, record.description, record.help].find((v) => typeof v === 'string' && v) as string | undefined;
  const role = String(record.role ?? '').replace(/^AX/, '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  return name ? `the ${role || 'control'} "${name}"` : `that ${role || 'control'}`;
}

function TeachPanel({ onClose, onTaught, say }: { onClose: () => void; onTaught: (recipe: Recipe) => void; say: (kind: LogRow['kind'], text: string) => void }) {
  const api = window.api;
  const [s, setS] = useState<TeachState>({ stage: 'pick', apps: [], taught: [], platform: 'macos', q: 0, answers: {}, skipped: [], waiting: false });
  /** Why the running watch is being ended: the operator's last word, read when it resolves. */
  const ended = useRef<'done' | 'skip' | null>(null);
  /** The trail so far, as words, while the watcher runs — from the streamed click events. */
  const [trail, setTrail] = useState<string[]>([]);
  /** "send to Trilorah" asks once before sending: the taught app whose button is awaiting its second click, and the one being sent. */
  const [confirmSend, setConfirmSend] = useState<string | null>(null);
  const [sending, setSending] = useState<string | null>(null);
  const alive = useRef(true);
  // StrictMode mounts twice in dev: the flag comes back on at every mount, not just the first.
  useEffect(() => { alive.current = true; return () => { alive.current = false; api?.controllerWatchCancel?.(); }; }, [api]);
  useEffect(() => {
    if (!api?.onControllerWatchClick) return;
    return api.onControllerWatchClick(({ record }) => { if (alive.current) setTrail((t) => [...t, nameOf(record as WatchRecord)]); });
  }, [api]);

  /* The system's own windows are never something to drive. */
  const NOT_TARGETS = /^(finder|system settings|system preferences|iphone mirroring|code|terminal|trilorah( console)?)$/i;
  const lookAtApps = useCallback(() => {
    if (!api?.controllerApps) { setS((x) => ({ ...x, note: 'the engine is not attached (sandbox?)' })); return; }
    void api.controllerApps().then((r) => {
      if (!alive.current) return;
      setS((x) => ({ ...x, apps: (r.apps ?? []).filter((a) => !NOT_TARGETS.test(a.name)), platform: r.platform ?? 'macos', note: r.ok ? undefined : (r.error ?? 'could not see the open apps') }));
    });
    void api.controllerRecipes?.().then((r) => {
      if (alive.current) setS((x) => ({ ...x, taught: (r.recipes ?? []) as TaughtApp[] }));
    });
  }, [api]);
  useEffect(() => { void api?.controllerCheck?.(); lookAtApps(); }, [api, lookAtApps]);

  const ask = useCallback(async (state: TeachState, q: number) => {
    const question = QUESTIONS[q];
    if (!question || !state.app) return;
    ended.current = null;
    setTrail([]);
    setS({ ...state, stage: 'ask', q, waiting: true, got: undefined, needed: false, trouble: undefined, note: undefined });
    const r = await api!.controllerWatch(state.app.pid, question.maxClicks, 240);
    if (!alive.current) return;
    const word = ended.current; ended.current = null;
    if (r.error) {
      // The watcher failed. That is not the operator skipping, so the question stays put and says why.
      setS({ ...state, stage: 'ask', q, waiting: false, trouble: r.error });
      say('err', `${state.app.name}: could not watch for the click — ${r.error}`);
      return;
    }
    const skippedNow = word === 'skip' || (r.recorded.length === 0 && word !== 'done' && !question.required && !state.only);
    if (skippedNow) {
      // A skip after a redo must also drop the first (wrong) trail, or it would ship anyway.
      const answers = { ...state.answers };
      delete answers[question.ability];
      const next = { ...state, stage: 'ask' as const, q, waiting: false, answers, skipped: [...state.skipped.filter((a) => a !== question.ability), question.ability] };
      void advance(next, q + 1);
      return;
    }
    if (r.recorded.length === 0) {
      if (state.only) { setS({ ...state, stage: 'revisit', waiting: false, note: 'no click landed — nothing was changed' }); return; }
      setS({ ...state, stage: 'ask', q, waiting: false, needed: true });
      return;
    }
    const records = r.recorded as WatchRecord[];
    const got = records.map((rec) => nameOf(rec)).join(' → ');
    const next = { ...state, stage: 'ask' as const, q, waiting: false, got, answers: { ...state.answers, [question.ability]: records } };
    setS(next);
    say('ok', `${state.app.name}: ${question.ability} → ${got}`);
    // No auto-advance: the operator reads the trail that was recorded and confirms or redoes it.
  }, [api, say]);

  const advance = useCallback(async (state: TeachState, q: number) => {
    if (!state.only && q < QUESTIONS.length) return ask(state, q);
    if (!state.app) return;
    setS({ ...state, stage: 'checking', waiting: false });
    // Revisiting one ability starts from the recipe as it was; a fresh teach (or start over) from nothing.
    const abilities: Recipe['abilities'] = { ...(state.base?.abilities ?? {}) };
    for (const [ability, records] of Object.entries(state.answers) as [Ability, WatchRecord[]][]) {
      abilities[ability] = stepsFromTrail(ability, records);
    }
    const app = state.base ? state.base.app : { id: state.app.id, name: state.app.name };
    const recipe: Recipe = { format: RECIPE_FORMAT, platform: state.platform, app, abilities, taught: { by: 'operator', at: new Date().toISOString() } };
    const saved = await api!.controllerSaveRecipe(recipe);
    if (!alive.current) return;
    if (!saved.ok) { setS({ ...state, stage: 'done', waiting: false, saved: recipe, note: saved.error ?? 'could not save' }); return; }
    setS({ ...state, stage: 'done', waiting: false, saved: recipe, result: { verified: !!saved.verified, broken: saved.broken ?? [], file: saved.file } });
    onTaught(recipe);
  }, [api, ask, onTaught]);

  const skip = (word: 'done' | 'skip') => { ended.current = word; api?.controllerWatchCancel?.(); };
  const retry = () => { if (s.app) void ask(s, s.q); };
  /** Skipping when no watch is running (the watcher failed): the same bookkeeping a timed-out skip does. */
  const passOver = () => {
    const question = QUESTIONS[s.q];
    if (!question) return;
    const answers = { ...s.answers };
    delete answers[question.ability];
    void advance({ ...s, waiting: false, trouble: undefined, answers, skipped: [...s.skipped.filter((a) => a !== question.ability), question.ability] }, s.q + 1);
  };
  /** Opens the revisit screen for a taught app, matched against what is running. */
  const revisit = (t: TaughtApp) => {
    const running = s.apps.find((a) => a.id === t.recipe.app.id || a.name.toLowerCase() === t.name.toLowerCase());
    setS({ ...s, stage: 'revisit', base: t.recipe, app: running, only: undefined, answers: {}, skipped: [], note: undefined });
  };

  /* The sound-check test: point the commands at the app just taught, stage a
     verse through its taught search box and press its taught go-live — the
     same path Sunday uses, so a wrong click shows itself now, not then. */
  const TEST_REFERENCE = 'John 3:16';
  const test = useCallback(async () => {
    if (!s.app || !api?.controlCommand) return;
    setS((x) => ({ ...x, testing: true }));
    try {
      const picked = await api.controlCommand({ kind: 'target.set', id: `app:${s.app.id}` });
      if (!picked.ok) { say('err', `no: ${picked.error}`); return; }
      const took = await api.controlCommand({ kind: 'live.take', reference: TEST_REFERENCE });
      if (!took.ok) { say('err', `no: ${took.error}`); return; }
      say('ok', `test sent — ${TEST_REFERENCE} should be on ${s.app.name}'s screen now`);
      if (alive.current) setS((x) => ({ ...x, tested: true }));
    } finally {
      if (alive.current) setS((x) => ({ ...x, testing: false }));
    }
  }, [api, s, say]);
  const clearTest = useCallback(async () => {
    if (!api?.controlCommand) return;
    await api.controlCommand({ kind: 'live.clear' });
    say('ok', 'test cleared');
    if (alive.current) setS((x) => ({ ...x, tested: false }));
  }, [api, say]);

  const question = QUESTIONS[s.q];
  const canTest = !!s.saved?.abilities.findVerse;
  const dots = QUESTIONS.map((qq, i) => {
    const done = s.answers[qq.ability] ? ACCENT : s.skipped.includes(qq.ability) ? FAINT : i === s.q && s.stage === 'ask' ? INK : 'rgba(229,243,242,0.18)';
    return <span key={qq.ability} style={{ width: 8, height: 8, borderRadius: 4, background: done, display: 'inline-block' }} />;
  });
  const btn = (label: string, onClick: () => void, tone: 'go' | 'ash' = 'ash') => (
    <button type="button" onClick={onClick} style={{ font: 'inherit', fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase', cursor: 'pointer', padding: '10px 16px', borderRadius: 8, color: tone === 'go' ? CANVAS : INK, background: tone === 'go' ? ACCENT : 'rgba(229,243,242,0.07)', border: `1px solid ${tone === 'go' ? ACCENT : LINE}` }}>{label}</button>
  );

  return (
    <section style={{ background: PANEL, border: `1px solid ${LINE}`, borderRadius: 8, padding: 18, display: 'flex', flexDirection: 'column', gap: 14, flex: 1, minHeight: 0, overflowY: 'auto' }}>
      <header style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
        <span style={{ fontSize: 10, letterSpacing: '0.14em', color: ACCENT, textTransform: 'uppercase' }}>teach Trilorah an app</span>
        {(s.app || s.base) && <span style={{ color: DIM, fontSize: 12 }}>{s.app?.name ?? s.base?.app.name}{s.only ? ` · just "${QUESTION_TITLE[s.only]}"` : ''}</span>}
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 5, alignItems: 'center' }}>{s.stage !== 'pick' && s.stage !== 'revisit' && dots}</span>
      </header>

      {s.stage === 'pick' && (
        <>
          <p style={{ margin: 0, fontSize: 15, color: INK, lineHeight: 1.45 }}>Which app should Trilorah learn to drive?</p>
          <p style={{ margin: 0, fontSize: 12, color: DIM, lineHeight: 1.5 }}>Six quick questions. Each one is a little rehearsal — you do the real thing in that app, every click on the way counts, and you press "that's it" after the last one. Do this at sound check, not during a service.</p>
          {s.note && <p style={{ margin: 0, fontSize: 12, color: '#F0A8A0' }}>{s.note}</p>}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {s.apps.map((a) => (
              <button key={a.pid} type="button" onClick={() => void ask({ ...s, app: a, base: undefined, only: undefined, answers: {}, skipped: [] }, 0)} style={{ font: 'inherit', fontSize: 13, cursor: 'pointer', padding: '12px 16px', borderRadius: 8, color: INK, background: 'rgba(229,243,242,0.07)', border: `1px solid ${LINE}` }}>{a.name}</button>
            ))}
            {s.apps.length === 0 && !s.note && <span style={{ color: FAINT, fontSize: 12 }}>looking at what's open…</span>}
          </div>
          {s.taught.length > 0 && (
            <>
              <p style={{ margin: '6px 0 0', fontSize: 11, letterSpacing: '0.12em', color: FAINT, textTransform: 'uppercase' }}>already taught</p>
              <div style={{ display: 'flex', flexDirection: 'column', border: `1px solid ${LINE}`, borderRadius: 8 }}>
                {s.taught.map((t, i) => (
                  <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderTop: i ? `1px solid ${LINE}` : 'none' }}>
                    <span style={{ color: INK, fontSize: 13 }}>{t.name}</span>
                    <span style={{ color: FAINT, fontSize: 11 }}>{t.abilities.length} of {QUESTIONS.length} answers{t.source !== 'taught' ? ` · ${t.source === 'catalog' ? 'from Trilorah' : 'built in'}` : ''}</span>
                    {t.source === 'taught' && api?.controllerSubmitRecipe ? (
                      <button type="button" title="Offer what you taught for Trilorah's catalogue, so other churches on this app get it. Sends the recipe and the app's version — nothing about your church." disabled={sending === t.id}
                        onClick={() => {
                          if (confirmSend !== t.id) { setConfirmSend(t.id); return; }
                          setConfirmSend(null); setSending(t.id);
                          void api.controllerSubmitRecipe(t.recipe).then((r) => { say(r.ok ? 'ok' : 'err', r.ok ? `sent — thank you; Trilorah reviews it before other churches see it` : `not sent: ${r.error}`); }).finally(() => setSending(null));
                        }}
                        style={{ marginLeft: 'auto', font: 'inherit', fontSize: 11, letterSpacing: '0.06em', textTransform: 'uppercase', cursor: 'pointer', padding: '6px 10px', borderRadius: 6, color: confirmSend === t.id ? CANVAS : DIM, background: confirmSend === t.id ? ACCENT : 'transparent', border: `1px solid ${LINE}` }}>
                        {sending === t.id ? 'sending…' : confirmSend === t.id ? 'send it? (anonymous)' : 'send to Trilorah'}
                      </button>
                    ) : null}
                    <button type="button" onClick={() => revisit(t)} style={{ marginLeft: t.source === 'taught' && api?.controllerSubmitRecipe ? 0 : 'auto', font: 'inherit', fontSize: 11, letterSpacing: '0.06em', textTransform: 'uppercase', cursor: 'pointer', padding: '6px 10px', borderRadius: 6, color: INK, background: 'rgba(229,243,242,0.07)', border: `1px solid ${LINE}` }}>re-teach</button>
                  </div>
                ))}
              </div>
            </>
          )}
          <p style={{ margin: 0, fontSize: 12, color: FAINT, lineHeight: 1.5 }}>Don't see it? Open the app first — EasyWorship, ProPresenter, whatever runs your screens — then refresh. Apps Trilorah already knows appear under "screen" on their own.</p>
          <div style={{ marginTop: 'auto', display: 'flex', gap: 8 }}>{btn('refresh', lookAtApps)}{btn('cancel', onClose)}</div>
        </>
      )}

      {s.stage === 'revisit' && s.base && (
        <>
          <p style={{ margin: 0, fontSize: 15, color: INK, lineHeight: 1.45 }}>What should {s.base.app.name} re-learn?</p>
          <p style={{ margin: 0, fontSize: 12, color: DIM, lineHeight: 1.5 }}>Pick one thing — a question you skipped the first time, or a button that moved — and only that answer changes. Everything else stays as taught.</p>
          {!s.app && <p style={{ margin: 0, fontSize: 12, color: '#F0A8A0' }}>{s.base.app.name} is not open — open it, then refresh.</p>}
          {s.note && <p style={{ margin: 0, fontSize: 12, color: DIM }}>{s.note}</p>}
          <div style={{ display: 'flex', flexDirection: 'column', border: `1px solid ${LINE}`, borderRadius: 8 }}>
            {QUESTIONS.map((qq, i) => {
              const steps = s.base!.abilities[qq.ability];
              const target = steps?.[steps.length - 1];
              return (
                <button key={qq.ability} type="button" disabled={!s.app}
                  onClick={() => { if (s.app) void ask({ ...s, only: qq.ability, answers: {}, skipped: [] }, QUESTIONS.findIndex((x) => x.ability === qq.ability)); }}
                  style={{ font: 'inherit', textAlign: 'left', display: 'flex', alignItems: 'baseline', gap: 10, padding: '10px 12px', cursor: s.app ? 'pointer' : 'default', opacity: s.app ? 1 : 0.5, color: INK, background: 'transparent', border: 'none', borderTop: i ? `1px solid ${LINE}` : 'none' }}>
                  <span style={{ fontSize: 13 }}>{QUESTION_TITLE[qq.ability]}</span>
                  <span style={{ marginLeft: 'auto', fontSize: 11, color: steps ? DIM : FAINT }}>{steps ? `✓ ${target?.label ?? 'taught'}` : '— skipped when it was taught'}</span>
                </button>
              );
            })}
          </div>
          <div style={{ marginTop: 'auto', display: 'flex', gap: 8 }}>
            {s.app ? btn('start over — all six', () => { if (s.app) void ask({ ...s, base: undefined, only: undefined, answers: {}, skipped: [] }, 0); }) : btn('refresh', lookAtApps)}
            {btn('back', () => setS({ ...s, stage: 'pick', base: undefined, only: undefined, note: undefined }))}
            {btn('cancel', onClose)}
          </div>
        </>
      )}

      {s.stage === 'ask' && question && s.app && (
        <>
          <p style={{ margin: 0, fontSize: 11, letterSpacing: '0.12em', color: FAINT, textTransform: 'uppercase' }}>{s.only ? QUESTION_TITLE[question.ability] : `${s.q + 1} of ${QUESTIONS.length} · ${QUESTION_TITLE[question.ability]}`}</p>
          <p style={{ margin: 0, fontSize: 17, color: INK, lineHeight: 1.45 }}>{question.ask}</p>
          {s.waiting && (
            <p role="status" aria-live="polite" style={{ margin: 0, fontSize: 13, color: ACCENT, display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 8, height: 8, borderRadius: 4, background: ACCENT, display: 'inline-block', animation: 'tri-console-pulse 1.2s ease-in-out infinite' }} />
              watching {s.app.name} — every click counts, "that's it" after the last one
            </p>
          )}
          {s.waiting && trail.length > 0 && (
            <p style={{ margin: 0, fontSize: 13, color: INK, lineHeight: 1.6 }}>{trail.map((t, i) => `${i + 1}. ${t}`).join('   ')}</p>
          )}
          {s.got && (
            <>
              <p style={{ margin: 0, fontSize: 13, color: INK }}>✓ got it — {s.got}</p>
              <p style={{ margin: 0, fontSize: 12, color: DIM }}>{s.answers[question.ability] && s.answers[question.ability]!.length > 1 ? 'The last click is the one Trilorah will aim for; the ones before are how it gets there. Right?' : 'Is that the right one?'}</p>
              {!s.only && s.q + 1 < QUESTIONS.length && (
                <p style={{ margin: 0, fontSize: 12, color: FAINT }}>next up: {QUESTION_TITLE[QUESTIONS[s.q + 1].ability]}</p>
              )}
            </>
          )}
          {s.needed && (
            <p style={{ margin: 0, fontSize: 13, color: '#F0A8A0', lineHeight: 1.5 }}>Trilorah needs this one — without it, it cannot put anything on {s.app.name}'s screen.</p>
          )}
          {s.trouble && (
            <p style={{ margin: 0, fontSize: 13, color: '#F0A8A0', lineHeight: 1.5 }}>Trilorah could not watch {s.app.name} for your click — {s.trouble}. Nothing was skipped.</p>
          )}
          <div style={{ marginTop: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {s.trouble ? <>{btn('try again', retry, 'go')}{!question.required && !s.only && btn(SKIP_WORDS[question.ability], passOver)}</>
              : s.needed ? btn('try again', retry, 'go')
              : s.got ? <>{btn(s.only ? 'right — save it' : s.q + 1 < QUESTIONS.length ? 'right — next question →' : 'right — finish', () => void advance(s, s.q + 1), 'go')}{btn('no — redo those clicks', retry)}</>
              : s.waiting ? <>
                  {trail.length > 0 && btn("that's it — that was the last click", () => skip('done'), 'go')}
                  {!s.only && btn(question.required ? 'cancel' : SKIP_WORDS[question.ability], () => skip(question.required ? 'done' : 'skip'))}
                  {s.only && btn('never mind', () => skip('done'))}
                </> : null}
            {btn('stop teaching', onClose)}
          </div>
        </>
      )}

      {s.stage === 'checking' && <p style={{ margin: 0, fontSize: 14, color: DIM }}>Checking every control again, without pressing anything…</p>}

      {s.stage === 'done' && s.app && (
        <>
          {s.result?.verified ? (
            <p style={{ margin: 0, fontSize: 17, color: INK }}>{s.app.name} is ready ✓</p>
          ) : (
            <p style={{ margin: 0, fontSize: 15, color: '#F0A8A0' }}>{s.note ?? `${s.app.name} was saved, but ${s.result?.broken.length ?? 0} control${s.result?.broken.length === 1 ? '' : 's'} could not be found again.`}</p>
          )}
          {s.result?.broken.map((b, i) => <p key={i} style={{ margin: 0, fontSize: 12, color: DIM }}>✗ {b.label ?? b.ability} — {b.problem}</p>)}
          <p style={{ margin: 0, fontSize: 12, color: DIM, lineHeight: 1.5 }}>
            {s.only ? `Re-taught: ${s.only}. The other answers were kept as they were.` : `Taught: ${Object.keys(s.saved?.abilities ?? s.answers).join(', ') || 'nothing'}${s.skipped.length ? ` · skipped: ${s.skipped.join(', ')}` : ''}.`} Trilorah will check these again before every service.
          </p>
          {s.result && (canTest ? (
            <p style={{ margin: 0, fontSize: 12, color: DIM, lineHeight: 1.5 }}>
              Try it while it's still sound check: the test types {TEST_REFERENCE} into {s.app.name}'s verse search and presses its go-live — watch its screen.
            </p>
          ) : (
            <p style={{ margin: 0, fontSize: 12, color: DIM, lineHeight: 1.5 }}>
              The verse search was skipped, so Trilorah cannot stage a test verse here — select something in {s.app.name} yourself and check go-live by hand.
            </p>
          ))}
          <div style={{ marginTop: 'auto', display: 'flex', gap: 8 }}>
            {s.result && canTest ? (s.tested
              ? btn('clear the test', () => void clearTest())
              : btn(s.testing ? 'testing…' : `test it — ${TEST_REFERENCE} live`, () => { if (!s.testing) void test(); }, 'go')) : null}
            {btn('done', onClose, s.result && canTest && !s.tested ? 'ash' : 'go')}
          </div>
        </>
      )}
      <style>{'@keyframes tri-console-pulse { 0%,100% { opacity: 1 } 50% { opacity: 0.25 } }'}</style>
    </section>
  );
}

/** Whose screen the buttons move: Trilorah's own wall or a taught app, with "ready" when checked. */
function ScreenPicker({ targets, current, onPick, onTeach }: { targets: ControlTarget[]; current: string; onPick: (id: string) => void; onTeach: () => void }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <span style={{ fontSize: 10, letterSpacing: '0.14em', color: FAINT, textTransform: 'uppercase' }}>screen</span>
      <div style={{ display: 'inline-flex', border: `1px solid ${LINE}`, borderRadius: 8, overflow: 'hidden' }}>
        {targets.map((t) => {
          const on = t.id === current;
          return (
            <button key={t.id} type="button" onClick={() => onPick(t.id)} aria-pressed={on}
              title={t.verified === false ? 'has changed since it was taught' : t.running === false ? `${t.name} is not open on this computer` : t.version ? `${t.name} ${t.version}` : undefined}
              style={{ font: 'inherit', fontSize: 12, cursor: 'pointer', padding: '7px 12px', border: 'none', borderRight: `1px solid ${LINE}`, color: on ? CANVAS : INK, background: on ? ACCENT : 'transparent', opacity: t.running === false && !on ? 0.45 : 1 }}>
              {t.name}{t.verified === true ? ' ✓' : t.verified === false ? ' !' : ''}
            </button>
          );
        })}
        <button type="button" onClick={onTeach} style={{ font: 'inherit', fontSize: 12, cursor: 'pointer', padding: '7px 12px', border: 'none', color: DIM, background: 'transparent' }}>+ teach an app</button>
      </div>
      {targets.length > 1 ? <ReportSwitch /> : null}
    </div>
  );
}

/**
 * Whether what each sound check finds about a taught app is sent to Trilorah
 * (controller/recipes/report.ts): the app and its version, which steps still
 * resolved. Nothing about the church. Off until the operator turns it on here.
 */
function ReportSwitch() {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    void window.api?.getSetting?.('recipeReportsEnabled').then((v) => { if (alive) setOn(v === true); }).catch(() => { if (alive) setOn(false); });
    return () => { alive = false; };
  }, []);
  if (on === null) return null;
  return (
    <label title="Sends the app's name and version and which taught steps were found at each sound check. Never the church, the screen or what was said." style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, color: FAINT, cursor: 'pointer' }}>
      <input type="checkbox" checked={on} onChange={(e) => { const next = e.target.checked; setOn(next); void window.api?.setSetting?.('recipeReportsEnabled', next).catch(() => undefined); }} style={{ accentColor: ACCENT }} />
      report sound checks to Trilorah
    </label>
  );
}

const HELP_LINES = [
  'type a reference to stage it — John 3:16, Psalm 23, Romans 8:28-30',
  'take [reference]   put the preview (or this verse) on the wall',
  'song [words]   match the last words heard (or these) against the song library',
  'song take "Way Maker"   stage that song on the current screen and go live',
  'clear · black · logo · wall    what the wall shows',
  'listen [start|stop] · next · prev · status',
  'Enter stages — Ctrl/⌘Enter (or "take") goes live',
];

/**
 * workspace: the full view behind the console pill in the app.
 * popup: its own small window (console.html) — buttons first, because not
 * everyone types commands; the prompt is still there, underneath.
 */
/** `wall: false` is Trilorah Listen: no wall of its own, so no black/logo/pop-out, and the prompt speaks of the app, not the wall. */
export default function ConsoleView({ variant = 'workspace', wall = true }: { variant?: 'workspace' | 'popup'; wall?: boolean } = {}) {
  const api = window.api;
  const [snap, setSnap] = useState<ControlSnapshot | null>(null);
  const [targets, setTargets] = useState<ControlTarget[]>(wall ? [{ id: 'trilorah', name: 'Trilorah' }] : []);
  const [teaching, setTeaching] = useState(false);
  const [heard, setHeard] = useState<string[]>([]);
  const [partial, setPartial] = useState('');
  const [log, setLog] = useState<LogRow[]>([]);
  const [prompt, setPrompt] = useState('');
  const [songOpen, setSongOpen] = useState(false);
  const [songTitle, setSongTitle] = useState('');
  // "waiting for EasyWorship's Edit Song window to close": shown while a press is held.
  const [holding, setHolding] = useState<string | null>(null);
  const snapRef = useRef<ControlSnapshot | null>(null);
  useEffect(() => { snapRef.current = snap; }, [snap]);
  const [history, setHistory] = useState<string[]>([]);
  const historyAt = useRef(-1);
  const rowId = useRef(0);
  const logEnd = useRef<HTMLDivElement | null>(null);
  const input = useRef<HTMLInputElement | null>(null);

  const say = useCallback((kind: LogRow['kind'], text: string) => {
    setLog((rows) => [...rows.slice(-120), { id: ++rowId.current, kind, text }]);
  }, []);

  const run = useCallback(async (command: ControlCommand, opts: { quiet?: boolean } = {}): Promise<ControlResult | null> => {
    if (!api?.controlCommand) { say('err', 'the engine is not attached (sandbox?)'); return null; }
    try {
      const result = await api.controlCommand(command);
      setSnap(result.snapshot);
      // Background refreshes keep the panes true without writing to the log.
      if (opts.quiet && result.ok) return result;
      if (!result.ok) say('err', `no: ${result.error}`);
      else if (result.live) say('ok', `live · ${refOf(result.live)} (${result.live.version})`);
      else if (result.staged) say('ok', `staged · ${refOf(result.staged)} (${result.staged.version})`);
      else if (result.songs) {
        say('note', `heard ..${result.songs.heard}..`);
        if (!result.songs.matches.length) say('note', 'no song matched — a few more words of its line usually do it');
        for (const m of result.songs.matches) say('ok', `♪ ${m.title}${m.scheduled ? ' · on the plan' : ''} (${m.section}, ${Math.round(m.score * 100)}%)`);
        if (result.songs.matches.length) say('note', `song take "${result.songs.matches[0].title}" puts the top one up`);
      }
      else if (command.kind === 'status') say('note', `listening ${result.snapshot.listening ? 'yes' : 'no'} · preview ${refOf(result.snapshot.preview) ?? '—'} · live ${refOf(result.snapshot.live) ?? '—'} · wall ${result.snapshot.screen}`);
      else say('ok', 'done');
      return result;
    } catch (e) {
      say('err', e instanceof Error ? e.message : 'the command did not get through');
      return null;
    }
  }, [api, say]);

  // What the engine is hearing and showing, live.
  useEffect(() => {
    if (!api) return;
    void run({ kind: 'status' }, { quiet: true });
    const offs = [
      api.onTranscriptLine?.((line) => {
        if (line.isFinal) { setHeard((h) => [...h.slice(-7), line.text]); setPartial(''); }
        else setPartial(line.text);
      }),
      api.onVersePreview?.(() => void run({ kind: 'status' }, { quiet: true })),
      api.onVerseDetected?.(() => void run({ kind: 'status' }, { quiet: true })),
      api.onAsrStatus?.(() => void run({ kind: 'status' }, { quiet: true })),
      api.onControlNote?.((note) => { say('note', note.text); setHolding(note.holding); }),
    ].filter(Boolean) as Array<() => void>;
    return () => offs.forEach((off) => off());
    // run is stable enough for a mount effect; re-subscribing on every render would double events.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { logEnd.current?.scrollIntoView({ block: 'end' }); }, [log]);

  /*
   * The pop-up's two-tap spacebar (owner, 2026-11-28): twice within half a second takes
   * the staged catch live; twice again while something of ours is live clears it. Only
   * in this window, and never while a text box has focus, so typing a reference or a
   * song title is undisturbed. A single space is swallowed on purpose: a focused button
   * must not fire on the first tap.
   */
  useEffect(() => {
    if (variant !== 'popup') return;
    let last = 0;
    const onSpace = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      e.preventDefault();
      const now = Date.now();
      if (now - last > 500) { last = now; return; }
      last = 0;
      const live = snapRef.current?.live;
      say('in', live ? '› space ×2 · clear' : '› space ×2 · go live');
      void run(live ? { kind: 'live.clear' } : { kind: 'live.take' });
    };
    window.addEventListener('keydown', onSpace);
    return () => window.removeEventListener('keydown', onSpace);
  }, [variant, run, say]);

  /** Whose screen the buttons move. Choosing an app verifies it; the list shows the answer once it lands. */
  const refreshTargets = useCallback(async () => {
    const r = await run({ kind: 'target.list' }, { quiet: true });
    if (r?.ok && r.targets) setTargets(r.targets);
  }, [run]);
  useEffect(() => { void refreshTargets(); }, [refreshTargets]);
  const pickTarget = useCallback(async (id: string) => {
    const r = await run({ kind: 'target.set', id });
    if (r?.ok) say('note', id === 'trilorah' ? 'the buttons move Trilorah\'s own wall' : `checking ${targets.find((t) => t.id === id)?.name ?? id} — every taught control, nothing pressed`);
    setTimeout(() => void refreshTargets(), 3000);
    void refreshTargets();
  }, [run, say, refreshTargets, targets]);
  const screenPicker = (
    <ScreenPicker targets={targets} current={snap?.target ?? 'trilorah'} onPick={(id) => void pickTarget(id)} onTeach={() => setTeaching(true)} />
  );
  const teachPanel = teaching ? (
    <TeachPanel onClose={() => { setTeaching(false); void refreshTargets(); }} onTaught={() => void refreshTargets()} say={say} />
  ) : null;

  const submit = useCallback((take: boolean) => {
    const text = prompt;
    const parsed = take && !text.trim() ? ({ kind: 'live.take' } as ControlCommand) : parsePrompt(text, snap?.listening ?? false);
    if (!parsed) return;
    if (text.trim()) { say('in', `› ${text.trim()}`); setHistory((h) => [...h.slice(-30), text]); }
    historyAt.current = -1;
    setPrompt('');
    if ('help' in parsed) { HELP_LINES.forEach((l) => say('note', l)); return; }
    // "song take" is two honest steps: stage on the target, then the press.
    if (parsed.kind === 'song.stage') {
      void run(parsed).then((r) => { if (r?.ok) void run({ kind: 'live.take' }); });
      return;
    }
    // Ctrl/⌘Enter on a typed reference means take it, not just stage it.
    const command: ControlCommand = take && parsed.kind === 'scripture.stage' ? { kind: 'live.take', reference: parsed.reference, version: parsed.version } : parsed;
    void run(command);
  }, [prompt, snap, run, say]);

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') { e.preventDefault(); submit(e.metaKey || e.ctrlKey); }
    else if (e.key === 'ArrowUp' && history.length) {
      e.preventDefault();
      historyAt.current = historyAt.current < 0 ? history.length - 1 : Math.max(0, historyAt.current - 1);
      setPrompt(history[historyAt.current] ?? '');
    } else if (e.key === 'ArrowDown' && historyAt.current >= 0) {
      e.preventDefault();
      historyAt.current = historyAt.current + 1 >= history.length ? -1 : historyAt.current + 1;
      setPrompt(historyAt.current < 0 ? '' : history[historyAt.current] ?? '');
    }
  };

  const button = (label: string, command: ControlCommand, tone: 'go' | 'ash' = 'ash') => (
    <button
      type="button"
      onClick={() => { say('in', `› ${label}`); void run(command); }}
      style={{
        font: 'inherit', fontSize: 11, letterSpacing: '0.08em', textTransform: 'uppercase', cursor: 'pointer',
        color: tone === 'go' ? CANVAS : DIM, background: tone === 'go' ? ACCENT : 'rgba(229,243,242,0.07)',
        border: `1px solid ${tone === 'go' ? ACCENT : LINE}`, borderRadius: 6, padding: '6px 12px',
      }}
    >{label}</button>
  );

  const pane = (title: string, verse: ControlVerse | null, live: boolean) => (
    <section style={{ background: PANEL, border: `1px solid ${LINE}`, borderLeft: live && verse ? `2px solid ${ACCENT}` : `1px solid ${LINE}`, borderRadius: 6, padding: '10px 12px', minHeight: 86, flex: 1, minWidth: 0 }}>
      <div style={{ fontSize: 10, letterSpacing: '0.14em', color: live && verse ? ACCENT : FAINT, textTransform: 'uppercase' }}>
        {title}{live && verse ? ' ●' : ''}
      </div>
      {verse ? (
        <>
          <div style={{ marginTop: 6, fontSize: 15, color: INK }}>{refOf(verse)} <span style={{ color: FAINT, fontSize: 11 }}>{verse.version}</span></div>
          <div style={{ marginTop: 4, fontSize: 11, lineHeight: 1.5, color: DIM, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{verse.text}</div>
        </>
      ) : (
        <div style={{ marginTop: 10, fontSize: 11, color: FAINT }}>nothing {live ? 'on the wall' : 'staged'}</div>
      )}
    </section>
  );

  if (variant === 'popup') {
    /*
     * The floating console (owner, 2026-11-28): a narrow column that stays on top of the
     * presentation app and goes wherever it is dragged. Top to bottom - what is live, the
     * big take, clear and put back, prev and next, a reference box, a song box, then the
     * same catches card the main window shows (search, auto advance, saved, the catches),
     * and the last thing heard. No title bar: the header row is the handle.
     */
    const noDrag = { WebkitAppRegion: 'no-drag' } as CSSProperties;
    const appName = targets.find((t) => t.id === snap?.target)?.name ?? snap?.target ?? null;
    const onApp = !!snap && snap.target !== 'trilorah';
    const liveRef = refOf(snap?.live);
    const press = (label: string, command: ControlCommand, opts: { tone?: 'go' | 'ash'; title?: string } = {}) => (
      <button
        type="button"
        title={opts.title}
        onClick={() => { say('in', `› ${label}`); void run(command); }}
        style={{
          ...noDrag, flex: opts.tone === 'go' ? '0 0 auto' : 1, minWidth: 0, font: 'inherit', fontSize: opts.tone === 'go' ? 16 : 13, letterSpacing: '0.1em', textTransform: 'uppercase',
          cursor: 'pointer', padding: opts.tone === 'go' ? '18px 12px' : '11px 10px', borderRadius: 8,
          color: opts.tone === 'go' ? CANVAS : INK, background: opts.tone === 'go' ? ACCENT : PANEL,
          border: `1px solid ${opts.tone === 'go' ? ACCENT : LINE}`, fontWeight: opts.tone === 'go' ? 700 : 400,
        }}
      >{label}</button>
    );
    const small = (label: string, onClick: () => void, title?: string, ariaLabel?: string) => (
      <button type="button" onClick={onClick} title={title} aria-label={ariaLabel}
        style={{ ...noDrag, font: 'inherit', fontSize: 11, letterSpacing: '0.1em', textTransform: 'uppercase', cursor: 'pointer', color: INK, background: PANEL, border: `1px solid ${LINE}`, borderRadius: 8, padding: '0 12px' }}
      >{label}</button>
    );
    const field = (f: { value: string; onChange: (v: string) => void; onEnter: (take: boolean) => void; placeholder: string; label: string; autoFocus?: boolean; inputRef?: RefObject<HTMLInputElement | null> }) => (
      <input
        ref={f.inputRef}
        aria-label={f.label}
        value={f.value}
        autoFocus={f.autoFocus}
        spellCheck={false}
        placeholder={f.placeholder}
        onChange={(e) => f.onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); f.onEnter(e.ctrlKey || e.metaKey); }
          else if (e.key === 'Escape') { f.onChange(''); (e.target as HTMLInputElement).blur(); }
        }}
        style={{ ...noDrag, flex: 1, minWidth: 0, background: PANEL, border: `1px solid ${LINE}`, borderRadius: 8, color: INK, font: 'inherit', fontSize: 13, padding: '10px 12px' }}
      />
    );
    // Enter stages the typed reference as a catch; Ctrl/⌘+Enter takes it. Typing never goes live on its own.
    const stageTyped = (take: boolean) => {
      const reference = prompt.trim();
      if (!reference) { if (take) void run({ kind: 'live.take' }); return; }
      say('in', `› ${take ? 'take' : 'stage'} ${reference}`);
      void run(take ? { kind: 'live.take', reference } : { kind: 'scripture.stage', reference }).then(() => setPrompt(''));
    };
    // A song by title lands on the current target (a taught app types it into its own search); the take is a separate press.
    const stageSong = () => {
      const title = songTitle.trim();
      if (!title) return;
      say('in', `› song ${title}`);
      void run({ kind: 'song.stage', title }).then((r) => { if (r?.ok) { setSongTitle(''); setSongOpen(false); } });
    };
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, height: '100vh', padding: '0 10px 10px', background: CANVAS, color: INK, fontFamily: 'var(--font-mono)', fontSize: 12, boxSizing: 'border-box', overflow: 'hidden' }}>
        <header style={{ WebkitAppRegion: 'drag', display: 'flex', alignItems: 'center', gap: 10, padding: '10px 2px 2px', userSelect: 'none' } as CSSProperties}>
          <span style={{ letterSpacing: '0.18em', fontSize: 11, color: ACCENT }}>TRILORAH</span>
          <span role="status" aria-live="polite" style={{ color: snap?.listening ? ACCENT : FAINT, fontSize: 11 }}>{snap?.listening ? '● listening' : '○ not listening'}</span>
          <span style={{ marginLeft: 'auto', color: DIM, fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{onApp ? appName : 'wall'} · {snap?.screen ?? '—'}</span>
          <button
            type="button" aria-label="Close the console" title="Close this window (Trilorah keeps running)" onClick={() => window.close()}
            style={{ ...noDrag, font: 'inherit', fontSize: 14, color: DIM, background: 'transparent', border: `1px solid ${LINE}`, borderRadius: 6, width: 26, height: 22, cursor: 'pointer', lineHeight: 1, padding: 0 }}
          >×</button>
        </header>
        <div style={noDrag}>{screenPicker}</div>

        {teachPanel ?? (
          <>
            {/* What is up, in one line; the catches below say what is staged. */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 2px', fontSize: 11, minHeight: 22 }}>
              <span style={{ letterSpacing: '0.14em', color: liveRef ? ACCENT : FAINT, textTransform: 'uppercase', flexShrink: 0 }}>live{liveRef ? ' ●' : ''}</span>
              <span style={{ color: liveRef ? INK : FAINT, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {liveRef ? `${liveRef}${snap?.live?.version ? ` (${snap.live.version})` : ''}` : 'nothing of ours is up'}
              </span>
              {onApp && (
                <button
                  type="button"
                  aria-pressed={!!snap?.follow}
                  title={`On: spoken references are typed into ${appName} as they are heard (quotes never). Off: nothing is typed there until you take.`}
                  onClick={() => { const on = !snap?.follow; say('in', `› follow ${on ? 'on' : 'off'}`); void run({ kind: 'target.follow', on }); }}
                  style={{
                    ...noDrag, marginLeft: 'auto', flexShrink: 0, font: 'inherit', fontSize: 11, letterSpacing: '0.1em', textTransform: 'uppercase', cursor: 'pointer', padding: '3px 9px', borderRadius: 999,
                    color: snap?.follow ? CANVAS : DIM, background: snap?.follow ? ACCENT : 'transparent', border: `1px solid ${snap?.follow ? ACCENT : LINE}`,
                  }}
                >follow {snap?.follow ? 'on' : 'off'}</button>
              )}
            </div>

            {holding && (
              <div role="status" style={{ fontSize: 11, color: ACCENT, padding: '4px 8px', border: `1px solid ${ACCENT}`, borderRadius: 6, background: 'rgba(228,216,122,0.08)' }}>⏳ {holding}</div>
            )}
            {press('go live', { kind: 'live.take' }, { tone: 'go', title: 'Tap space twice to do this' })}
            <div style={{ display: 'flex', gap: 8 }}>
              {press('clear', { kind: 'live.clear' }, { title: 'Take our verse off (space twice while it is live)' })}
              {press('put back', { kind: 'live.restore' }, { title: 'Bring back what was on before our verse: the song, the slide, the previous reading' })}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              {press('‹ prev', { kind: 'live.previous' })}
              {press('next ›', { kind: 'live.next' })}
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              {field({ inputRef: input, value: prompt, onChange: setPrompt, onEnter: stageTyped, placeholder: 'reference — John 3:16', label: 'Scripture reference to stage' })}
              {small('stage', () => stageTyped(false), 'Stage it as a catch (Enter). Ctrl+Enter takes it.')}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              {songOpen ? (
                <>
                  {field({ value: songTitle, onChange: setSongTitle, onEnter: () => stageSong(), placeholder: 'song title — Amazing Grace', label: 'Song title to stage', autoFocus: true })}
                  {small('stage', stageSong, onApp ? `Type it into ${appName}'s song search` : undefined)}
                  {small('×', () => { setSongOpen(false); setSongTitle(''); }, undefined, 'Close the song box')}
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setSongOpen(true)}
                  title={onApp ? `Stage a song by title in ${appName}` : "Songs for Trilorah's own wall come from the Songs tab"}
                  style={{ ...noDrag, flex: 1, font: 'inherit', fontSize: 13, letterSpacing: '0.1em', textTransform: 'uppercase', cursor: 'pointer', padding: '11px 10px', borderRadius: 8, color: INK, background: PANEL, border: `1px solid ${LINE}` }}
                >♪ song</button>
              )}
            </div>

            {/* The catches, as the main window shows them: search, auto advance, saved, each catch with its own live. */}
            <div style={{ ...noDrag, flex: 1, minHeight: 0, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 8, borderTop: `1px solid ${LINE}`, paddingTop: 8 }}>
              <EngineProvider>
                <ProjectorProvider>
                  <RunProvider>
                    <ScriptureSearch />
                    <ScriptureTools><CatchesPane /></ScriptureTools>
                  </RunProvider>
                </ProjectorProvider>
              </EngineProvider>
            </div>

            {/* The last thing heard, and the last thing that happened. */}
            <div role="log" aria-label="Recent console activity" aria-live="polite" style={{ minHeight: 30, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 2 }}>
              {(partial || heard.length > 0) && <div style={{ color: FAINT, fontSize: 11, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>heard · {partial || heard[heard.length - 1]}</div>}
              {log.slice(-2).map((row) => (
                <div key={row.id} style={{ fontSize: 11, color: row.kind === 'err' ? '#F0A8A0' : row.kind === 'in' ? DIM : FAINT, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{row.text}</div>
              ))}
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div
      onClick={() => input.current?.focus()}
      style={{
        display: 'flex', flexDirection: 'column', gap: 10, height: '100%', minHeight: 0, padding: 14,
        background: CANVAS, borderRadius: 8, color: INK, fontFamily: 'var(--font-mono)', fontSize: 12,
        boxShadow: 'inset 0 0 0 var(--tri-border) rgb(255 255 255 / 0.055)',
      }}
    >
      {/* Status line: the whole state of the service in one row. */}
      <header style={{ display: 'flex', alignItems: 'baseline', gap: 14, flexWrap: 'wrap' }}>
        <span style={{ letterSpacing: '0.18em', fontSize: 11, color: ACCENT }}>TRILORAH CONSOLE</span>
        <span role="status" aria-live="polite" style={{ color: snap?.listening ? ACCENT : FAINT }}>{snap?.listening ? '● listening' : '○ not listening'}</span>
        <span style={{ color: DIM }}>wall · {snap?.screen ?? '—'}</span>
        {snap?.asrStatus && <span style={{ color: FAINT, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 260 }}>{snap.asrStatus}</span>}
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
          {button(snap?.listening ? 'stop' : 'listen', { kind: snap?.listening ? 'listen.stop' : 'listen.start' })}
          {button('go live', { kind: 'live.take' }, 'go')}
          {button('♪ song', { kind: 'song.search' })}
          {button('clear', { kind: 'live.clear' })}
          {wall && button('black', { kind: 'screen.set', state: 'black' })}
          {wall && button('logo', { kind: 'screen.set', state: 'logo' })}
          {wall && button('pop out', { kind: 'console.open' })}
        </span>
      </header>
      {screenPicker}

      {teachPanel ?? (
      <div style={{ display: 'flex', gap: 10, minHeight: 0, flex: 1 }}>
        {/* HEARD: the transcript roll, as the laptop hears it. */}
        <section style={{ background: PANEL, border: `1px solid ${LINE}`, borderRadius: 6, padding: '10px 12px', flex: 1.1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 10, letterSpacing: '0.14em', color: FAINT, textTransform: 'uppercase' }}>heard</div>
          <div style={{ marginTop: 8, flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 4 }}>
            {heard.length === 0 && !partial && <div style={{ color: FAINT, fontSize: 11 }}>what is said shows here once listening starts</div>}
            {heard.slice(-8).map((line, i, all) => (
              <div key={`${i}-${line.slice(0, 10)}`} style={{ color: INK, opacity: 0.3 + ((i + 1) / all.length) * 0.7, fontSize: 12, lineHeight: 1.45 }}>{line}</div>
            ))}
            {partial && <div style={{ color: DIM, fontStyle: 'italic', fontSize: 12 }}>{partial}</div>}
          </div>
        </section>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 1, minWidth: 0 }}>
          {pane('preview', snap?.preview ?? null, false)}
          {pane('live', snap?.live ?? null, true)}
          {/* The command log: what was asked and what actually happened. */}
          <section role="log" aria-label="Command log" aria-live="polite" style={{ background: PANEL, border: `1px solid ${LINE}`, borderRadius: 6, padding: '10px 12px', flex: 1, minHeight: 72, overflowY: 'auto' }}>
            {log.length === 0 && <div style={{ color: FAINT, fontSize: 11 }}>type help for the few words this prompt knows</div>}
            {log.map((row) => (
              <div key={row.id} style={{ fontSize: 11, lineHeight: 1.6, color: row.kind === 'err' ? '#F0A8A0' : row.kind === 'in' ? DIM : row.kind === 'note' ? FAINT : INK }}>{row.text}</div>
            ))}
            <div ref={logEnd} />
          </section>
        </div>
      </div>
      )}

      {/* The prompt. Enter stages; Ctrl/⌘Enter takes. */}
      <footer style={{ display: 'flex', alignItems: 'center', gap: 8, background: PANEL, border: `1px solid ${LINE}`, borderRadius: 6, padding: '8px 12px' }}>
        <span style={{ color: ACCENT }}>›</span>
        <input
          ref={input}
          className="trilorah-console-prompt"
          aria-label="Command or scripture reference"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={onKey}
          placeholder={wall ? 'a reference stages it — "take" puts it on the wall' : 'a reference stages it — "take" sends it to your app'}
          spellCheck={false}
          style={{ flex: 1, background: 'transparent', border: 'none', color: INK, font: 'inherit', fontSize: 13 }}
        />
        <span style={{ color: FAINT, fontSize: 10 }}>Ctrl/⌘⏎ go live</span>
      </footer>
    </div>
  );
}
