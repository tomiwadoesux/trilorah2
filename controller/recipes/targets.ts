import type { ControlHost } from '../../electron/control/dispatcher'
import type { ControlTarget } from '../../shared/control/schema'
import { recipeHost } from './host'
import { verify, type HealedStep, type Inspector } from './runner'
import type { LoadedRecipe } from './store'
import { detailForRecipe, type VerifyDetail } from './report'

/**
 * One host that can point at Trilorah's own wall or at any taught app, and
 * switch between them with target.set. Everything the current target does
 * not cover (listening, the screen states) always goes to Trilorah's own
 * host, because that is where the microphone and the mic capture live.
 *
 * Switching to an app runs its verification straight away - every taught
 * control looked up, nothing pressed - and the target list carries the
 * answer, so a console or the CLI can show "EasyWorship ✓" or "EasyWorship:
 * 1 control not found" before anyone leans on it.
 */
/**
 * An app that volunteers its functions (door 1: ProPresenter's API, later OBS,
 * vMix): a host of its own, no recipe, no inspector. It appears under
 * **screen** beside the taught apps and is verified the same way when chosen.
 */
export interface DirectTarget {
  /** How commands name it: app:<name>. */
  id: string
  name: string
  host: () => ControlHost
  /** Look without acting; the broken list is in the operator's words. */
  verify: () => Promise<{ ok: boolean; broken: string[] }>
}

export interface SwitchableOptions {
  own: ControlHost
  /** The usable recipes, one per app; given what version of each app (by id) is running, where known. */
  recipes: (appVersions?: Record<string, string>) => LoadedRecipe[]
  /** Apps reached through their own API rather than a recipe; default none. */
  direct?: () => DirectTarget[]
  /** Null when this computer has no inspector for its platform. */
  inspector: Inspector | null
  onProblem?: (target: string, ability: string, problem: string) => void
  onDid?: (target: string, ability: string, ms: number) => void
  /** Trilorah's own words for a reference, typed into the app instead of the preacher's or operator's (see recipeHost). */
  words?: (reference: string, version?: string) => string | null
  /** Called when a verification finishes, so a client can refresh what it shows. */
  onVerified?: (target: string, ok: boolean, broken: string[], detail: VerifyDetail) => void
  /** An ability is held because the app has a window open over itself (see recipeHost). */
  onHeld?: (target: string, ability: string, window: string, waiting: boolean) => void
  /** The app's own window (its About box) was in the way and was asked to close; `closed` false when it would not. */
  onClosed?: (target: string, ability: string, window: string, closed: boolean) => void
  /** A step worked only without one of its cues, during a service (see recipeHost); sound-check heals ride in onVerified's detail. */
  onHealed?: (target: string, ability: string, healed: HealedStep[]) => void
  /** Whether Trilorah's own wall is offered in the target list (true unless said). Listen has no wall to offer; its own host still listens. */
  listOwn?: boolean
}

export const OWN_TARGET = 'trilorah'

