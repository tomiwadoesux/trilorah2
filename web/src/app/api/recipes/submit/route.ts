import { NextResponse } from "next/server";

/*
 * Where a church's Trilorah sends a recipe it taught, when the operator
 * presses "send to Trilorah" (controller/recipes/submit.ts in the app
 * repository). One row into recipe_submissions, as the anon role, which may
 * insert and nothing else. The owner reviews with
 * scripts/review-recipe-submissions.mjs and, once given its doors and a
 * version range and rehearsed, the recipe is signed into the catalogue.
 *
 * Nothing here identifies the church. The recipe is checked for shape and
 * size only; a typed step may carry "$query" or "$reference" and nothing
 * else, so no words typed into the app arrive here.
 */
export const dynamic = "force-dynamic";

const MAX_BODY = 64 * 1024;
const str = (v: unknown, max: number): v is string => typeof v === "string" && v.length > 0 && v.length <= max;
const ABILITIES = ["findVerse", "findSong", "show", "clear", "next", "previous", "restore"];

function recipeLooksRight(raw: unknown): boolean {
  if (!raw || typeof raw !== "object") return false;
  const r = raw as Record<string, unknown>;
  if (r.format !== 1) return false;
  if (r.platform !== "windows" && r.platform !== "macos") return false;
  const app = r.app as Record<string, unknown> | undefined;
  if (!app || !str(app.id, 400) || !str(app.name, 400)) return false;
  const abilities = r.abilities as Record<string, unknown> | undefined;
  if (!abilities || typeof abilities !== "object" || !Array.isArray(abilities.show)) return false;
  for (const [key, steps] of Object.entries(abilities)) {
    if (!ABILITIES.includes(key) && key !== "find") return false;
    if (!Array.isArray(steps) || steps.length === 0 || steps.length > 40) return false;
    for (const step of steps) {
      if (!step || typeof step !== "object") return false;
      const action = (step as Record<string, unknown>).action as Record<string, unknown> | undefined;
      if (!action || !str(action.do, 10)) return false;
      if (action.do === "type" && action.text !== "$query" && action.text !== "$reference") return false;
    }
  }
  return true;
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
  let raw: Record<string, unknown>;
  try { raw = JSON.parse(text); } catch { return NextResponse.json({ ok: false, reason: "not JSON" }, { status: 400 }); }
  if (!raw || typeof raw !== "object" || raw.format !== 1) return NextResponse.json({ ok: false, reason: "not a recipe submission" }, { status: 400 });
  if (!str(raw.at, 40) || Number.isNaN(Date.parse(raw.at))) return NextResponse.json({ ok: false, reason: "no date" }, { status: 400 });
  if (raw.platform !== "windows" && raw.platform !== "macos") return NextResponse.json({ ok: false, reason: "no platform" }, { status: 400 });
  if (!str(raw.trilorahVersion, 40)) return NextResponse.json({ ok: false, reason: "no Trilorah version" }, { status: 400 });
  const app = raw.app as Record<string, unknown> | undefined;
  if (!app || !str(app.id, 200) || !str(app.name, 120) || (app.version !== undefined && !str(app.version, 60))) return NextResponse.json({ ok: false, reason: "no app" }, { status: 400 });
  if (!recipeLooksRight(raw.recipe)) return NextResponse.json({ ok: false, reason: "not a recipe" }, { status: 400 });
  if (raw.rehearsed !== undefined && typeof raw.rehearsed !== "boolean") return NextResponse.json({ ok: false, reason: "rehearsed?" }, { status: 400 });
  const row = {
    at: raw.at, platform: raw.platform, trilorah_version: raw.trilorahVersion,
    app_id: app.id, app_name: app.name, app_version: app.version ?? null,
    rehearsed: raw.rehearsed ?? null, recipe: raw.recipe,
  };
  try {
    const res = await fetch(`${url}/rest/v1/recipe_submissions`, {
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
