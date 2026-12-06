import type { ControlHost, TakeOutcome } from '../../electron/control/dispatcher'
import type { ControlVerse } from '../../shared/control/schema'
import { perform, type HealedStep, type Inspector } from './runner'
import type { Ability, Recipe } from './schema'

/**
 * A recipe as a ControlHost: the bridge that lets the same commands the CLI,
 * the console and the remotes already send - stage, take, clear, next,
 * previous - land in someone else's presentation software instead of
 * Trilorah's own wall.
 *
 * Only the five abilities are forwarded. Listening and the mic stay
 * Trilorah's: the brain still hears the sermon; the recipe only moves the
 * other app's screen. And the owner's rule survives the border untouched:
 * nothing here runs by itself - a detection stages in Trilorah and waits, and
 * only a press (CLI, console, remote) sends `live.take` here.
 *
 * Honesty: the foreign app never tells us what text it put up, so a result
 * carries the reference as asked, marked with the app's name as its version.
 * A failed step fails the command with the step's words ("the go-live button
 * is disabled right now"), never a quiet success.
 */
export interface RecipeHostOptions {
  recipe: Recipe
  inspector: Inspector
  /** Trilorah's own host: everything a recipe does not cover (listening, screen) goes here. */
  own: ControlHost
  /** What happens when a step fails, for a notice; the command still fails. */
  onProblem?: (ability: string, problem: string) => void
  /** What an ability took when it worked, for a log line: the time the room feels. */
  onDid?: (ability: string, ms: number) => void
  /** A step worked only without one of its cues (runner.ts healing): the recipe wants re-teaching before the next cue goes. */
  onHealed?: (ability: string, healed: HealedStep[]) => void
  /**
   * The reference in Trilorah's own words - "Psalms 23:1" for a typed "Psalm 23:1",
   * "John 3:16-17" for a range - or null when Trilorah's Bible has no such passage. The
   * app's search box gets the canonical words: MediaShout's offers "Psalms" as a
   * completion for "Psalm" and spends the Enter on accepting it, searching nothing.
   */
  words?: (reference: string, version?: string) => string | null
  /** True while an ability is being performed in the app, false when the line is empty again: verification yields to it. */
  onBusy?: (busy: boolean) => void
  /**
   * The app has a window open over itself (Edit Song, Options) and the ability is being
   * held for it to close: `waiting` true when the hold begins, false when it ends -
   * done, or given up. Nothing of Trilorah's ever presses anything in that window.
   */
  onHeld?: (ability: string, window: string, waiting: boolean) => void
  /**
   * A window the recipe says the app opens by itself (app.mayClose: its About box at
   * start-up) was in the way and Trilorah asked it to close; `closed` false when the
   * inspector could not, and the ability is then held for it like any other window.
   */
  onClosed?: (ability: string, window: string, closed: boolean) => void
  /** How long a held ability waits for the window to close before it is dropped (45 s unless said: the owner's choice, 2026-11-28). */
  holdMs?: number
  /** How often the held ability is tried again (2 s unless said). */
  holdPollMs?: number
}

