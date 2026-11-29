/*
 * What a timer face should read right now, extrapolated between engine
 * broadcasts.
 *
 * The store (electron/engine/timers.ts) emits on mutation and at phase
 * boundaries, never per tick, so every surface drawing a timer — the
 * dashboard tile, the HDMI timer output, the stage output's corner clock,
 * the standalone Stage Timer's control window and screen — carries the
 * number forward itself between broadcasts. Four hand-rolled copies of that
 * arithmetic had drifted apart (the corner clock had none at all and sat
 * frozen on its last snapshot); this is the one copy they all share, because
 * two screens in the same room must never disagree about the same clock.
 */
import { OVERRUN_CAP_MS } from './timerBounds'

export interface FaceSnapshotLike {
  state: 'stopped' | 'running' | 'paused'
  kind: 'countdown' | 'to-time' | 'elapsed'
  remainingMs: number
  extraSec?: number
  inExtension?: boolean
}

/**
 * The ms the face should show at `nowMs`, given a snapshot taken at
 * `takenAtMs`. Not running: the snapshot is already the truth, frozen.
 */
export function extrapolateFaceMs(t: FaceSnapshotLike, takenAtMs: number, nowMs: number = Date.now()): number {
  if (t.state !== 'running') return t.remainingMs
  const drift = Math.max(0, nowMs - takenAtMs)
  if (t.kind === 'elapsed') return t.remainingMs + drift

  const next = t.remainingMs - drift
  const grace = Math.max(0, t.extraSec ?? 0) * 1000
  /* Extrapolation stops at the extension boundary: the engine's boundary
     wake-up hands the face the extension's full value a moment later, and
     the number must not dip below zero and then snap up to 5:00. */
  if (!t.inExtension && grace > 0 && next < 0) return 0
  /* And it stops where the store stops (shared/timerBounds): the booth's
     tile and the preacher's wall must not disagree about how far over he is. */
  if (next < -OVERRUN_CAP_MS) return -OVERRUN_CAP_MS
  return next
}
