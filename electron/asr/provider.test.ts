import { describe, it, expect, vi, afterEach } from 'vitest'
vi.mock('./deepgram', () => ({ startDeepgram: vi.fn(), stopDeepgram: vi.fn() }))
vi.mock('./whisperLocal', () => ({ startWhisperLocal: vi.fn(), stopWhisperLocal: vi.fn(), findWhisperModel: vi.fn() }))
let gateOn = false
vi.mock('../cloud/serviceGate', () => ({ gateConfigured: () => gateOn }))
import { resolveASRProvider } from './provider'

afterEach(() => { vi.unstubAllEnvs(); gateOn = false })
describe('speech cost selection', () => {
  it('chooses the cloud by default when the church has its own key, and local when it does not', () => {
    // 2026-12-06: the owner's rehearsal had a key in place and still ran on local Whisper, which could not keep up.
    vi.stubEnv('DEEPGRAM_API_KEY', 'test-key-not-a-credential')
    for (const selection of ['auto', undefined, '', 'unknown']) expect(resolveASRProvider(selection).id).toBe('deepgram')
    expect(resolveASRProvider('deepgram').id).toBe('deepgram')
    // An explicit choice of local is kept even with a key.
    expect(resolveASRProvider('whisper-local').id).toBe('whisper-local')
    vi.stubEnv('DEEPGRAM_API_KEY', '')
    for (const selection of ['auto', undefined, '']) expect(resolveASRProvider(selection).id).toBe('whisper-local')
  })
  it('never requires a cloud key for offline speech', () => {
    vi.stubEnv('DEEPGRAM_API_KEY', '')
    expect(resolveASRProvider('deepgram').id).toBe('whisper-local')
  })
  it('a keyless build with a cloud project offers deepgram only when chosen (the gate holds the key)', () => {
    vi.stubEnv('DEEPGRAM_API_KEY', '')
    gateOn = true
    expect(resolveASRProvider('deepgram').id).toBe('deepgram')
    // The gate alone does not move a church to the cloud: that costs the project, so it stays their choice.
    expect(resolveASRProvider('auto').id).toBe('whisper-local')
  })
})
