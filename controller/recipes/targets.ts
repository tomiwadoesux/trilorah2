import type { ControlHost } from '../../electron/control/dispatcher'
import type { ControlTarget } from '../../shared/control/schema'
import { recipeHost } from './host'
import { verify, type Inspector } from './runner'
import type { LoadedRecipe } from './store'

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
  recipes: () => LoadedRecipe[]
  /** Apps reached through their own API rather than a recipe; default none. */
  direct?: () => DirectTarget[]
  /** Null when this computer has no inspector for its platform. */
  inspector: Inspector | null
  onProblem?: (target: string, ability: string, problem: string) => void
  onDid?: (target: string, ability: string, ms: number) => void
  onChange?: () => void
  /** Trilorah's own words for a reference, typed into the app instead of the preacher's or operator's (see recipeHost). */
  words?: (reference: string, version?: string) => string | null
  /** Called when a verification finishes, so a client can refresh what it shows. */
  onVerified?: (target: string, ok: boolean, broken: string[]) => void
  /** An ability is held because the app has a window open over itself (see recipeHost). */
  onHeld?: (target: string, ability: string, window: string, waiting: boolean) => void
}

export const OWN_TARGET = 'trilorah'

export function switchableHost(opts: SwitchableOptions): ControlHost {
  let currentId = OWN_TARGET
  let current: ControlHost = opts.own
  const verified = new Map<string, boolean>()

  const own = opts.own
  const find = (id: string) => opts.recipes().find((r) => r.id === id || r.recipe.app.name.toLowerCase() === id.toLowerCase())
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
    addSong: (title, slides) => current.addSong?.(title, slides) ?? { error: currentId === OWN_TARGET ? "Trilorah's own wall has the song already — point the screen at an app to add it there" : 'this screen cannot take a new song by command' },

    targets: (): ControlTarget[] => {
      const seen = new Set<string>()
      const out: ControlTarget[] = [{ id: OWN_TARGET, name: 'Trilorah' }]
      // An app's own API first: when ProPresenter answers, its recipe (if a church taught one) is the fallback, not the list entry.
      for (const d of direct()) {
        seen.add(d.id)
        out.push({ id: d.id, name: d.name, ...(verified.has(d.id) ? { verified: verified.get(d.id)! } : {}) })
      }
      for (const r of opts.recipes()) {
        if (seen.has(r.id)) continue
        out.push({ id: r.id, name: r.recipe.app.name, ...(verified.has(r.id) ? { verified: verified.get(r.id)! } : {}) })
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
          opts.onVerified?.(api.id, report.ok, report.broken)
        }).catch(() => { verified.set(api.id, false) })
        return null
      }
      const loaded = find(id)
      if (!loaded) return `no taught app called "${id}" — trilorah target lists them`
      if (!opts.inspector) return `this computer has no inspector for ${loaded.recipe.platform} apps`
      const inspector = opts.inspector
      currentId = loaded.id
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
        words: opts.words,
        onBusy: (b) => {
          busy = b
          if (!b) {
            for (const wake of idleWaiters.splice(0)) wake()
            opts.onChange?.()
          }
        },
      })
      const patient: Inspector = { run: (args, o) => whenIdle().then(() => inspector.run(args, { ...o, background: true })) }
      // Verify straight away, without pressing; the list shows the answer when it lands.
      void verify(loaded.recipe, patient).then((report) => {
        verified.set(loaded.id, report.ok)
        opts.onVerified?.(loaded.id, report.ok, report.broken.map((b) => `${b.ability}: ${b.label ?? 'step ' + b.index} — ${b.problem}`))
      }).catch(() => { verified.set(loaded.id, false) })
      return null
    },
  }
}
