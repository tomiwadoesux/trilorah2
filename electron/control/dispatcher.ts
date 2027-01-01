import {
  parseControlCommand,
  type ControlCommand,
  type ControlEvent,
  type ControlResult,
  type ControlSnapshot,
  type ControlSongMatch,
  type ControlTarget,
  type ControlVerse,
} from '../../shared/control/schema'

/**
 * Executes control commands against the running engine and keeps the event
 * order. Framework-free: main.ts supplies a ControlHost of callbacks over
 * its existing functions, so this unit-tests with a fake host, and the
 * behavior clients see is exactly what the app's own buttons do.
 *
 * Honesty rule: a host callback returns what actually happened (the staged
 * verse, the verse now live, an error) — never a bare "the function ran".
 */
export interface ControlHost {
  listening(): boolean
  /** The speech engine and model in use, in one line (ControlSnapshot.speech). */
  speech?(): string
  /** Null when listening started (or already was); otherwise why not. */
  startListening(device?: string): string | null
  stopListening(): void
  /** The staged preview, or null when the reference could not be staged. */
  stageScripture(reference: string, version?: string): ControlVerse | null
  /** The verse now live, or null when nothing was promoted. */
  take(via: 'operator' | 'remote'): ControlVerse | null
  clearLive(): void
  next(): void
  previous(): void
  /** False when the state was refused (unknown or unchanged is fine = true). */
  setScreen(state: string): boolean
  /** Black/logo as one-button remotes press them: again restores the screen. */
  toggleScreen(state: 'black' | 'logo'): void
  /** Show the pop-up console window. */
  openConsole(): void
  screen(): string
  preview(): ControlVerse | null
  live(): ControlVerse | null
  /** Whose screen the commands move. Optional: a host with only its own wall has one target. */
  targets?(): ControlTarget[]
  target?(): string
  /** Null when switched; otherwise why not ("no app called that", "not verified"). */
  setTarget?(id: string): string | null
  /** The ♪ press: the last words heard (or these words) against the song library. Always Trilorah's own brain. */
  searchSongs?(words?: string): { heard: string; matches: ControlSongMatch[] }
  /** Stage a song by title on the current target; the error says why not. */
  stageSong?(title: string): { staged: ControlVerse } | { error: string }
  /** Write a song into the target app's own library (title, one slide per entry) and stage it; the error says why not. */
  addSong?(title: string, slides: string[]): { ok: true } | { error: string }
  /** Put back what Trilorah's verse replaced. Null when done; otherwise why not. */
  restore?(): string | null
  /** Whether spoken references are typed into the target as heard; with an argument, sets it. */
  follow?(on?: boolean): boolean
  /** Words fed in as if the preacher said them (final, or a partial still growing). */
  hear?(text: string, final: boolean): void
}

export type ControlVia = 'console' | 'socket' | 'remote'

export class ControlDispatcher {
  /** One runtime instance: clients use it to notice a restart. */
  readonly epoch = Date.now()
  private seq = 0
  private ops = 0
  private asrStatus: string | null = null
  private listeners = new Set<(event: ControlEvent) => void>()

  constructor(private readonly host: ControlHost) {}

  snapshot(): ControlSnapshot {
    return {
      epoch: this.epoch,
      seq: this.seq,
      target: this.host.target?.() ?? 'trilorah',
      listening: this.host.listening(),
      asrStatus: this.asrStatus,
      ...(this.host.speech ? { speech: this.host.speech() } : {}),
      preview: this.host.preview(),
      live: this.host.live(),
      screen: this.host.screen(),
      ...(this.host.follow ? { follow: this.host.follow() } : {}),
    }
  }

  /** Something happened in the engine; tell every subscribed client, in order. */
  event(channel: ControlEvent['channel'], payload: unknown): void {
    if (channel === 'asr') this.asrStatus = typeof payload === 'string' ? payload : null
    const event: ControlEvent = { epoch: this.epoch, seq: ++this.seq, at: Date.now(), channel, payload }
    for (const listener of this.listeners) {
      try { listener(event) } catch { /* one slow client is not everyone's problem */ }
    }
  }

