import { selectorWords, type Ability, type ControlCues, type Recipe, type RecipeStep } from './schema'

/**
 * Runs recipes through the platform inspector (controller/macos/inspect.swift,
 * later its Windows twin). Two jobs:
 *
 * verify — before a service, look every step's control up WITHOUT acting and
 *   name the steps that no longer resolve to exactly one control. Those are
 *   the ones to re-teach; everything else is green.
 * perform — on Sunday, do one ability's steps in order. The first step that
 *   fails stops the rest: half a sequence in someone else's software is worse
 *   than none, and the result says exactly which step and why.
 *
 * The inspector is injected, so this unit-tests without a desktop.
 */

export interface InspectResult {
  ok: boolean
  error?: string
  count?: number
  [key: string]: unknown
}

export interface Inspector {
  /**
   * One call to the platform tool. `background` marks a look that can wait - a
   * verification's finds - so that a press or a type for the service goes ahead
   * of it when the tool answers one request at a time.
   */
  run(args: string[], opts?: { background?: boolean }): Promise<InspectResult>
}

export interface StepOutcome {
  ability: Ability
  index: number
  ok: boolean
  /** The operator's words for the control, when the recipe has them. */
  label?: string
  problem?: string
  /** The app has a window open over itself (a dialog the operator is in); the step was not tried. */
  busy?: boolean
  /** That window's title, when the inspector could read it. */
  window?: string
}

/**
 * A step whose full set of cues no longer finds its control, but whose other
 * cues still agree on exactly one: the step worked, and the cue that went
 * stale is named so the recipe can be re-taught before the next one goes.
 */
export interface HealedStep {
  ability: Ability
  index: number
  label?: string
  /** The cue that no longer matched: "path" (the tree changed), "name" (renamed), "id", "class". */
  dropped: string
  /** The selector words that found the control without it. */
  using: string[]
}

export interface VerifyReport {
  ok: boolean
  checked: number
  broken: StepOutcome[]
  /** Steps that resolved only without one of their cues; sound, but on borrowed time. */
  healed: HealedStep[]
}

export interface PerformResult {
  ok: boolean
  ability: Ability
  done: number
  failed?: StepOutcome
  healed?: HealedStep[]
}

/** What a type step types: the operator's words stand in for the moment's values. */
export function fillText(text: string, vars: { query?: string; reference?: string }): string {
  return text.replace(/\$query/g, vars.query ?? '').replace(/\$reference/g, vars.reference ?? '')
}

function aims(step: RecipeStep): boolean {
  return step.action.do === 'press' || step.action.do === 'type'
}

/*
 * Healing. A step keeps several cues that each point at its control: the tree
 * path, the name, the id, the window class (inside its pane). An app update
 * usually moves one of them — the path when a panel gains a row, the name
 * when a button is reworded — and leaves the rest. So when all the cues
 * together find nothing, each is dropped in turn, brittlest first, and the
 * control is taken when the cues that remain still find exactly ONE. One
 * match is the safety: two candidates, or none, and the step stays broken.
 * The dropped cue is reported so the recipe is re-taught before the next
 * cue goes too.
 */
const HEALABLE = ['path', 'name', 'id', 'class'] as const

function alternatives(step: RecipeStep): Array<{ cues: ControlCues; dropped: string }> {
  const have = HEALABLE.filter((k) => step[k])
  if (have.length < 2) return []
  return have.map((dropped) => {
    const cues: ControlCues = { ...step }
    delete cues[dropped]
    if (dropped === 'class') delete cues.within
    return { cues, dropped }
  }).filter(({ cues }) => cues.path || cues.name || cues.id || (cues.class && cues.within))
}

type Resolved = { step: RecipeStep; healed?: { dropped: string; using: string[] } } | { problem: string }

async function heal(step: RecipeStep, recipe: Recipe, inspect: Inspector, background: boolean): Promise<Resolved | null> {
  for (const { cues, dropped } of alternatives(step)) {
    const using = selectorWords(cues)
    const r = await inspect.run(['find', recipe.app.id, ...using], { background })
    if (r.ok && r.count === 1) return { step: { ...cues, action: step.action, ...(step.enroute ? { enroute: true } : {}) } as RecipeStep, healed: { dropped, using } }
  }
  return null
}

async function resolve(step: RecipeStep, recipe: Recipe, inspect: Inspector, background = false): Promise<Resolved> {
  const r = await inspect.run(['find', recipe.app.id, ...selectorWords(step)], { background })
  if (!r.ok) return { problem: r.error ?? 'the inspector could not look' }
  if (r.count === 1) return { step }
  if ((r.count ?? 0) > 1) return { problem: `${r.count} controls match — the recipe needs more cues` }
  return (await heal(step, recipe, inspect, background)) ?? { problem: 'no control matches any more' }
}

async function lookUp(step: RecipeStep, recipe: Recipe, inspect: Inspector, background = false): Promise<string | null> {
  if (aims(step)) {
    const r = await resolve(step, recipe, inspect, background)
    return 'problem' in r ? r.problem : null
  }
  if (step.action.do === 'menu') {
    const last = step.action.path.split('>').pop()?.trim() ?? ''
    const r = await inspect.run(['find', recipe.app.id, 'role:AXMenuItem', `name:${last}`], { background })
    if (!r.ok) return r.error ?? 'the inspector could not look'
    if (r.count === 0) return `no menu item called "${last}" any more`
    return null
  }
  return null
}

