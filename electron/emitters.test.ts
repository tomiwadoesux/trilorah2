import { describe, expect, it, vi } from 'vitest'

const { send } = vi.hoisted(() => ({ send: vi.fn() }))
vi.mock('electron', () => ({ BrowserWindow: { getAllWindows: () => [{ isDestroyed: () => false, webContents: { send } }] } }))
import { emitTranscript, emitTranscriptLine, setEmitterTap } from './emitters'

describe('transcript display capitalization', () => {
  it('keeps a display correction separate from the transcript used by listeners', () => {
    const tap = vi.fn()
    setEmitterTap(tap)
    try {
      const text = 'all these tins shall be added'
      const caption = 'all these things shall be added'
      emitTranscriptLine(text, true, caption)
      expect(send).toHaveBeenCalledWith('on-transcript-line', { text, isFinal: true, caption })
      expect(tap).toHaveBeenCalledWith('on-transcript-line', { text, isFinal: true })
    } finally { setEmitterTap(null) }
  })
  it('formats displayed names while leaving the raw transcript event intact', () => {
    const text = 'jesus spoke of god and the holy spirit; elohim is faithful'
    emitTranscriptLine(text, true)
    expect(send).toHaveBeenCalledWith('on-transcript-line', { text: 'Jesus spoke of God and the Holy Spirit; Elohim is faithful', isFinal: true })
    emitTranscript(text)
    expect(send).toHaveBeenCalledWith('on-transcript-update', text)
  })
})
