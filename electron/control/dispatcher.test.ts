import { describe, expect, it } from 'vitest'
import { ControlDispatcher, type ControlHost } from './dispatcher'
import type { ControlVerse } from '../../shared/control/schema'

/** A little engine: stages what it knows, takes what is staged, lies never. */
function fakeHost() {
  const verse = (ref: string): ControlVerse => ({ book: ref.split(' ')[0], chapter: 3, verse: 16, version: 'WEB', text: 'For God so loved…' })
  const state = {
    listening: false,
    preview: null as ControlVerse | null,
    live: null as ControlVerse | null,
    screen: 'live',
    takes: [] as string[],
    refuseListen: null as string | null,
    consoleOpened: false,
    restored: 0,
    follow: false,
    heard: [] as [string, boolean][],
  }
  const host: ControlHost = {
    listening: () => state.listening,
    startListening: () => (state.refuseListen ? state.refuseListen : ((state.listening = true), null)),
    stopListening: () => { state.listening = false },
    stageScripture: (reference) => (reference.startsWith('John') ? (state.preview = verse(reference)) : null),
    take: (via) => {
      if (!state.preview) return null
      state.takes.push(via)
      state.live = state.preview
      state.preview = null
      return state.live
    },
    clearLive: () => { state.live = null; state.screen = 'clear' },
    next: () => undefined,
    previous: () => undefined,
    setScreen: (s) => (s === 'broken' ? false : ((state.screen = s), true)),
    toggleScreen: (s) => { state.screen = state.screen === s ? 'live' : s },
    screen: () => state.screen,
    preview: () => state.preview,
    live: () => state.live,
    openConsole: () => { state.consoleOpened = true },
    restore: () => (state.live ? ((state.restored += 1), (state.live = null), null) : 'nothing of ours is up'),
    follow: (on) => { if (on !== undefined) state.follow = on; return state.follow },
    hear: (text, final) => { state.heard.push([text, final]) },
  }
  return { host, state }
}

