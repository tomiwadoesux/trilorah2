import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { feedAudioChunk, isWatchingForAudio, setAudioSink, stopWatchingForAudio, watchForAudio } from './audioBus'

describe('the watch for a capture that never starts', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { stopWatchingForAudio(); vi.useRealTimers() })

  it('asks again at the first mark and gives up at the second when no sound ever arrives', () => {
    const onSlow = vi.fn(), onNone = vi.fn()
    watchForAudio({ onSlow, onNone }, 15_000, 45_000)
    expect(isWatchingForAudio()).toBe(true)
    vi.advanceTimersByTime(14_999)
    expect(onSlow).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(onSlow).toHaveBeenCalledTimes(1)
    expect(onNone).not.toHaveBeenCalled()
    vi.advanceTimersByTime(30_000)
    expect(onNone).toHaveBeenCalledTimes(1)
    expect(isWatchingForAudio()).toBe(false)
  })

  it('ends the moment the first chunk arrives, and still feeds that chunk on', () => {
    const onSlow = vi.fn(), onNone = vi.fn(), sink = vi.fn()
    setAudioSink(sink)
    watchForAudio({ onSlow, onNone }, 15_000, 45_000)
    vi.advanceTimersByTime(700)
    feedAudioChunk(Buffer.from([1, 2]))
    expect(isWatchingForAudio()).toBe(false)
    expect(sink).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(60_000)
    expect(onSlow).not.toHaveBeenCalled()
    expect(onNone).not.toHaveBeenCalled()
  })

  it('a new watch replaces the old one, and stopping cancels both marks', () => {
    const first = { onSlow: vi.fn(), onNone: vi.fn() }, second = { onSlow: vi.fn(), onNone: vi.fn() }
    watchForAudio(first, 1_000, 2_000)
    watchForAudio(second, 1_000, 2_000)
    vi.advanceTimersByTime(2_500)
    expect(first.onSlow).not.toHaveBeenCalled()
    expect(second.onNone).toHaveBeenCalledTimes(1)
    watchForAudio(first, 1_000, 2_000)
    stopWatchingForAudio()
    vi.advanceTimersByTime(5_000)
    expect(first.onNone).not.toHaveBeenCalled()
  })
})
