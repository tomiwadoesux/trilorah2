import type { Metadata } from "next";

/*
 * App × version × ability: how the taught apps are doing in the churches that
 * send their sound-check results home (/api/recipes/report). The first church
 * on a new version of EasyWorship or MediaShout shows up here the day it
 * installs, with the step that stopped resolving, so the recipe can be
 * re-taught and published before Sunday.
 *
 * Reads with the service role (recipe_reports has no read policy for anyone
 * else), so it is a server component and needs SUPABASE_SECRET_KEY on the
 * host; without it the page says so.
 */
export const metadata: Metadata = { title: "Recipe health", description: "How Trilorah's taught apps are doing across the churches that report their sound checks." };
export const dynamic = "force-dynamic";

const DAYS = 90;
const ABILITIES = ["findVerse", "findSong", "show", "clear", "next", "previous", "restore"] as const;
const WORDS: Record<(typeof ABILITIES)[number], string> = { findVerse: "find a verse", findSong: "find a song", show: "go live", clear: "clear", next: "next", previous: "previous", restore: "put back" };

interface Row {
  received_at: string;
  app_name: string;
  app_version: string | null;
  recipe_source: string;
  recipe_revision: number | null;
  abilities: string[];
  ok: boolean;
  broken: Array<{ ability: string; label?: string; problem: string }>;
  healed?: Array<{ ability: string; label?: string; dropped: string; using: string[] }>;
  trilorah_version: string;
  platform: string;
}

