import { describe, expect, it } from 'vitest'
import { semanticRemote, type HostPort } from './semanticRemote'

/** A fake host: answers from a script, can be told to die. */
function fakeHost(script: (msg: Record<string, unknown>) => Record<string, unknown> | null) {
  let onMessage: ((message: unknown) => void) | null = null
  let onExit: ((code: number) => void) | null = null
  const sent: Record<string, unknown>[] = []
  const port: HostPort = {
    postMessage(message) {
      const m = message as Record<string, unknown>
      sent.push(m)
      const reply = script(m)
      // As Electron's UtilityProcess delivers it: the message itself, no event around it.
      if (reply) setTimeout(() => onMessage?.({ id: m.id, ...reply }), 0)
    },
    on(event, f) { if (event === 'message') onMessage = f as typeof onMessage; else onExit = f as typeof onExit },
    kill() { onExit?.(0) },
  }
  return { port, sent, die: (code: number) => onExit?.(code) }
}

describe('the allusion models in their own process', () => {
  it('loads, embeds and judges through the port, and hands back plain numbers and vectors', async () => {
    const { port, sent } = fakeHost((m) => {
      if (m.op === 'load') return { ok: true, judge: true }
      if (m.op === 'embed') return { ok: true, vector: Float32Array.from([0.6, 0.8]).buffer }
      if (m.op === 'judge') return { ok: true, score: 2.5 }
      return null
    })
    const remote = semanticRemote(() => port)
    expect(await remote.load('/models/sentence', '/models/judge')).toEqual({ judge: true })
    expect([...(await remote.embedder('the prodigal son'))]).toEqual([0.6000000238418579, 0.800000011920929])
    expect(await remote.judge('said', 'passage')).toBe(2.5)
    expect(sent.map((m) => m.op)).toEqual(['load', 'embed', 'judge'])
  })

  it('fails what is waiting, in words, when the process dies, and refuses what comes after', async () => {
    const { port, die } = fakeHost(() => null)
    const lines: string[] = []
    const remote = semanticRemote(() => port, { say: (l) => lines.push(l) })
    const pending = remote.embedder('hello')
    die(3)
    await expect(pending).rejects.toThrow('stopped (exit 3)')
    await expect(remote.judge('a', 'b')).rejects.toThrow('stopped (exit 3)')
    expect(lines[0]).toContain('Allusion matching off')
  })

  it('gives up on a call that is never answered', async () => {
    const { port } = fakeHost(() => null)
    const remote = semanticRemote(() => port, { timeoutMs: 30 })
    await expect(remote.embedder('slow')).rejects.toThrow('did not answer within 0.03 s')
  })
})
