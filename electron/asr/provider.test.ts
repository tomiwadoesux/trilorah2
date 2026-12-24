import { describe, it, expect, vi, afterEach } from 'vitest'
vi.mock('./deepgram', () => ({ startDeepgram: vi.fn(), stopDeepgram: vi.fn() }))
vi.mock('./whisperLocal', () => ({ startWhisperLocal: vi.fn(), stopWhisperLocal: vi.fn(), findWhisperModel: vi.fn() }))
vi.mock('./streamingLocal', () => ({
  streamingProvider: (id: string) => ({ id: id === 'nemotron' ? 'nemotron' : 'moonshine' })
}))
let gateOn = false
vi.mock('../cloud/serviceGate', () => ({ gateConfigured: () => gateOn }))
import { resolveASRProvider } from './provider'

afterEach(() => { vi.unstubAllEnvs(); gateOn = false })
describe('speech cost selection', () => {
  it('stays local by default even if cloud credentials exist', () => {
    vi.stubEnv('DEEPGRAM_API_KEY', 'test-key-not-a-credential')
    for (const selection of [undefined, '', 'offline', 'unknown']) expect(resolveASRProvider(selection).id).toBe('moonshine')
    expect(resolveASRProvider('offline', 'nemotron').id).toBe('nemotron')
    expect(resolveASRProvider('offline', 'whisper-small.en').id).toBe('whisper-local')
    expect(resolveASRProvider('whisper-local').id).toBe('whisper-local')
    expect(resolveASRProvider('deepgram').id).toBe('deepgram')
  })
  it('never requires a cloud key for offline speech', () => {
    vi.stubEnv('DEEPGRAM_API_KEY', '')
    expect(resolveASRProvider('deepgram').id).toBe('moonshine')
    expect(resolveASRProvider('deepgram', 'nemotron').id).toBe('nemotron')
  })
  it('a keyless build with a cloud project still offers deepgram (the gate holds the key)', () => {
    vi.stubEnv('DEEPGRAM_API_KEY', '')
    gateOn = true
    expect(resolveASRProvider('deepgram').id).toBe('deepgram')
    // Local stays the default either way.
    expect(resolveASRProvider(undefined).id).toBe('moonshine')
  })
})
