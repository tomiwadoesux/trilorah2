import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { offlineSelection, speechInstallBytes, speechSpaceWarning, speechStorage, whisperId } from '../../shared/speechModels'
import { speechHints } from './speechHints'
import { downloadPack, freeSpeechBytes, isInstalled, isSpeechId, packLocation, speechBytes, speechIds } from './speechFiles'
import type { RunSegment } from '../../shared/operatorRun'

describe('offline choices', () => {
  it('starts on Small for English and keeps the offline choice when cloud is active', () => {
    expect(offlineSelection({})).toBe('moonshine-small')
    expect(offlineSelection({ asrLanguage: 'en-GB', asrProvider: 'deepgram', offlineSpeechModel: 'moonshine-tiny' })).toBe('moonshine-tiny')
    expect(offlineSelection({ asrProvider: 'whisper-local', whisperModelSize: 'small' })).toBe('whisper-small.en')
    expect(offlineSelection({ offlineSpeechModel: 'whisper-medium.en' })).toBe('whisper-medium.en')
    expect(offlineSelection({}, false)).toBe('whisper-base.en')
  })

  it('uses a compatible model when the language changes', () => {
    expect(offlineSelection({ asrLanguage: 'es-419' })).toBe('whisper-base')
    expect(offlineSelection({ asrLanguage: 'fr', offlineSpeechModel: 'whisper-small.en' })).toBe('whisper-small')
    expect(offlineSelection({ asrLanguage: 'fr', offlineSpeechModel: 'nemotron' })).toBe('nemotron')
    expect(offlineSelection({ asrLanguage: 'el-GR', offlineSpeechModel: 'nemotron' })).toBe('whisper-base')
    expect(whisperId('medium', 'en_GB')).toBe('whisper-medium.en')
    expect(whisperId('small', 'es')).toBe('whisper-small')
  })
})

describe('service vocabulary', () => {
  it('hints English reference cues locally without biasing any particular number', () => {
    const { local, cloud } = speechHints([], null, null, true)
    expect(local).toEqual(expect.arrayContaining(['chapter', 'verse', 'in verse', 'from verse', 'at verse']))
    expect(local.some(term => /^(?:chapter|verse) \w+$/.test(term))).toBe(false)
    expect(cloud).not.toContain('in verse')
    expect(speechHints([], null, null, false).local).not.toContain('in verse')
  })
  it('uses scripture names and profile vocabulary but keeps names from notes and service items offline', () => {
    const run: RunSegment[] = [{ key: 's', type: 'sermon', label: 'Message', items: [
      { key: 'v', source: 'scripture', label: 'John', quote: 'Nathanael walked' },
      { key: 'n', source: 'note', label: 'Rebekah' },
      { key: 'm', source: 'media', label: 'Camera' },
    ] }]
    const hints = speechHints(['Bethel House', 'bethel house', 'Romans'], run, { points: [{ title: 'Jericho', content: 'Shunammite' }] }, true, ['John 3:16'])
    expect(hints.cloud).toEqual(expect.arrayContaining(['Genesis', 'First Corinthians', 'Revelation', 'Mephibosheth', 'Bethel House']))
    expect(hints.cloud.filter(t => t.toLowerCase() === 'bethel house')).toHaveLength(1)
    for (const name of ['Nathanael', 'Rebekah', 'Jericho', 'Shunammite']) {
      expect(hints.cloud).not.toContain(name)
      expect(hints.local).toContain(name)
    }
    expect(hints.local).not.toContain('Camera')
    expect(hints.local).toContain('John 3 verse 16')
    expect(hints.cloud).not.toContain('John 3 verse 16')
    expect(speechHints(['Église'], null, null, false).cloud).toEqual(['Église'])
  })
})

