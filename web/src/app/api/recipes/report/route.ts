import { NextResponse } from "next/server";

/*
 * Where a church's Trilorah sends what its sound check found about a taught
 * app (controller/recipes/report.ts in the app repository), when the church
 * turned that on. One row per check into recipe_reports, as the anon role,
 * which may insert and nothing else. /recipes/health reads them back.
 *
 * Nothing here identifies the church: the body carries the app, its version,
 * which recipe was checked and which steps did not resolve. The request's
 * address is not stored.
 */
export const dynamic = "force-dynamic";

const MAX_BODY = 16 * 1024;
const str = (v: unknown, max: number): v is string => typeof v === "string" && v.length > 0 && v.length <= max;

type Broken = { ability: string; label?: string; problem: string };
type Healed = { ability: string; label?: string; dropped: string; using: string[] };

function parse(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (r.format !== 1) return null;
  if (!str(r.at, 40) || Number.isNaN(Date.parse(r.at))) return null;
  if (r.platform !== "windows" && r.platform !== "macos") return null;
  if (!str(r.trilorahVersion, 40)) return null;
  const app = r.app as Record<string, unknown> | undefined;
  if (!app || !str(app.id, 200) || !str(app.name, 120)) return null;
  if (app.version !== undefined && !str(app.version, 60)) return null;
  const recipe = r.recipe as Record<string, unknown> | undefined;
  if (!recipe || !["shipped", "catalog", "taught"].includes(recipe.source as string)) return null;
  if (recipe.revision !== undefined && (typeof recipe.revision !== "number" || !Number.isInteger(recipe.revision))) return null;
  if (recipe.versions !== undefined && !str(recipe.versions, 120)) return null;
  if (!Array.isArray(recipe.abilities) || recipe.abilities.length > 16 || !recipe.abilities.every((a) => str(a, 40))) return null;
  if (typeof r.ok !== "boolean") return null;
  if (!Array.isArray(r.broken) || r.broken.length > 32) return null;
  const broken: Broken[] = [];
  for (const b of r.broken as unknown[]) {
    if (!b || typeof b !== "object") return null;
    const s = b as Record<string, unknown>;
    if (!str(s.ability, 40) || !str(s.problem, 400)) return null;
    if (s.label !== undefined && !str(s.label, 200)) return null;
    broken.push({ ability: s.ability, ...(s.label ? { label: s.label } : {}), problem: s.problem });
  }
  const healed: Healed[] = [];
  if (r.healed !== undefined) {
    if (!Array.isArray(r.healed) || r.healed.length > 32) return null;
    for (const h of r.healed as unknown[]) {
      if (!h || typeof h !== "object") return null;
      const s = h as Record<string, unknown>;
      if (!str(s.ability, 40) || !str(s.dropped, 40)) return null;
      if (s.label !== undefined && !str(s.label, 200)) return null;
      if (!Array.isArray(s.using) || s.using.length > 8 || !s.using.every((w) => str(w, 200))) return null;
      healed.push({ ability: s.ability, ...(s.label ? { label: s.label } : {}), dropped: s.dropped, using: s.using as string[] });
    }
  }
  return {
    at: r.at,
    platform: r.platform,
    trilorah_version: r.trilorahVersion,
    app_id: app.id,
    app_name: app.name,
    app_version: app.version ?? null,
    recipe_source: recipe.source,
    recipe_revision: recipe.revision ?? null,
    recipe_versions: recipe.versions ?? null,
    abilities: recipe.abilities,
    ok: r.ok,
    broken,
    healed,
  };
}

export async function POST(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return NextResponse.json({ ok: false, reason: "not configured" }, { status: 503 });
  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > MAX_BODY) return NextResponse.json({ ok: false, reason: "too large" }, { status: 413 });
  let text: string;
  try { text = await request.text(); } catch { return NextResponse.json({ ok: false, reason: "unreadable" }, { status: 400 }); }
  if (text.length > MAX_BODY) return NextResponse.json({ ok: false, reason: "too large" }, { status: 413 });
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return NextResponse.json({ ok: false, reason: "not JSON" }, { status: 400 }); }
  const row = parse(raw);
  if (!row) return NextResponse.json({ ok: false, reason: "not a sound-check report" }, { status: 400 });
  try {
    const res = await fetch(`${url}/rest/v1/recipe_reports`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify(row),
      cache: "no-store",
    });
    if (!res.ok) return NextResponse.json({ ok: false, reason: `store answered ${res.status}` }, { status: 502 });
    return NextResponse.json({ ok: true }, { status: 202 });
  } catch (e) {
    return NextResponse.json({ ok: false, reason: (e as Error).message }, { status: 502 });
  }
}
