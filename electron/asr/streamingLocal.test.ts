import { EventEmitter } from 'node:events'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { feedAudioChunk } from './audioBus'
import { readingKeyterms } from './speechHints'
import { streamingProvider } from './streamingLocal'

const fork = vi.hoisted(() => vi.fn())
let language = 'en-NG'
vi.mock('electron', () => ({
  app: { getPath: () => '/profile', getAppPath: () => '/app' },
  utilityProcess: { fork },
}))
vi.mock('./speechLibrary', () => ({ ensureSpeechPack: async () => {} }))
vi.mock('./captureRoute', () => ({ requestCapture: vi.fn(), stopCapture: vi.fn() }))
vi.mock('../data/settings', () => ({ getSetting: () => language }))

afterEach(() => {
  language = 'en-NG'
  fork.mockReset()
})

function worker() {
  const child = Object.assign(new EventEmitter(), { postMessage: vi.fn(), kill: vi.fn() })
  fork.mockReturnValueOnce(child)
  return {
    child,
    ready: async () => {
      await Promise.resolve()
      child.emit('spawn')
      child.emit('message', { kind: 'ready' })
    },
    messages: () => child.postMessage.mock.calls.map(([message]) => message)
  }
}

describe('live reading vocabulary', () => {
  it('preserves the service vocabulary and excludes numbers and cues from reading text', () => {
    const service = ['Nahum', 'chapter', 'Ayotomiwa']
    expect(readingKeyterms(service, [
      'nahum', 'Stronghold', 'stronghold', 'in trouble', 'verse seven', 'twenty-nine',
      'First John', '1:7', 'next verse', 'previous', 'the', 'this is a whole line of verse text',
    ])).toBe('Nahum,chapter,Ayotomiwa,Stronghold,in trouble')
    expect(readingKeyterms(service, [])).toBe('Nahum,chapter,Ayotomiwa')
    const many = Array.from('abcdefghijklmnopqrstuvwxyz', letter => 'word' + letter)
    expect(readingKeyterms(service, many).split(',')).toEqual([...service, ...many.slice(0, 12)])
  })

  it('coalesces startup changes, updates on the same worker, then restores service terms', async () => {
    const { child, ready, messages } = worker()
    const provider = streamingProvider('moonshine-small', ['Nahum', 'Ayotomiwa'])
    provider.start(vi.fn())
    try {
      provider.setReadingHints?.(['shepherd'])
      provider.setReadingHints?.(['stronghold'])
      await ready()
      feedAudioChunk(Buffer.alloc(640))
      provider.setReadingHints?.(['stronghold', 'Nahum'])
      provider.setReadingHints?.(['refuge'])
      provider.setReadingHints?.([])
      child.emit('message', { kind: 'consumed', bytes: 640 })
      feedAudioChunk(Buffer.alloc(640))
      expect(fork).toHaveBeenCalledOnce()
      expect(messages().map(m => m.value ?? m.kind)).toEqual([
        'start', 'Nahum,Ayotomiwa,stronghold', 'audio', 'Nahum,Ayotomiwa,refuge', 'Nahum,Ayotomiwa', 'audio',
      ])
    } finally { provider.stop() }
    provider.setReadingHints?.(['mercy'])
    expect(messages()).toHaveLength(6)
  })

  it('never applies reading terms to another language or Nemotron', async () => {
    expect(streamingProvider('nemotron', []).setReadingHints).toBeUndefined()
    language = 'fr-FR'
    const { ready, messages } = worker()
    const provider = streamingProvider('moonshine-small', [])
    provider.start(vi.fn())
    try {
      provider.setReadingHints?.(['stronghold'])
      await ready()
      provider.setReadingHints?.(['refuge'])
      expect(messages().map(m => m.kind)).toEqual(['start'])
    } finally { provider.stop() }
  })
})