describe('local model files', () => {
  let folder: string | undefined
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    if (folder) fs.rmSync(folder, { recursive: true, force: true })
    folder = undefined
  })

  it('reads available blocks on the models volume, using the parent only before creation', () => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'speech-test-'))
    const models = path.join(folder, 'models')
    const stats = vi.spyOn(fs, 'statfsSync')
    stats.mockImplementationOnce(() => { throw Object.assign(new Error(), { code: 'ENOENT' }) })
      .mockReturnValue({ type: 1, bsize: 4096, blocks: 1000, bfree: 500, bavail: 20, files: 100, ffree: 50 })
    expect(freeSpeechBytes(models)).toBe(20 * 4096)
    expect(stats.mock.calls.map(args => args[0])).toEqual([models, folder])
    stats.mockClear().mockImplementation(() => { throw Object.assign(new Error(), { code: 'EACCES' }) })
    expect(freeSpeechBytes(models)).toBeNull()
    expect(stats).toHaveBeenCalledTimes(1)
  })

  it('uses decimal storage units and rounds the shortfall up at the installation boundary', () => {
    const bytes = 142_465_862
    const required = speechInstallBytes(bytes)
    expect(required).toBe(bytes + 64 * 1024 ** 2)
    expect(speechStorage(3_459_900_000, 'free')).toBe('3.45 GB')
    expect(speechStorage(900_000, 'free')).toBe('Less than 1 MB')
    expect(speechStorage(0, 'free')).toBe('0 MB')
    expect(speechSpaceWarning(bytes, null)).toBeNull()
    expect(speechSpaceWarning(bytes, required)).toBeNull()
    expect(speechSpaceWarning(bytes, required - 1)).toContain('another 1 MB')
    expect(speechSpaceWarning(bytes, 150_000_000)).toMatch(/another 60 MB.*210 MB free/)
  })

  it('rechecks disk space before transfer without blocking downloads on an unsupported filesystem', async () => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'speech-test-'))
    const stats = vi.spyOn(fs, 'statfsSync').mockReturnValue({ type: 1, bsize: 4096, blocks: 1000, bfree: 500, bavail: 0, files: 100, ffree: 50 })
    const transfer = vi.fn(async () => new Response(null, { status: 503 }))
    vi.stubGlobal('fetch', transfer)
    const download = () => downloadPack(folder!, 'moonshine-small', new AbortController().signal, vi.fn())
    await expect(download()).rejects.toThrow(/Not enough storage for Moonshine Small.*Free up another/)
    expect(transfer).not.toHaveBeenCalled()
    stats.mockImplementation(() => { throw Object.assign(new Error(), { code: 'ENOSYS' }) })
    await expect(download()).rejects.toThrow('HTTP 503')
    expect(transfer).toHaveBeenCalledOnce()
    expect(fs.readdirSync(folder)).toEqual([])
  })

  it('only resolves known IDs and all packs have a distinct target and usable size', () => {
    expect(speechIds).toHaveLength(10)
    expect(new Set(speechIds.map(id => packLocation('models', id))).size).toBe(speechIds.length)
    for (const id of speechIds) expect(speechBytes(id)).toBeGreaterThan(40_000_000)
    for (const id of ['../etc', '__proto__', 'constructor', '', null]) expect(isSpeechId(id)).toBe(false)
    expect(() => packLocation('models', '../x' as never)).toThrow('Unknown speech model')
  })

  it('discards a bad digest even when the downloaded file has the expected length', async () => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'speech-test-'))
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new Uint8Array(1319616))))
    await expect(downloadPack(folder, 'moonshine-tiny', new AbortController().signal, vi.fn())).rejects.toThrow('verification')
    expect(isInstalled(folder, 'moonshine-tiny')).toBe(false)
    expect(fs.readdirSync(folder)).toEqual([])
  })

  it('cancels without leaving partial files or deleting an earlier copy', async () => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'speech-test-'))
    const original = packLocation(folder, 'whisper-base.en')
    fs.writeFileSync(original, 'earlier file')
    const controller = new AbortController()
    vi.stubGlobal('fetch', vi.fn(async () => { controller.abort(); return new Response('partial') }))
    await expect(downloadPack(folder, 'whisper-base.en', controller.signal, vi.fn())).rejects.toThrow()
    expect(fs.readFileSync(original, 'utf8')).toBe('earlier file')
    expect(fs.readdirSync(folder)).toHaveLength(1)
  })
})
