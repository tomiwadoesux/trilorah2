import { describe, it, expect, vi, afterEach } from 'vitest'
vi.mock('./deepgram', () => ({ startDeepgram: vi.fn(), stopDeepgram: vi.fn() }))
vi.mock('./whisperLocal', () => ({ startWhisperLocal: vi.fn(), stopWhisperLocal: vi.fn(), findWhisperModel: vi.fn() }))
let gateOn = false
vi.mock('../cloud/serviceGate', () => ({ gateConfigured: () => gateOn }))
import { resolveASRProvider } from './provider'

afterEach(() => { vi.unstubAllEnvs(); gateOn = false })
describe('speech cost selection', () => {
  it('stays local by default even if cloud credentials exist', () => {
    vi.stubEnv('DEEPGRAM_API_KEY', 'test-key-not-a-credential')
    for (const selection of [undefined, '', 'whisper-local', 'unknown']) expect(resolveASRProvider(selection).id).toBe('whisper-local')
    expect(resolveASRProvider('deepgram').id).toBe('deepgram')
  })
  it('never requires a cloud key for offline speech', () => {
    vi.stubEnv('DEEPGRAM_API_KEY', '')
    expect(resolveASRProvider('deepgram').id).toBe('whisper-local')
  })
  it('a keyless build with a cloud project still offers deepgram (the gate holds the key)', () => {
    vi.stubEnv('DEEPGRAM_API_KEY', '')
    gateOn = true
    expect(resolveASRProvider('deepgram').id).toBe('deepgram')
    // Local stays the default either way.
    expect(resolveASRProvider(undefined).id).toBe('whisper-local')
  })
})
