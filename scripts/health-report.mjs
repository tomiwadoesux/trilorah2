#!/usr/bin/env node
/**
 * Read back a health log (electron/diagnostics/health.ts) after a service that felt slow:
 *
 *   node scripts/health-report.mjs                      today's log from Trilorah's data folder
 *   node scripts/health-report.mjs <file.jsonl>         a particular file
 *
 * Prints, per quarter hour: how long the main process's event loop was blocked (p99 and
 * worst), the main process's memory, and each process's CPU share and memory — then the
 * slopes, so a slow climb is a number, not a feeling.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const APP_DIR = 'ai-preacher-assistant'
function userData() {
  const home = os.homedir()
  if (process.platform === 'darwin') return path.join(home, 'Library', 'Application Support', APP_DIR)
  if (process.platform === 'win32') return path.join(process.env.APPDATA || path.join(home, 'AppData', 'Roaming'), APP_DIR)
  return path.join(process.env.XDG_CONFIG_HOME || path.join(home, '.config'), APP_DIR)
}
const file = process.argv[2] ?? path.join(userData(), 'health', `health-${new Date().toISOString().slice(0, 10)}.jsonl`)
if (!fs.existsSync(file)) { console.error(`no health log at ${file}`); process.exit(2) }
const rows = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean).map((l) => { try { return JSON.parse(l) } catch { return null } }).filter(Boolean)
if (!rows.length) { console.error('the log is empty'); process.exit(2) }

const fmt = (n, d = 0) => (typeof n === 'number' ? n.toFixed(d) : '—')
const slope = (xs, ys) => { // per hour
  const n = xs.length; if (n < 2) return 0
  const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n
  let num = 0, den = 0
  for (let i = 0; i < n; i++) { num += (xs[i] - mx) * (ys[i] - my); den += (xs[i] - mx) ** 2 }
  return den ? (num / den) * 60 : 0
}

console.log(`${path.basename(file)} — ${rows.length} minutes, ${rows[0].at.slice(11, 16)} to ${rows.at(-1).at.slice(11, 16)}`)
console.log('\n  minute  loop p99  loop max  main MB   busiest process')
for (const r of rows.filter((_, i) => i % 15 === 0 || i === rows.length - 1)) {
  const busiest = [...r.processes].sort((a, b) => b.cpu - a.cpu)[0]
  const doing = r.doing ? ` ${r.doing.listening ? 'listening' : 'idle'}${r.doing.target && r.doing.target !== 'trilorah' ? ` → ${r.doing.target}` : ''}` : ''
  console.log(`  ${fmt(r.uptimeMin).padStart(6)}  ${fmt(r.loop.p99).padStart(8)}  ${fmt(r.loop.max).padStart(8)}  ${fmt(r.main.rssMB).padStart(7)}   ${busiest ? `${busiest.type} ${fmt(busiest.cpu)}% ${fmt(busiest.memMB)} MB` : ''}${doing}`)
}

const minutes = rows.map((r) => r.uptimeMin)
console.log('\nover the whole log:')
console.log(`  loop blocked: p99 median ${fmt(median(rows.map((r) => r.loop.p99)))} ms, worst ${fmt(Math.max(...rows.map((r) => r.loop.max)))} ms, minutes over 250 ms: ${rows.filter((r) => r.loop.p99 >= 250).length}`)
console.log(`  main process memory: ${fmt(rows[0].main.rssMB)} → ${fmt(rows.at(-1).main.rssMB)} MB (${fmt(slope(minutes, rows.map((r) => r.main.rssMB)), 1)} MB per hour)`)
const byType = new Map()
for (const r of rows) for (const p of r.processes) { const k = `${p.type} ${p.pid}`; const e = byType.get(k) ?? { cpu: [], mem: [], min: [] }; e.cpu.push(p.cpu); e.mem.push(p.memMB); e.min.push(r.uptimeMin); byType.set(k, e) }
for (const [k, e] of [...byType.entries()].sort((a, b) => avg(b[1].cpu) - avg(a[1].cpu)).slice(0, 8)) {
  console.log(`  ${k.padEnd(28)} CPU avg ${fmt(avg(e.cpu), 1).padStart(5)}%  memory ${fmt(e.mem[0])} → ${fmt(e.mem.at(-1))} MB (${fmt(slope(e.min, e.mem), 1)} MB per hour)`)
}
function avg(a) { return a.reduce((x, y) => x + y, 0) / Math.max(1, a.length) }
function median(a) { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0 }
