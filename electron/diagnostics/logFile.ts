import fs from 'node:fs'
import path from 'node:path'
import { format } from 'node:util'

/**
 * What the main process says — every console.log, warn and error, the same
 * lines the terminal shows in development — kept in a file as well, a day per
 * file under <userData>/logs, the oldest removed after two weeks. A packaged
 * Trilorah has no terminal, so until now a church's slow or silent service
 * left no words behind; with the health log beside it (health.ts), the two
 * together say what happened and when.
 *
 * Writes are appended synchronously in small lines; a line that cannot be
 * written is dropped, never thrown — the log must not be the thing that hurts.
 */
export interface LogFileOptions {
  dir: string
  /** Days of logs to keep (14 unless said). */
  keepDays?: number
  /** Stop writing once a day's file passes this size (64 MiB unless said). */
  maxBytes?: number
}

export function startLogFile(opts: LogFileOptions): { file: () => string; stop: () => void } {
  const keepDays = opts.keepDays ?? 14
  const maxBytes = opts.maxBytes ?? 64 * 1024 * 1024
  const file = () => path.join(opts.dir, `trilorah-${new Date().toISOString().slice(0, 10)}.log`)
  let written = 0
  let currentFile = ''
  let silenced = false
  const originals = { log: console.log, info: console.info, warn: console.warn, error: console.error, debug: console.debug }

  const write = (level: string, args: unknown[]) => {
    if (silenced) return
    try {
      const target = file()
      if (target !== currentFile) { currentFile = target; written = 0; fs.mkdirSync(opts.dir, { recursive: true }); try { written = fs.statSync(target).size } catch { written = 0 } }
      if (written > maxBytes) { silenced = true; originals.warn(`log file ${target} passed ${Math.round(maxBytes / 1024 / 1024)} MiB; writing stopped for today`); return }
      const line = `${new Date().toISOString()} ${level.padEnd(5)} ${format(...args)}\n`
      fs.appendFileSync(target, line)
      written += Buffer.byteLength(line)
    } catch { /* dropped */ }
  }
  for (const level of Object.keys(originals) as Array<keyof typeof originals>) {
    console[level] = (...args: unknown[]) => { originals[level](...args); write(level, args) }
  }
  try {
    const cutoff = Date.now() - keepDays * 24 * 3600 * 1000
    for (const name of fs.existsSync(opts.dir) ? fs.readdirSync(opts.dir) : []) {
      const m = /^trilorah-(\d{4}-\d{2}-\d{2})\.log$/.exec(name)
      if (m && Date.parse(m[1]) < cutoff) fs.unlinkSync(path.join(opts.dir, name))
    }
  } catch { /* leave them */ }
  return { file, stop: () => { for (const level of Object.keys(originals) as Array<keyof typeof originals>) console[level] = originals[level] } }
}