async function load(): Promise<{ rows: Row[] } | { problem: string }> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { problem: "This page needs the project's secret key (SUPABASE_SECRET_KEY) on the host to read reports." };
  const since = new Date(Date.now() - DAYS * 24 * 3600 * 1000).toISOString();
  const select = "received_at,app_name,app_version,recipe_source,recipe_revision,abilities,ok,broken,healed,trilorah_version,platform";
  try {
    const res = await fetch(`${url}/rest/v1/recipe_reports?select=${select}&received_at=gte.${since}&order=received_at.desc&limit=5000`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` }, cache: "no-store",
    });
    if (!res.ok) return { problem: `The store answered ${res.status}.` };
    return { rows: (await res.json()) as Row[] };
  } catch (e) {
    return { problem: (e as Error).message };
  }
}

interface Cell { checked: number; failed: number }
interface Group { app: string; version: string; checks: number; last: string; cells: Record<string, Cell>; problems: Map<string, { count: number; ability: string; last: string }> }

function summarise(rows: Row[]): Group[] {
  const groups = new Map<string, Group>();
  for (const r of rows) {
    const version = r.app_version ?? "version unknown";
    const key = `${r.app_name}\u0000${version}`;
    let g = groups.get(key);
    if (!g) { g = { app: r.app_name, version, checks: 0, last: r.received_at, cells: {}, problems: new Map() }; groups.set(key, g); }
    g.checks++;
    if (r.received_at > g.last) g.last = r.received_at;
    const failed = new Set((r.broken ?? []).map((b) => b.ability));
    for (const a of r.abilities ?? []) {
      const c = (g.cells[a] ??= { checked: 0, failed: 0 });
      c.checked++;
      if (failed.has(a)) c.failed++;
    }
    for (const b of r.broken ?? []) {
      const k = `${b.ability}: ${b.label ?? ""} — ${b.problem}`;
      const p = g.problems.get(k) ?? { count: 0, ability: b.ability, last: r.received_at };
      p.count++;
      if (r.received_at > p.last) p.last = r.received_at;
      g.problems.set(k, p);
    }
    // A heal is the warning before the break: the step still worked, without one of its cues.
    for (const h of r.healed ?? []) {
      const k = `${h.ability}: ${h.label ?? ""} — still found, but its ${h.dropped} no longer matches (re-teach before the next cue goes)`;
      const p = g.problems.get(k) ?? { count: 0, ability: h.ability, last: r.received_at };
      p.count++;
      if (r.received_at > p.last) p.last = r.received_at;
      g.problems.set(k, p);
    }
  }
  return [...groups.values()].sort((a, b) => a.app.localeCompare(b.app) || b.version.localeCompare(a.version, undefined, { numeric: true }));
}

const pct = (c: Cell) => (c.checked ? Math.round(((c.checked - c.failed) / c.checked) * 100) : null);
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

export default async function RecipeHealthPage() {
  const result = await load();
  return (
    <main style={{ maxWidth: 1100, margin: "0 auto", padding: "48px 24px 96px", color: "#E5F3F2", fontFamily: "Geist, system-ui, sans-serif" }}>
      <p style={{ fontSize: 12, letterSpacing: "0.14em", textTransform: "uppercase", opacity: 0.6, margin: 0 }}>Taught apps</p>
      <h1 style={{ fontSize: 32, margin: "8px 0 12px", fontWeight: 600 }}>Recipe health</h1>
      <p style={{ maxWidth: 640, lineHeight: 1.55, opacity: 0.8, marginTop: 0 }}>
        What the sound checks found in the churches that chose to send them home, over the last {DAYS} days. A cell is the share of checks in
        which that step still resolved. A new version with a low number is a recipe to re-teach and publish before Sunday.
      </p>
      {"problem" in result ? (
        <p style={{ padding: 16, border: "1px solid rgba(229,243,242,0.18)", borderRadius: 10, opacity: 0.85 }}>{result.problem}</p>
      ) : result.rows.length === 0 ? (
        <p style={{ padding: 16, border: "1px solid rgba(229,243,242,0.18)", borderRadius: 10, opacity: 0.85 }}>No reports yet. A church turns reporting on in the Console, beside the screen picker.</p>
      ) : (
        <>
          <div style={{ overflowX: "auto" }}>
            <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 14, fontVariantNumeric: "tabular-nums" }}>
              <thead>
                <tr style={{ textAlign: "left", opacity: 0.6, fontSize: 12, letterSpacing: "0.08em", textTransform: "uppercase" }}>
                  <th style={th}>App</th><th style={th}>Version</th><th style={th}>Checks</th><th style={th}>Last</th>
                  {ABILITIES.map((a) => <th key={a} style={th}>{WORDS[a]}</th>)}
                </tr>
              </thead>
              <tbody>
                {summarise(result.rows).map((g) => (
                  <tr key={`${g.app} ${g.version}`} style={{ borderTop: "1px solid rgba(229,243,242,0.12)" }}>
                    <td style={td}>{g.app}</td><td style={td}>{g.version}</td><td style={td}>{g.checks}</td><td style={td}>{day(g.last)}</td>
                    {ABILITIES.map((a) => {
                      const c = g.cells[a];
                      const p = c ? pct(c) : null;
                      const colour = p === null ? "rgba(229,243,242,0.35)" : p >= 95 ? "#9ED9A3" : p >= 70 ? "#E4D87A" : "#F08A8A";
                      return <td key={a} style={{ ...td, color: colour }} title={c ? `${c.checked - c.failed} of ${c.checked} checks` : "not taught for this app"}>{p === null ? "—" : `${p}%`}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h2 style={{ fontSize: 20, margin: "40px 0 12px", fontWeight: 600 }}>What stopped resolving, and what is about to</h2>
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 10 }}>
            {summarise(result.rows).flatMap((g) => [...g.problems.entries()].map(([text, p]) => ({ g, text, p })))
              .sort((a, b) => b.p.last.localeCompare(a.p.last)).slice(0, 40)
              .map(({ g, text, p }) => (
                <li key={`${g.app} ${g.version} ${text}`} style={{ padding: "10px 14px", border: "1px solid rgba(229,243,242,0.12)", borderRadius: 10, fontSize: 14, lineHeight: 1.5 }}>
                  <span style={{ opacity: 0.6 }}>{g.app} {g.version} · {p.count}× · last {day(p.last)}</span><br />{text}
                </li>
              ))}
          </ul>
        </>
      )}
    </main>
  );
}

const th: React.CSSProperties = { padding: "8px 10px", fontWeight: 500, whiteSpace: "nowrap" };
const td: React.CSSProperties = { padding: "10px 10px", whiteSpace: "nowrap" };
