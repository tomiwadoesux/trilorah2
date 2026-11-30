import { describe, expect, it } from 'vitest'
import { describePlayback, sanitizePlayback } from './mediaPlayback'

describe('media playback', () => {
  it('keeps only what is well-formed and says nothing for the default', () => {
    expect(sanitizePlayback(undefined)).toBeUndefined()
    expect(sanitizePlayback({})).toBeUndefined()
    expect(sanitizePlayback({ loop: false, volume: 1, start: 0 })).toBeUndefined()
    expect(sanitizePlayback({ loop: true, start: 5.0004, end: 90, volume: 0.5, muted: 'yes' })).toEqual({ loop: true, start: 5, end: 90, volume: 0.5 })
    // An end before the start is no end at all; a negative volume is ignored.
    expect(sanitizePlayback({ start: 10, end: 4, volume: -1 })).toEqual({ start: 10 })
  })
  it('describes a clip’s playback in words', () => {
    expect(describePlayback(undefined)).toBe('')
    expect(describePlayback({ loop: true })).toBe('on repeat')
    expect(describePlayback({ start: 5, end: 90, volume: 0.5 })).toBe('0:05–1:30 · half volume')
    expect(describePlayback({ loop: true, start: 65, muted: true })).toBe('on repeat · 1:05–end · silent')
  })
})
