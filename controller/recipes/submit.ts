import { parseRecipe, type Recipe } from './schema'

/**
 * A church sends a recipe it taught back to Trilorah ("send this to Trilorah"
 * in the Console), so the first church on a new version of an app fixes it
 * for everyone. Reviewed by us, given its doors and a version range, rehearsed,
 * signed into the catalogue (scripts/review-recipe-submissions.mjs).
 *
 * Anonymous by construction, like a sound-check report: the recipe (cues and
 * actions, never the words typed into the app — a step's text is "$query"),
 * the app's name and version, Trilorah's version and platform. No church, no
 * account, no address kept.
 */
export const SUBMISSION_FORMAT = 1

export interface RecipeSubmission {
  format: typeof SUBMISSION_FORMAT
  at: string
  platform: 'windows' | 'macos'
  trilorahVersion: string
  app: { id: string; name: string; version?: string }
  recipe: Recipe
  /** Whether the sound-check test went live from this recipe on the church's PC, when known. */
  rehearsed?: boolean
}

const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s)

/** The submission, or null when the recipe is not one Trilorah itself would load. */
export function buildSubmission(raw: unknown, env: { platform: NodeJS.Platform; trilorahVersion: string; appVersion?: string; rehearsed?: boolean; now?: Date }): RecipeSubmission | null {
  const recipe = parseRecipe(raw)
  if (!recipe) return null
  // A typed step carries the moment's words only as placeholders; anything else typed stays home.
  for (const steps of Object.values(recipe.abilities)) {
    for (const step of steps ?? []) if (step.action.do === 'type' && !/^\$(query|reference)$/.test(step.action.text)) return null
  }
  return {
    format: SUBMISSION_FORMAT,
    at: (env.now ?? new Date()).toISOString(),
    platform: env.platform === 'win32' ? 'windows' : 'macos',
    trilorahVersion: clip(env.trilorahVersion, 40),
    app: { id: recipe.app.id, name: recipe.app.name, ...(env.appVersion ? { version: clip(env.appVersion, 60) } : {}) },
    recipe,
    ...(env.rehearsed !== undefined ? { rehearsed: env.rehearsed } : {}),
  }
}

export const submitUrl = (publicWebUrl: string): string => `${String(publicWebUrl ?? '').trim().replace(/\/+$/, '') || 'https://trilorah.com'}/api/recipes/submit`

export type PostFetch = (url: string, init: { method: 'POST'; headers: Record<string, string>; body: string; signal: AbortSignal }) => Promise<{ ok: boolean; status: number }>

/** Post one submission. Never throws; the answer is one line for the operator. */
export async function sendSubmission(url: string, submission: RecipeSubmission, opts: { fetch?: PostFetch; userAgent?: string; timeoutMs?: number } = {}): Promise<{ ok: boolean; problem?: string }> {
  const fetchImpl: PostFetch = opts.fetch ?? ((u, init) => fetch(u, init))
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 15_000)
  try {
    const resp = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': opts.userAgent ?? 'Trilorah (+https://trilorah.com)' },
      body: JSON.stringify(submission),
      signal: ctrl.signal,
    })
    return resp.ok ? { ok: true } : { ok: false, problem: resp.status === 413 ? 'the recipe is too large to send' : `Trilorah's site answered ${resp.status}` }
  } catch (e) {
    return { ok: false, problem: ctrl.signal.aborted ? "Trilorah's site did not answer in time" : e instanceof Error ? e.message : String(e) }
  } finally { clearTimeout(timer) }
}