export function switchableHost(opts: SwitchableOptions): ControlHost {
  let currentId = OWN_TARGET
  let current: ControlHost = opts.own
  const verified = new Map<string, boolean>()

  const own = opts.own
  /*
   * What version of each app is running, by the app's id (exe name, bundle id),
   * learned from the inspector's `apps` and remembered for the session. The
   * catalogue may carry one recipe per version range; this is what picks it.
   * Learned in the background: listing the targets asks, choosing one asks,
   * and a choice made before the answer is re-made when it lands.
   */
  const versions: Record<string, string> = {}
  /** The apps the inspector last saw open, by id — so a picker can show which taught apps are actually running. */
  let running: Set<string> | null = null
  let lastLearned = 0
  let learning: Promise<void> | null = null
  const learnVersions = (): Promise<void> => {
    if (!opts.inspector) return Promise.resolve()
    if (learning) return learning
    if (Date.now() - lastLearned < 30_000) return Promise.resolve()
    const inspector = opts.inspector
    learning = inspector.run(['apps'], { background: true }).then((r) => {
      const apps = Array.isArray(r.apps) ? (r.apps as Array<Record<string, unknown>>) : []
      const seen = new Set<string>()
      for (const a of apps) {
        const id = typeof a.exe === 'string' && a.exe ? a.exe : typeof a.bundle === 'string' ? a.bundle : ''
        if (!id) continue
        seen.add(id.toLowerCase())
        if (typeof a.version === 'string' && a.version) versions[id] = a.version
      }
      if (r.ok) running = seen
      lastLearned = Date.now()
    }).catch(() => undefined).finally(() => { learning = null })
    return learning
  }
  const recipes = () => opts.recipes(versions)
  const find = (id: string) => recipes().find((r) => r.id === id || r.recipe.app.name.toLowerCase() === id.toLowerCase())
  const direct = () => opts.direct?.() ?? []
  const findDirect = (id: string) => direct().find((d) => d.id === id || d.name.toLowerCase() === id.toLowerCase())

  return {
    listening: () => own.listening(),
    startListening: (device) => own.startListening(device),
    stopListening: () => own.stopListening(),
    stageScripture: (reference, version) => current.stageScripture(reference, version),
    take: (via) => current.take(via),
    clearLive: () => current.clearLive(),
    next: () => current.next(),
    previous: () => current.previous(),
    // A ternary, not ??: the app host answers null when it did it.
    restore: () => (current.restore ? current.restore() : 'this screen cannot put back what was on before'),
    setScreen: (state) => own.setScreen(state),
    toggleScreen: (state) => own.toggleScreen(state),
    screen: () => own.screen(),
    preview: () => current.preview(),
    live: () => current.live(),
    openConsole: () => own.openConsole(),
    // Words by text go to the brain, whichever screen the commands move.
    hear: (text, final) => own.hear?.(text, final),
    // Searching is listening — the brain's. Staging the found song is the target's.
    searchSongs: (words) => own.searchSongs?.(words) ?? { heard: words ?? '', matches: [] },
    stageSong: (title) => current.stageSong?.(title) ?? { error: 'this screen cannot stage songs by command' },

    targets: (): ControlTarget[] => {
      const seen = new Set<string>()
      const out: ControlTarget[] = opts.listOwn === false ? [] : [{ id: OWN_TARGET, name: 'Trilorah' }]
      // An app's own API first: when ProPresenter answers, its recipe (if a church taught one) is the fallback, not the list entry.
      for (const d of direct()) {
        seen.add(d.id)
        out.push({ id: d.id, name: d.name, ...(verified.has(d.id) ? { verified: verified.get(d.id)! } : {}) })
      }
      void learnVersions()
      for (const r of recipes()) {
        if (seen.has(r.id)) continue
        const version = versions[r.recipe.app.id]
        out.push({
          id: r.id, name: r.recipe.app.name,
          ...(verified.has(r.id) ? { verified: verified.get(r.id)! } : {}),
          ...(version ? { version } : {}),
          ...(running ? { running: running.has(r.recipe.app.id.toLowerCase()) } : {}),
        })
      }
      return out
    },
    target: () => currentId,
    setTarget: (id) => {
      if (id === OWN_TARGET || id.toLowerCase() === 'trilorah') {
        currentId = OWN_TARGET
        current = own
        return null
      }
      const api = findDirect(id)
      if (api) {
        currentId = api.id
        current = api.host()
        void api.verify().then((report) => {
          verified.set(api.id, report.ok)
          opts.onVerified?.(api.id, report.ok, report.broken, { app: { id: api.id.replace(/^app:/, ''), name: api.name }, broken: report.broken.map((problem) => ({ ability: 'api', problem })) })
        }).catch(() => { verified.set(api.id, false) })
        return null
      }
      const loaded = find(id)
      if (!loaded) return `no taught app called "${id}" — trilorah target lists them`
      if (!opts.inspector) return `this computer has no inspector for ${loaded.recipe.platform} apps`
      const inspector = opts.inspector
      currentId = loaded.id
      hostRecipe(loaded, inspector)
      // The version may not be known yet: once it is, a recipe written for it beats the one chosen now.
      void learnVersions().then(() => {
        if (currentId !== loaded.id) return
        const better = find(id)
        if (better && better.file !== loaded.file) hostRecipe(better, inspector)
      })
      return null
    },
  }

  function hostRecipe(loaded: LoadedRecipe, inspector: Inspector) {
    // The service comes first: while the host is performing an ability, verification's
    // looks wait, so a verse on its way to the screen never queues behind a check.
    let busy = false
    const idleWaiters: (() => void)[] = []
    const whenIdle = () => (busy ? new Promise<void>((resolve) => idleWaiters.push(resolve)) : Promise.resolve())
    current = recipeHost({
      recipe: loaded.recipe,
      inspector,
      own,
      onProblem: (ability, problem) => opts.onProblem?.(loaded.id, ability, problem),
      onDid: (ability, ms) => opts.onDid?.(loaded.id, ability, ms),
      onHeld: (ability, window, waiting) => opts.onHeld?.(loaded.id, ability, window, waiting),
      onClosed: (ability, window, closed) => opts.onClosed?.(loaded.id, ability, window, closed),
      onHealed: (ability, healed) => opts.onHealed?.(loaded.id, ability, healed),
      words: opts.words,
      onBusy: (b) => { busy = b; if (!b) for (const wake of idleWaiters.splice(0)) wake() },
    })
    const patient: Inspector = { run: (args, o) => whenIdle().then(() => inspector.run(args, { ...o, background: true })) }
    // Verify straight away, without pressing; the list shows the answer when it lands.
    void verify(loaded.recipe, patient).then((report) => {
      verified.set(loaded.id, report.ok)
      const broken = report.broken.map((b) => ({ ability: b.ability, ...(b.label ? { label: b.label } : {}), problem: b.problem ?? 'did not resolve' }))
      const detail = detailForRecipe(loaded, versions[loaded.recipe.app.id], broken)
      if (report.healed.length) detail.healed = report.healed.map((h) => ({ ability: h.ability, ...(h.label ? { label: h.label } : {}), dropped: h.dropped, using: h.using }))
      opts.onVerified?.(loaded.id, report.ok, report.broken.map((b) => `${b.ability}: ${b.label ?? 'step ' + b.index} — ${b.problem}`), detail)
    }).catch(() => { verified.set(loaded.id, false) })
  }
}
