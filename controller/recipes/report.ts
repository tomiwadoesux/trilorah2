import type { LoadedRecipe } from './store'

/**
 * What a sound check learned about an app, sent home so we hear about a
 * vendor's redesign from the first church that installs it — on a Tuesday,
 * not in a Sunday email. Opt-in (the `recipeReportsEnabled` setting), and
 * anonymous by construction: the app's name and version, which recipe was
 * checked, which steps resolved and which did not, Trilorah's version and
 * platform. No church, no account, no screen contents, no reference. The
 * website's /api/recipes/report receives it and /recipes/health shows the
 * app × version × ability pass rates.
 */
export const REPORT_FORMAT = 1

export interface BrokenStep {
  ability: string
  label?: string
  problem: string
}

/** A step that resolved only without one of its cues (runner.ts healing): sound today, re-teach before the next cue goes. */
export interface HealedCue {
  ability: string
  label?: string
  dropped: string
  using: string[]
}

/** What `verify` found, in the shape every onVerified listener gets beside the words. */
export interface VerifyDetail {
  app: { id: string; name: string; version?: string }
  /** Absent for an app driven by its own API (ProPresenter, OpenLP). */
  recipe?: { source: LoadedRecipe['source']; revision?: number; versions?: string; abilities: string[] }
  broken: BrokenStep[]
  healed?: HealedCue[]
}

export interface RecipeReport {
  format: typeof REPORT_FORMAT
  at: string
  platform: 'windows' | 'macos'
  trilorahVersion: string
  app: VerifyDetail['app']
  recipe?: VerifyDetail['recipe']
  ok: boolean
  broken: BrokenStep[]
  /** Present only when a step healed: the early warning the health page shows before anything breaks. */
  healed?: HealedCue[]
}

export function detailForRecipe(loaded: LoadedRecipe, version: string | undefined, broken: BrokenStep[]): VerifyDetail {
  const r = loaded.recipe
  return {
    app: { id: r.app.id, name: r.app.name, ...(version ? { version } : {}) },
    recipe: { source: loaded.source, ...(r.revision !== undefined ? { revision: r.revision } : {}), ...(r.app.versions ? { versions: r.app.versions } : {}), abilities: Object.keys(r.abilities) },
    broken,
  }
}

const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s)

export function buildReport(detail: VerifyDetail, ok: boolean, env: { platform: NodeJS.Platform; trilorahVersion: string; now?: Date }): RecipeReport {
  return {
    format: REPORT_FORMAT,
    at: (env.now ?? new Date()).toISOString(),
    platform: env.platform === 'win32' ? 'windows' : 'macos',
    trilorahVersion: clip(env.trilorahVersion, 40),
    app: { id: clip(detail.app.id, 200), name: clip(detail.app.name, 120), ...(detail.app.version ? { version: clip(detail.app.version, 60) } : {}) },
    ...(detail.recipe ? { recipe: { ...detail.recipe, abilities: detail.recipe.abilities.slice(0, 16) } } : {}),
    ok,
    // Enough to see what broke, never a transcript: labels and problems are the recipe's own words.
    broken: detail.broken.slice(0, 32).map((b) => ({ ability: clip(b.ability, 40), ...(b.label ? { label: clip(b.label, 200) } : {}), problem: clip(b.problem, 400) })),
    ...(detail.healed?.length
      ? { healed: detail.healed.slice(0, 32).map((h) => ({ ability: clip(h.ability, 40), ...(h.label ? { label: clip(h.label, 200) } : {}), dropped: clip(h.dropped, 40), using: h.using.slice(0, 8).map((w) => clip(w, 200)) })) }
      : {}),
  }
}

export type ReportFetch = (url: string, init: { method: 'POST'; headers: Record<string, string>; body: string; signal: AbortSignal }) => Promise<{ ok: boolean; status: number }>

/** Where reports go: the website that serves the catalogue. */
export const reportUrl = (publicWebUrl: string): string => `${String(publicWebUrl ?? '').trim().replace(/\/+$/, '') || 'https://trilorah.com'}/api/recipes/report`

/** Post one report. Never throws; the answer is one line for the log. */
export async function sendReport(url: string, report: RecipeReport, opts: { fetch?: ReportFetch; userAgent?: string; timeoutMs?: number } = {}): Promise<{ ok: boolean; problem?: string }> {
  const fetchImpl: ReportFetch = opts.fetch ?? ((u, init) => fetch(u, init))
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 10_000)
  try {
    const resp = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': opts.userAgent ?? 'Trilorah (+https://trilorah.com)' },
      body: JSON.stringify(report),
      signal: ctrl.signal,
    })
    return resp.ok ? { ok: true } : { ok: false, problem: `${url} answered ${resp.status}` }
  } catch (e) {
    return { ok: false, problem: ctrl.signal.aborted ? `${url} did not answer in time` : e instanceof Error ? e.message : String(e) }
  } finally { clearTimeout(timer) }
}
