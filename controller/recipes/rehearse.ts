import { perform, verify, type HealedStep, type Inspector, type StepOutcome } from './runner'
import type { Ability, Recipe } from './schema'

/**
 * The standard rehearsal: the same run against every app, timed, so a recipe
 * is proven before it enters the catalogue and a church can prove its own at
 * sound check. Verify first (nothing pressed), then the abilities in service
 * order — find a verse (a short range, so next has a slide to go to), go live, next,
 * previous, clear — each timed from the
 * command to the inspector's answer. The first failure stops the run: half a
 * sequence in someone else's software is worse than none.
 */
export const STANDARD_RUN: Ability[] = ['findVerse', 'show', 'next', 'previous', 'clear']

export interface RehearsalStep {
  ability: Ability
  /** 'skipped' when the recipe never learned it; the run goes on. */
  outcome: 'ok' | 'failed' | 'skipped'
  ms: number
  failed?: StepOutcome
  healed?: HealedStep[]
}

export interface Rehearsal {
  app: string
  ok: boolean
  verify: { ok: boolean; checked: number; broken: StepOutcome[]; healed: HealedStep[] }
  steps: RehearsalStep[]
}

export interface RehearseOptions {
  abilities?: Ability[]
  reference?: string
  /** Milliseconds to let the app settle between abilities (1500 unless said). */
  pauseMs?: number
  /** How long to wait for a window the app has open over itself (an About box, a dialog) before giving up: 20 s unless said. */
  holdMs?: number
  say?: (line: string) => void
  now?: () => number
  sleep?: (ms: number) => Promise<void>
}

export async function rehearse(recipe: Recipe, inspect: Inspector, opts: RehearseOptions = {}): Promise<Rehearsal> {
  const now = opts.now ?? Date.now
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  const say = opts.say ?? (() => undefined)
  const abilities = opts.abilities ?? STANDARD_RUN
  // A short range, not one verse: a single verse is one slide, and next would rightly be grey.
  const reference = opts.reference ?? 'John 3:16-18'

  say(`Checking every taught control in ${recipe.app.name}, without pressing…`)
  const report = await verify(recipe, inspect)
  for (const b of report.broken) say(`  ✗ ${b.ability}: ${b.label ?? 'step ' + b.index} — ${b.problem}`)
  for (const h of report.healed) say(`  🩹 ${h.ability}: ${h.label ?? 'step ' + h.index} found without its ${h.dropped}`)
  say(report.ok ? `  ✓ all ${report.checked} controls found` : `  ${report.broken.length} of ${report.checked} did not resolve`)

  const steps: RehearsalStep[] = []
  let ok = report.ok
  for (const ability of abilities) {
    if (!recipe.abilities[ability]) { steps.push({ ability, outcome: 'skipped', ms: 0 }); say(`  – ${ability}: not taught`); continue }
    const started = now()
    const vars = ability === 'findVerse' ? { query: reference, reference } : {}
    let result = await perform(recipe, ability, inspect, vars)
    // A window over the app (an About box at start-up, a dialog): wait for it the way the
    // service host does, telling the operator what is in the way, rather than fail at once.
    let told: string | null = null
    while (!result.ok && result.failed?.busy && now() - started < (opts.holdMs ?? 20_000)) {
      const window = result.failed.window ?? 'a window'
      if (told !== window) { told = window; say(`  ⏳ waiting for ${recipe.app.name}'s "${window}" window to close…`) }
      await sleep(2000)
      result = await perform(recipe, ability, inspect, vars)
    }
    const ms = now() - started
    if (result.ok) {
      steps.push({ ability, outcome: 'ok', ms, ...(result.healed ? { healed: result.healed } : {}) })
      say(`  ✓ ${ability} ${(ms / 1000).toFixed(1)} s${result.healed?.length ? ` (healed: ${result.healed.map((h) => `${h.label ?? 'step ' + h.index} without its ${h.dropped}`).join('; ')})` : ''}`)
    } else {
      steps.push({ ability, outcome: 'failed', ms, failed: result.failed, ...(result.healed ? { healed: result.healed } : {}) })
      say(`  ✗ ${ability} after ${(ms / 1000).toFixed(1)} s — ${result.failed?.label ? `${result.failed.label}: ` : ''}${result.failed?.problem ?? 'did not work'}`)
      ok = false
      break
    }
    if (opts.pauseMs !== 0) await sleep(opts.pauseMs ?? 1500)
  }
  return { app: recipe.app.name, ok, verify: report, steps }
}

/** One line per rehearsal, for the README's rehearsal log: "EasyWorship 7.4.2.12 · findVerse 1.6 s · show 0.2 s · …". */
export function summarise(r: Rehearsal, version?: string): string {
  const parts = r.steps.map((s) => s.outcome === 'skipped' ? `${s.ability} —` : s.outcome === 'ok' ? `${s.ability} ${(s.ms / 1000).toFixed(1)} s` : `${s.ability} ✗`)
  return `${r.app}${version ? ` ${version}` : ''} · ${r.ok ? 'passed' : 'failed'} · ${parts.join(' · ')}`
}