export function recipeHost(opts: RecipeHostOptions): ControlHost {
  const { recipe, inspector, own } = opts
  let staged: ControlVerse | null = null
  let live: ControlVerse | null = null
  // Trilorah pressed a Clear that stays on (recipe.clearStaysOn): the next show must lift it.
  let cleared = false
  const asVerse = (reference: string): ControlVerse => ({ book: reference, chapter: 0, verse: 0, version: recipe.app.name, text: '' })

  // One ability at a time. The inspector is a process per step, so two
  // abilities started together would take turns step by step - the take's
  // "go live" landing between a search's typing and its Enter. Everything the
  // host is asked to do joins one line and runs in the order it was asked.
  let line: Promise<unknown> = Promise.resolve()
  let queued = 0
  const after = <T>(work: () => Promise<T>): Promise<T> => {
    if (queued++ === 0) opts.onBusy?.(true)
    const done = async () => { try { return await work() } finally { if (--queued === 0) opts.onBusy?.(false) } }
    const next = line.then(done, done)
    line = next.catch(() => undefined)
    return next
  }

  /** Runs one ability; returns its problem, if any, having told whoever listens. */
  async function run(ability: Ability, vars: { query?: string } = {}): Promise<string | null> {
    const started = Date.now()
    const giveUpAt = started + (opts.holdMs ?? 45_000)
    let held: string | null = null
    const closed = new Set<string>()
    const mayClose = (window: string) => (recipe.app.mayClose ?? []).some((title) => title.toLowerCase() === window.toLowerCase())
    for (;;) {
      const result = await perform(recipe, ability, inspector, vars)
      if (result.healed?.length) opts.onHealed?.(ability, result.healed)
      if (result.ok) {
        if (held) opts.onHeld?.(ability, held, false)
        opts.onDid?.(ability, Date.now() - started)
        return null
      }
      const failed = result.failed
      // A window is open over the app - the operator is in it. The ability is held, not
      // pressed into that window, and tried again when the window has gone; within the
      // grace the close is enough for the verse to go in.
      if (failed?.busy && Date.now() < giveUpAt) {
        const window = failed.window ?? 'a window'
        // Unless it is one the app opened by itself (its About box at start-up, named in the
        // recipe): nobody is working in that one, so it is asked to close, once, and the
        // step tried again at once. If it will not go, it is waited for like any other.
        if (failed.window && mayClose(failed.window) && !closed.has(failed.window)) {
          closed.add(failed.window)
          const answer = await inspector.run(['close', recipe.app.id, '--window', failed.window])
          opts.onClosed?.(ability, failed.window, answer.ok)
          continue
        }
        if (held !== window) { held = window; opts.onHeld?.(ability, window, true) }
        await new Promise((resolve) => setTimeout(resolve, opts.holdPollMs ?? 2000))
        continue
      }
      if (held) opts.onHeld?.(ability, held, false)
      const problem = failed?.busy
        ? `${recipe.app.name} still had "${failed.window ?? 'a window'}" open after ${Math.round((Date.now() - started) / 1000)} s, so the ${ability} was dropped`
        : (failed?.problem ?? `${recipe.app.name} did not ${ability}`)
      opts.onProblem?.(ability, problem)
      return problem
    }
  }

  // A search is slow in a clicked app (a panel, typing, Enter), and the
  // preacher moves on: when a newer reference is staged before an older one's
  // search has started, the older search is skipped - only what is staged
  // now is worth typing. A search already under way finishes.
  let searchFor: ControlVerse | null = null
  const search = (ability: 'findVerse' | 'findSong', what: ControlVerse) => {
    searchFor = what
    void after(async () => {
      if (searchFor !== what) return
      const problem = await run(ability, { query: what.book })
      if (problem && staged === what) staged = null
    })
  }

  // The inspector is a process, so every ability is async work. A take answers
  // when the app has shown the verse (the dispatcher's contract is "what
  // actually happened"; a take that said "live" 2.5 s early misled the owner's
  // rehearsal, 2026-12-06). The rest kick off their work and answer with what
  // was asked, a failure surfacing through onProblem (a notice) and the next
  // snapshot.
  return {
    listening: () => own.listening(),
    startListening: (device) => own.startListening(device),
    stopListening: () => own.stopListening(),
    stageScripture: (reference, version) => {
      if (!recipe.abilities.findVerse) {
        opts.onProblem?.('findVerse', `${recipe.app.name} was never taught where verses are searched — re-teach it`)
        return null
      }
      staged = asVerse(opts.words?.(reference, version) ?? reference)
      search('findVerse', staged)
      return staged
    },
    take: () => {
      if (!staged) return null
      const taking = staged
      return after(async (): Promise<TakeOutcome> => {
        // Its search failed meanwhile: nothing of ours is selected to show.
        if (staged === null) return { error: `${recipe.app.name} could not find ${taking.book}, so there was nothing of ours to show` }
        const problem = await run('show')
        if (problem) return { error: problem }
        live = taking
        // After the show, not before: lifting Clear first would flash the old slide.
        if (cleared && !(await run('clear'))) cleared = false
        return taking
      })
    },
    stageSong: (title) => {
      // Never the verse box as a stand-in: a song title typed into a scripture
      // search is the kind of wrong-screen moment teaching exists to prevent.
      if (!recipe.abilities.findSong) return { error: `${recipe.app.name} was never taught where songs are searched — re-teach it and answer the song question` }
      staged = asVerse(title)
      search('findSong', staged)
      return { staged }
    },
    clearLive: () => {
      void after(async () => {
        // Already cleared by us and the switch is still on: a second press would bring the slide back.
        if (cleared) { live = null; return }
        if (await run('clear')) return
        live = null
        if (recipe.clearStaysOn) cleared = true
      })
    },
    next: () => { void after(() => run('next')) },
    previous: () => { void after(() => run('previous')) },
    // Put back what was on before Trilorah's verse. What that is, the app knows and Trilorah
    // does not, so afterwards nothing of ours counts as live.
    restore: () => {
      if (!recipe.abilities.restore) return `${recipe.app.name} was not taught how to put back what was on before`
      void after(async () => { if (!(await run('restore'))) live = null })
      return null
    },
    setScreen: (state) => own.setScreen(state),
    toggleScreen: (state) => own.toggleScreen(state),
    screen: () => own.screen(),
    preview: () => staged,
    live: () => live,
    openConsole: () => own.openConsole(),
  }
}