  observe(listener: (event: ControlEvent) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  execute(raw: unknown, via: ControlVia): ControlResult {
    const op = `op_${this.epoch.toString(36)}_${++this.ops}`
    const command = parseControlCommand(raw)
    if (!command) return this.fail(op, 'not a command this protocol knows')
    try {
      return this.run(op, command, via)
    } catch (e) {
      return this.fail(op, e instanceof Error ? e.message : 'the command failed')
    }
  }

  private run(op: string, command: ControlCommand, via: ControlVia): ControlResult {
    switch (command.kind) {
      case 'status':
        return this.done(op)
      case 'listen.start': {
        const refused = this.host.startListening(command.device)
        return refused ? this.fail(op, refused) : this.done(op)
      }
      case 'listen.stop':
        this.host.stopListening()
        return this.done(op)
      case 'scripture.stage': {
        const staged = this.host.stageScripture(command.reference, command.version)
        return staged ? this.done(op, { staged }) : this.fail(op, `could not find "${command.reference}"${command.version ? ` in ${command.version}` : ''}`)
      }
      case 'live.take': {
        if (command.reference) {
          const staged = this.host.stageScripture(command.reference, command.version)
          if (!staged) return this.fail(op, `could not find "${command.reference}"${command.version ? ` in ${command.version}` : ''}`)
        }
        const live = this.host.take(via === 'console' ? 'operator' : 'remote')
        return live ? this.done(op, { live }) : this.fail(op, 'nothing is staged to take live')
      }
      case 'live.clear':
        this.host.clearLive()
        return this.done(op)
      case 'live.next':
        this.host.next()
        return this.done(op)
      case 'live.previous':
        this.host.previous()
        return this.done(op)
      case 'live.restore': {
        if (!this.host.restore) return this.fail(op, 'this screen cannot put back what was on before')
        const problem = this.host.restore()
        return problem ? this.fail(op, problem) : this.done(op)
      }
      case 'target.follow':
        if (!this.host.follow) return this.fail(op, 'this screen has no app to follow into')
        this.host.follow(command.on)
        return this.done(op)
      case 'transcript.hear':
        if (!this.host.hear) return this.fail(op, 'this engine cannot be spoken to by text')
        this.host.hear(command.text, command.final !== false)
        return this.done(op)
      case 'screen.set':
        return this.host.setScreen(command.state) ? this.done(op) : this.fail(op, `the wall cannot show "${command.state}" right now`)
      case 'screen.toggle':
        this.host.toggleScreen(command.state)
        return this.done(op)
      case 'console.open':
        this.host.openConsole()
        return this.done(op)
      case 'target.list':
        return this.done(op, { targets: this.host.targets?.() ?? [{ id: 'trilorah', name: 'Trilorah' }] })
      case 'target.set': {
        if (!this.host.setTarget) return command.id === 'trilorah' ? this.done(op) : this.fail(op, 'this Trilorah can only move its own wall')
        const refused = this.host.setTarget(command.id)
        return refused ? this.fail(op, refused) : this.done(op)
      }
      case 'song.search': {
        if (!this.host.searchSongs) return this.fail(op, 'this Trilorah cannot search songs by command yet')
        const found = this.host.searchSongs(command.words)
        return found.heard
          ? this.done(op, { songs: found })
          : this.fail(op, 'nothing has been heard yet — say (or pass) a few words of the song')
      }
      case 'song.stage': {
        if (!this.host.stageSong) return this.fail(op, 'this Trilorah cannot stage songs by command yet')
        const staged = this.host.stageSong(command.title)
        return 'error' in staged ? this.fail(op, staged.error) : this.done(op, { staged: staged.staged })
      }
      case 'song.add': {
        if (!this.host.addSong) return this.fail(op, 'this screen cannot take a new song by command')
        const added = this.host.addSong(command.title, command.slides)
        return 'error' in added ? this.fail(op, added.error) : this.done(op)
      }
    }
  }

  private done(op: string, extra: { staged?: ControlVerse; live?: ControlVerse; targets?: ControlTarget[]; songs?: { heard: string; matches: ControlSongMatch[] } } = {}): ControlResult {
    return { ok: true, op, snapshot: this.snapshot(), ...extra }
  }

  private fail(op: string, error: string): ControlResult {
    return { ok: false, op, error, snapshot: this.snapshot() }
  }
}
