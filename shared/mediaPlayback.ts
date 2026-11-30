/**
 * How a clip plays when it goes on the wall: on repeat or once, from where to
 * where, and how loud. EasyWorship, ProPresenter and MediaShout all keep this
 * on the media item; Trilorah's shelf card and run row carry it too, and the
 * output window applies it to the <video> it mounts. Everything optional —
 * a clip with no playback plays once, whole, at full volume, as before.
 */
export interface MediaPlayback {
  /** Start again when it ends. */
  loop?: boolean
  /** Seconds in from the start, and the second to stop (or loop) at. */
  start?: number
  end?: number
  /** 0–1. */
  volume?: number
  muted?: boolean
}

const seconds = (value: unknown): number | undefined => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.round(value * 1000) / 1000 : undefined

/** Whatever was stored or sent, reduced to a well-formed playback — or undefined when it says nothing. */
export function sanitizePlayback(value: unknown): MediaPlayback | undefined {
  if (!value || typeof value !== 'object') return undefined
  const raw = value as Record<string, unknown>
  const out: MediaPlayback = {}
  if (raw.loop === true) out.loop = true
  if (raw.muted === true) out.muted = true
  const start = seconds(raw.start), end = seconds(raw.end)
  if (start) out.start = start
  if (end !== undefined && end > (start ?? 0)) out.end = end
  if (typeof raw.volume === 'number' && Number.isFinite(raw.volume) && raw.volume >= 0 && raw.volume < 1) out.volume = Math.round(raw.volume * 100) / 100
  return Object.keys(out).length ? out : undefined
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** "on repeat · 0:05–1:30 · half volume", for a row or card. */
export function describePlayback(playback: MediaPlayback | undefined): string {
  if (!playback) return ''
  const parts: string[] = []
  if (playback.loop) parts.push('on repeat')
  if (playback.start !== undefined || playback.end !== undefined) parts.push(`${clock(playback.start ?? 0)}–${playback.end !== undefined ? clock(playback.end) : 'end'}`)
  if (playback.muted) parts.push('silent')
  else if (playback.volume !== undefined) parts.push(playback.volume === 0 ? 'silent' : playback.volume <= 0.5 ? 'half volume' : `${Math.round(playback.volume * 100)}% volume`)
  return parts.join(' · ')
}
