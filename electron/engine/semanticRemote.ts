import type { Embedder, Judge } from './semanticModels'

/**
 * The main process's side of semanticHost.ts: forks the models' own process
 * and hands back an Embedder and a Judge that look exactly like the
 * in-process ones (semanticModels.ts) but only await. If the host dies, every
 * waiting call fails with a reason and the caller's next call is refused the
 * same way — allusion matching switches off rather than the app stalling.
 *
 * The forking is injected (Electron's utilityProcess, in main.ts) so this
 * file tests without Electron.
 */
export interface HostPort {
  postMessage(message: unknown): void
  /** Electron's UtilityProcess hands the message itself to the listener; a MessagePort wraps it in an event. Both are taken. */
  on(event: 'message', f: (message: Reply | { data: Reply }) => void): void
  on(event: 'exit', f: (code: number) => void): void
  kill(): void
}

type Reply = { id: number; ok: true; judge?: boolean; vector?: ArrayBuffer; score?: number } | { id: number; ok: false; error: string }

export interface SemanticRemote {
  load(embedderDir: string, judgeDir?: string): Promise<{ judge: boolean }>
  embedder: Embedder
  judge: Judge
  stop(): void
}

export function semanticRemote(fork: () => HostPort, opts: { timeoutMs?: number; say?: (line: string) => void } = {}): SemanticRemote {
  const timeoutMs = opts.timeoutMs ?? 20_000
  const say = opts.say ?? (() => undefined)
  const waiting = new Map<number, { resolve: (r: Reply) => void; timer: NodeJS.Timeout }>()
  let next = 1
  let port: HostPort | null = fork()
  let gone: string | null = null

  const failAll = (why: string) => {
    gone = why
    for (const [id, w] of waiting) { clearTimeout(w.timer); w.resolve({ id, ok: false, error: why }) }
    waiting.clear()
  }
  port.on('message', (incoming) => {
    const reply = (incoming && typeof incoming === 'object' && 'data' in incoming ? (incoming as { data: Reply }).data : incoming) as Reply
    if (!reply || typeof reply !== 'object') return
    const w = waiting.get(reply.id)
    if (!w) return
    clearTimeout(w.timer)
    waiting.delete(reply.id)
    w.resolve(reply)
  })
  port.on('exit', (code) => {
    port = null
    failAll(`the allusion models' process stopped (exit ${code})`)
    say(`⚠️ Allusion matching off: its process stopped (exit ${code})`)
  })

  const ask = (message: Record<string, unknown>): Promise<Reply> => new Promise((resolve) => {
    if (!port) { resolve({ id: 0, ok: false, error: gone ?? 'the allusion models are not running' }); return }
    const id = next++
    const timer = setTimeout(() => { waiting.delete(id); resolve({ id, ok: false, error: `the allusion models did not answer within ${timeoutMs / 1000} s` }) }, timeoutMs)
    waiting.set(id, { resolve, timer })
    port.postMessage({ id, ...message })
  })

  return {
    async load(embedderDir, judgeDir) {
      const r = await ask({ op: 'load', embedderDir, ...(judgeDir ? { judgeDir } : {}) })
      if (!r.ok) throw new Error(r.error)
      return { judge: !!r.judge }
    },
    embedder: async (text) => {
      const r = await ask({ op: 'embed', text })
      if (!r.ok) throw new Error(r.error)
      return new Float32Array(r.vector!)
    },
    judge: async (said, passage) => {
      const r = await ask({ op: 'judge', said, passage })
      if (!r.ok) throw new Error(r.error)
      return r.score!
    },
    stop() {
      const p = port
      port = null
      failAll('the allusion models were stopped')
      try { p?.kill() } catch { /* already gone */ }
    },
  }
}