/**
 * Verification with a trail is two honest looks, not one: the target may
 * legitimately be hidden behind the panel the enroute clicks open, so the
 * ability is sound when EITHER the target resolves now OR the first enroute
 * step does (the door to it is still there). Only when both are gone is it
 * broken. Enroute steps past the first cannot be checked without pressing,
 * which verify never does.
 */
export async function verify(recipe: Recipe, inspect: Inspector): Promise<VerifyReport> {
  const broken: StepOutcome[] = []
  const healed: HealedStep[] = []
  let checked = 0
  // One look, with healing: null when sound, the words when not, and a note when it healed.
  const look = async (ability: Ability, index: number, step: RecipeStep): Promise<string | null> => {
    if (!aims(step)) return lookUp(step, recipe, inspect, true)
    const r = await resolve(step, recipe, inspect, true)
    if ('problem' in r) return r.problem
    if (r.healed) healed.push({ ability, index, label: step.label, ...r.healed })
    return null
  }
  for (const [ability, steps] of Object.entries(recipe.abilities) as [Ability, RecipeStep[]][]) {
    // A put-back control exists only after a take (EasyWorship's Go Back appears once
    // something went live from its library): nothing to look for at sound check.
    if (ability === 'restore') continue
    const enroute = steps.filter((s) => s.enroute)
    if (enroute.length === 0) {
      for (const [index, step] of steps.entries()) {
        checked++
        const problem = await look(ability, index, step)
        if (problem) broken.push({ ability, index, ok: false, label: step.label, problem })
      }
      continue
    }
    const target = steps[steps.length - 1]
    checked++
    const targetProblem = await look(ability, steps.length - 1, target)
    if (!targetProblem) continue
    checked++
    const doorProblem = await look(ability, steps.indexOf(enroute[0]), enroute[0])
    if (doorProblem) {
      broken.push({ ability, index: steps.length - 1, ok: false, label: target.label, problem: `${targetProblem}; and the way there is gone too (${enroute[0].label ?? 'its first click'}: ${doorProblem})` })
    }
  }
  return { ok: broken.length === 0, checked, broken, healed }
}

type Refusal = { problem: string; busy?: boolean; window?: string }

/** A failed inspector answer as a refusal: the words, and whether a dialog is what stopped it. */
function refused(r: { ok: boolean; error?: string; busy?: unknown; window?: unknown }, fallback: string): Refusal {
  return {
    problem: r.error ?? fallback,
    ...(r.busy === true ? { busy: true, ...(typeof r.window === 'string' ? { window: r.window } : {}) } : {}),
  }
}

async function act(step: RecipeStep, recipe: Recipe, inspect: Inspector, vars: { query?: string; reference?: string }): Promise<Refusal | null> {
  const app = recipe.app.id
  switch (step.action.do) {
    case 'press': {
      const args = ['press', app, ...selectorWords(step)]
      if (step.action.at) args.push('--at', step.action.at)
      if (step.action.via) args.push('--action', step.action.via)
      if (step.action.patience !== undefined) args.push('--patience', String(step.action.patience))
      const r = await inspect.run(args)
      return r.ok ? null : refused(r, 'the press failed')
    }
    case 'type': {
      const args = ['type', app, ...selectorWords(step), '--text', fillText(step.action.text, vars)]
      if (step.action.submit) args.push('--submit')
      if (step.action.via === 'message') args.push('--message')
      const r = await inspect.run(args)
      return r.ok ? null : refused(r, 'typing failed')
    }
    case 'menu': {
      const r = await inspect.run(['menu', app, step.action.path])
      return r.ok ? null : refused(r, 'the menu press failed')
    }
    case 'key': {
      const r = await inspect.run(['key', app, step.action.keys])
      return r.ok ? null : refused(r, 'the key press failed')
    }
    case 'wait': {
      const ms = step.action.ms
      await new Promise((resolve) => setTimeout(resolve, ms))
      return null
    }
  }
}

export async function perform(
  recipe: Recipe,
  ability: Ability,
  inspect: Inspector,
  vars: { query?: string; reference?: string } = {}
): Promise<PerformResult> {
  const steps = recipe.abilities[ability]
  if (!steps) return { ok: false, ability, done: 0, failed: { ability, index: -1, ok: false, problem: `${recipe.app.name} was never taught how to ${ability}` } }
  // A trail's enroute clicks exist to reach the target. When the target is
  // already reachable, pressing them again would toggle panels for nothing
  // (or shut); so look first, and walk the trail only when the look fails.
  let run = steps
  if (steps.some((s) => s.enroute)) {
    const target = steps[steps.length - 1]
    const reachable = await lookUp(target, recipe, inspect)
    if (reachable === null) run = steps.filter((s) => !s.enroute)
  }
  const healed: HealedStep[] = []
  for (const step of run) {
    const index = steps.indexOf(step)
    let refusal = await act(step, recipe, inspect, vars)
    // The control was not where every cue said: before giving up, see whether the
    // other cues still agree on one control, and press that. A busy app (a dialog
    // over it) or a disabled control is not a stale cue, and is not healed.
    if (refusal && !refusal.busy && aims(step) && /nothing matches|no control/i.test(refusal.problem)) {
      const found = await heal(step, recipe, inspect, false)
      if (found && 'healed' in found && found.healed) {
        refusal = await act(found.step, recipe, inspect, vars)
        if (!refusal) healed.push({ ability, index, label: step.label, ...found.healed })
      }
    }
    if (refusal) return { ok: false, ability, done: run.indexOf(step), failed: { ability, index, ok: false, label: step.label, ...refusal }, ...(healed.length ? { healed } : {}) }
  }
  return { ok: true, ability, done: run.length, ...(healed.length ? { healed } : {}) }
}