describe('ControlDispatcher', () => {
  it('stages a known reference and reports the staged verse', async () => {
    const { host } = fakeHost()
    const d = new ControlDispatcher(host)
    const r = await d.execute({ kind: 'scripture.stage', reference: 'John 3:16' }, 'socket')
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.staged?.book).toBe('John')
      expect(r.snapshot.preview?.book).toBe('John')
    }
  })

  it('put back and follow are commands, and follow shows in the snapshot', async () => {
    const { host, state } = fakeHost()
    const d = new ControlDispatcher(host)
    expect(d.snapshot().follow).toBe(false)
    const on = await d.execute({ kind: 'target.follow', on: true }, 'console')
    expect(on.ok && on.snapshot.follow).toBe(true)
    // Nothing is up: the host's reason comes back, not a polite "done".
    const early = await d.execute({ kind: 'live.restore' }, 'console')
    expect(early.ok).toBe(false)
    if (!early.ok) expect(early.error).toBe('nothing of ours is up')
    await d.execute({ kind: 'live.take', reference: 'John 3:16' }, 'console')
    const back = await d.execute({ kind: 'live.restore' }, 'console')
    expect(back.ok).toBe(true)
    expect(state.restored).toBe(1)
    expect(d.snapshot().live).toBeNull()
    // A host without the ability says so instead of pretending.
    const { host: plain } = fakeHost()
    delete plain.restore; delete plain.follow
    const bare = new ControlDispatcher(plain)
    expect((await bare.execute({ kind: 'live.restore' }, 'console')).ok).toBe(false)
    expect((await bare.execute({ kind: 'target.follow', on: true }, 'console')).ok).toBe(false)
    expect('follow' in bare.snapshot()).toBe(false)
  })

  it('words fed in by text reach the host as final, or as a partial when said so', async () => {
    const { host, state } = fakeHost()
    const d = new ControlDispatcher(host)
    expect((await d.execute({ kind: 'transcript.hear', text: 'for god so loved the world' }, 'socket')).ok).toBe(true)
    expect((await d.execute({ kind: 'transcript.hear', text: 'for god so', final: false }, 'socket')).ok).toBe(true)
    expect(state.heard).toEqual([['for god so loved the world', true], ['for god so', false]])
    expect((await d.execute({ kind: 'transcript.hear', text: '' }, 'socket')).ok).toBe(false)
  })

  it('refuses honestly when nothing is staged to take', async () => {
    const d = new ControlDispatcher(fakeHost().host)
    const r = await d.execute({ kind: 'live.take' }, 'socket')
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toContain('nothing is staged')
  })

  it('take with a reference stages then takes, and the console takes as the operator', async () => {
    const { host, state } = fakeHost()
    const d = new ControlDispatcher(host)
    const fromConsole = await d.execute({ kind: 'live.take', reference: 'John 3:16' }, 'console')
    expect(fromConsole.ok).toBe(true)
    if (fromConsole.ok) expect(fromConsole.live?.book).toBe('John')
    expect(state.takes).toEqual(['operator'])
    await d.execute({ kind: 'live.take', reference: 'John 1:1' }, 'socket')
    expect(state.takes).toEqual(['operator', 'remote'])
  })

  it('a reference the Bible does not have fails with the reference named', async () => {
    const d = new ControlDispatcher(fakeHost().host)
    const r = await d.execute({ kind: 'scripture.stage', reference: 'Nowhere 9:99' }, 'socket')
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toContain('Nowhere 9:99')
  })

  it('rejects what is not a command without running anything', async () => {
    const d = new ControlDispatcher(fakeHost().host)
    expect((await d.execute({ kind: 'reboot.universe' }, 'socket')).ok).toBe(false)
    expect((await d.execute('rm -rf', 'socket')).ok).toBe(false)
    expect((await d.execute(null, 'socket')).ok).toBe(false)
  })

  it('screen.toggle flips black on and off, the way a one-button remote presses it', async () => {
    const { host, state } = fakeHost()
    const d = new ControlDispatcher(host)
    expect((await d.execute({ kind: 'screen.toggle', state: 'black' }, 'remote')).ok).toBe(true)
    expect(state.screen).toBe('black')
    await d.execute({ kind: 'screen.toggle', state: 'black' }, 'remote')
    expect(state.screen).toBe('live')
  })

  it('a refused listen start carries the reason', async () => {
    const { host, state } = fakeHost()
    state.refuseListen = 'finish voice training before starting a service'
    const r = await new ControlDispatcher(host).execute({ kind: 'listen.start' }, 'socket')
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toContain('voice training')
  })

  it('events arrive in order with one epoch, and asr status lands in the snapshot', async () => {
    const d = new ControlDispatcher(fakeHost().host)
    const seen: number[] = []
    const off = d.observe((e) => seen.push(e.seq))
    d.event('transcript', { text: 'for God so loved', isFinal: false })
    d.event('asr', 'Listening…')
    d.event('screen', 'black')
    expect(seen).toEqual([1, 2, 3])
    expect(d.snapshot().asrStatus).toBe('Listening…')
    expect(d.snapshot().seq).toBe(3)
    off()
    d.event('screen', 'live')
    expect(seen).toEqual([1, 2, 3])
  })
})

describe('a take that answers later', () => {
  it('reports live only once the screen has it, and carries the refusal when it did not', async () => {
    // 2026-12-06: a take into EasyWorship said "live" 2.5 s before Go Live was pressed.
    const { host, state } = fakeHost()
    let settle: (outcome: { error: string } | null) => void = () => undefined
    const slow: ControlHost = {
      ...host,
      take: (via) => new Promise((resolve) => {
        settle = (outcome) => {
          if (outcome) return resolve(outcome)
          state.takes.push(via); state.live = state.preview; state.preview = null
          resolve(state.live)
        }
      }),
    }
    const d = new ControlDispatcher(slow)
    const pending = d.execute({ kind: 'live.take', reference: 'John 3:16' }, 'socket')
    let answered = false
    void pending.then(() => { answered = true })
    await new Promise((r) => setTimeout(r, 5))
    expect(answered).toBe(false)
    expect(d.snapshot().live).toBeNull()
    settle(null)
    const r = await pending
    expect(r.ok).toBe(true)
    if (r.ok) { expect(r.live?.book).toBe('John'); expect(r.snapshot.live?.book).toBe('John') }

    const refused = d.execute({ kind: 'live.take', reference: 'John 1:1' }, 'socket')
    settle({ error: 'EasyWorship still had "Edit Song" open after 45 s, so the show was dropped' })
    const no = await refused
    expect(no.ok).toBe(false)
    if (!no.ok) expect(no.error).toContain('Edit Song')
  })
})
