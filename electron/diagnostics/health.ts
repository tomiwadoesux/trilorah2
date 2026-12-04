import fs from 'node:fs'
import path from 'node:path'
import { monitorEventLoopDelay, type IntervalHistogram } from 'node:perf_hooks'
import { app } from 'electron'

/**
 * Once a minute, how the app is doing, written to a file a person can read
 * back after a service that felt slow: each process's CPU share and memory,
 * how long the main process's event loop was blocked (the number behind "the
 * audio went slow": every microphone chunk crosses this loop), and what the
 * app was doing. One JSON line per minute in <userData>/health/health-<day>.jsonl,
 * a day per file, the oldest removed after a month.
 *
 * A blocked loop is also said in the log as it happens, so the cause can be
 * matched to what was going on.
 */
export interface HealthSample {
  at: string
  uptimeMin: number
  /** Event-loop delay over the last minute, in ms: what a chunk of audio waited behind the main process's own work. */
  loop: { p50: number; p99: number; max: number }
  main: { rssMB: number; heapMB: number; externalMB: number }
  processes: Array<{ type: string; pid: number; cpu: number; memMB: number }>
  windows: number
  /** What the app was doing, from the caller (listening, which engine, the target). */
  doing?: Record<string, unknown>
}

export interface HealthOptions {
  dir?: string
  everyMs?: number
  /** Said when the loop was blocked long enough to be felt (p99 over this many ms). */
  slowLoopMs?: number
  doing?: () => Record<string, unknown>
  say?: (line: string) => void
}

const round = (n: number, d = 1) => Math.round(n * 10 ** d) / 10 ** d
const mb = (bytes: number) => round(bytes / (1024 * 1024))

export function sample(histogram: IntervalHistogram, startedAt: number, doing?: () => Record<string, unknown>): HealthSample {
  const mem = process.memoryUsage()
  const processes = app.getAppMetrics().map((m) => ({
    type: m.type + (m.name ? ` ${m.name}` : ''),
    pid: m.pid,
    cpu: round(m.cpu.percentCPUUsage),
    memMB: round((m.memory.workingSetSize ?? 0) / 1024),
  }))
  return {
    at: new Date().toISOString(),
    uptimeMin: round((Date.now() - startedAt) / 60_000),
    loop: { p50: round(histogram.percentile(50) / 1e6), p99: round(histogram.percentile(99) / 1e6), max: round(histogram.max / 1e6) },
    main: { rssMB: mb(mem.rss), heapMB: mb(mem.heapUsed), externalMB: mb(mem.external) },
    processes,
    windows: (() => { try { return require('electron').BrowserWindow.getAllWindows().length } catch { return 0 } })(),
    ...(doing ? { doing: safely(doing) } : {}),
  }
}

function safely(f: () => Record<string, unknown>): Record<string, unknown> {
  try { return f() } catch { return {} }
}

/** Starts the minute-by-minute log; returns a stop and a way to read the latest sample. */
export function startHealthLog(opts: HealthOptions = {}): { stop: () => void; latest: () => HealthSample | null; file: () => string } {
  const dir = opts.dir ?? path.join(app.getPath('userData'), 'health')
  const everyMs = opts.everyMs ?? 60_000
  const slow = opts.slowLoopMs ?? 250
  const say = opts.say ?? ((line: string) => console.warn(line))
  const startedAt = Date.now()
  const histogram = monitorEventLoopDelay({ resolution: 20 })
  histogram.enable()
  let latest: HealthSample | null = null
  const file = () => path.join(dir, `health-${new Date().toISOString().slice(0, 10)}.jsonl`)

  const tick = () => {
    try {
      const s = sample(histogram, startedAt, opts.doing)
      histogram.reset()
      latest = s
      fs.mkdirSync(dir, { recursive: true })
      fs.appendFileSync(file(), JSON.stringify(s) + '\n')
      if (s.loop.p99 >= slow) {
        const busiest = [...s.processes].sort((a, b) => b.cpu - a.cpu)[0]
        say(`🐢 the main process was blocked for up to ${s.loop.max} ms this minute (p99 ${s.loop.p99} ms); busiest process ${busiest ? `${busiest.type} at ${busiest.cpu}% CPU` : 'unknown'}; main memory ${s.main.rssMB} MB`)
      }
    } catch { /* a health log must never be the thing that hurts */ }
  }
  const timer = setInterval(tick, everyMs)
  timer.unref()
  // Old days go: a month of minutes is plenty, and a church PC is not a log server.
  try {
    const cutoff = Date.now() - 31 * 24 * 3600 * 1000
    for (const name of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
      const m = /^health-(\d{4}-\d{2}-\d{2})\.jsonl$/.exec(name)
      if (m && Date.parse(m[1]) < cutoff) fs.unlinkSync(path.join(dir, name))
    }
  } catch { /* leave them */ }
  return { stop: () => { clearInterval(timer); histogram.disable() }, latest: () => latest, file }
}
