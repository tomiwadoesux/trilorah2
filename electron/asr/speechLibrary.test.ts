import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import os from 'node:os'
import { speechInstallBytes, type LocalSpeechId, type SpeechSelection } from '../../shared/speechModels'
import type { LanguageChoices } from '../../shared/serviceLanguage'

let settings: SpeechSelection & { engineLanguage: string; displayVersion: string; languageChoices: LanguageChoices }
let hasRuntime = true
let speedRatio = 0.1
const local = new Set<LocalSpeechId>()
const fetchPack = vi.fn()
vi.mock('../data/settings', () => ({
  getAllSettings: () => settings,
  getStore: () => ({ set: (next: SpeechSelection) => Object.assign(settings, next) }),
  setSetting: (_key: 'asrProvider', provider: string) => { settings.asrProvider = provider },
}))
vi.mock('../cloud/serviceGate', () => ({ gateConfigured: () => false }))
vi.mock('./offlineRuntime', () => ({ whisperBinaryPath: () => '/test/whisper' }))
vi.mock('./speechFiles', async (importOriginal) => ({
  ...await importOriginal<typeof import('./speechFiles')>(),
  isInstalled: (_root: string, id: LocalSpeechId) => local.has(id),
  downloadPack: (...args: unknown[]) => fetchPack(...args),
}))
vi.mock('./speechProcess', () => ({
  speechRoot: () => '/test/models',
  supportsMoonshine: () => hasRuntime,
  streamingConfig: () => ({}),
  startSpeechProcess: (_config: unknown, session: { result: (check: { text: string; ratio: number }) => void }) =>
    session.result({ text: 'Proverbs chapter 3 verse 5', ratio: speedRatio }),
}))

import { changeServiceLanguage, configuredOffline, libraryState, recommendation, reportSpeechBacklog, speechAction, speechBusy } from './speechLibrary'
import { speechBytes } from './speechFiles'

beforeEach(() => {
  vi.stubEnv('DEEPGRAM_API_KEY', '')
  vi.spyOn(os, 'totalmem').mockReturnValue(8 * 1024 ** 3)
  vi.spyOn(os, 'availableParallelism').mockReturnValue(8)
  settings = { asrProvider: 'offline', asrLanguage: 'en-US', engineLanguage: 'en', displayVersion: 'KJV', languageChoices: {} }
  local.clear()
  fetchPack.mockReset()
  hasRuntime = true
  speedRatio = 0.1
})
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks() })

describe('first offline download', () => {
  const stats = { memoryGiB: 8, processors: 8, freeBytes: null }
  it('prefers an available runtime for the selected language', () => {
    expect(recommendation('en-US', true, stats)).toMatchObject({ recommended: 'moonshine-small', computer: { reason: 'hardware' } })
    expect(recommendation('en-GB', false, stats)).toMatchObject({ recommended: 'whisper-base.en', computer: { reason: 'runtime' } })
    expect(recommendation('es-419', true, stats)).toMatchObject({ recommended: 'whisper-base', computer: { reason: 'language' } })
  })

  it('accounts for memory, processors and actual free disk space', () => {
    for (const limited of [{ memoryGiB: 4 }, { processors: 2 }]) {
      expect(recommendation('en', true, { ...stats, ...limited })).toMatchObject({ recommended: 'moonshine-tiny', computer: { reason: 'limited' } })
    }
    const full = { ...stats, freeBytes: 1024 }
    expect(recommendation('en', true, full)).toMatchObject({ recommended: 'moonshine-tiny', computer: { reason: 'space' } })
    local.add('moonshine-small')
    expect(recommendation('en', true, full).recommended).toBe('moonshine-small')
  })

  it('keeps storage advice separate from RAM and avoids changing the recommendation mid-download', async () => {
    const required = speechInstallBytes(speechBytes('moonshine-small'))
    const advice = (freeBytes: number) => recommendation('en', true, { ...stats, freeBytes })
    expect(advice(required).recommended).toBe('moonshine-small')
    expect(advice(required - 1)).toMatchObject({ recommended: 'moonshine-tiny', computer: { reason: 'space', memoryGiB: 8, processors: 8 } })
    fetchPack.mockImplementationOnce(() => { expect(advice(required - 1).recommended).toBe('moonshine-small') })
    await speechAction('download', 'moonshine-small', false)
    expect(fetchPack).toHaveBeenCalledOnce()
  })

  it.each(['ENOSPC', 'EDQUOT'])('gives storage guidance if setup runs out of space (%s)', async code => {
    fetchPack.mockRejectedValueOnce(Object.assign(new Error(), { code }))
    await expect(speechAction('download', 'moonshine-small', false)).rejects.toThrow(/Free up space on the drive/)
    expect(speechBusy()).toBe(false)
  })

  it('uses the visible recommendation for first listen and keeps it when downloading an alternative', async () => {
    vi.mocked(os.availableParallelism).mockReturnValue(2)
    expect(configuredOffline()).toBe('moonshine-tiny')
    expect(libraryState(false)).toMatchObject({ recommended: 'moonshine-tiny', offline: 'moonshine-tiny' })
    local.add('moonshine-tiny')
    fetchPack.mockImplementationOnce(() => local.add('moonshine-small'))
    await speechAction('download', 'moonshine-small', false)
    expect(configuredOffline()).toBe('moonshine-tiny')
    await speechAction('use', 'moonshine-small', false)
    expect(configuredOffline()).toBe('moonshine-small')
  })
})

describe('service language', () => {
  const versions = ['KJV', 'BSB', 'RVR', 'AA', 'APEE', 'CUV']
  it('restores Bible, dialect and local model per language without a download', () => {
    Object.assign(settings, { asrLanguage: 'en-GB', displayVersion: 'BSB', offlineSpeechModel: 'moonshine-medium' })
    local.add('moonshine-medium')
    local.add('whisper-small')
    changeServiceLanguage('es', versions, false)
    expect(settings).toMatchObject({ asrLanguage: 'es', engineLanguage: 'es', displayVersion: 'RVR', offlineSpeechModel: 'whisper-small' })
    settings.asrLanguage = 'es-419'
    settings.displayVersion = 'KJV'
    changeServiceLanguage('en', versions, false)
    expect(settings).toMatchObject({ asrLanguage: 'en-GB', displayVersion: 'BSB', offlineSpeechModel: 'moonshine-medium' })
    changeServiceLanguage('es', versions, false)
    expect(settings).toMatchObject({ asrLanguage: 'es-419', displayVersion: 'KJV', offlineSpeechModel: 'whisper-small', asrProvider: 'offline' })
    expect(fetchPack).not.toHaveBeenCalled()
  })

  it('keeps the last available Bible if the translation is missing and retains a deliberate cloud choice', () => {
    settings.asrProvider = 'deepgram'
    changeServiceLanguage('pt', versions, false)
    expect(settings).toMatchObject({ asrLanguage: 'pt-BR', displayVersion: 'AA', offlineSpeechModel: 'whisper-base' })
    changeServiceLanguage('hi', versions, false)
    expect(settings).toMatchObject({ engineLanguage: 'hi', displayVersion: 'AA', asrProvider: 'deepgram' })
    changeServiceLanguage('zh', ['KJV'], false)
    expect(settings).toMatchObject({ asrLanguage: 'zh-CN', displayVersion: 'KJV' })
    changeServiceLanguage('fr', versions, false)
    expect(settings.displayVersion).toBe('APEE')
  })

  it('does not write while listening, training or using an unknown preset', () => {
    expect(() => changeServiceLanguage('es', versions, true)).toThrow('Stop listening')
    expect(() => changeServiceLanguage('other', versions, false)).toThrow('available')
    expect(settings).toMatchObject({ engineLanguage: 'en', languageChoices: {} })
  })
})

describe('speech library', () => {
  it('only activates installed models and requires a separate opt-in for cloud', async () => {
    expect(configuredOffline()).toBe('moonshine-small')
    await expect(speechAction('use', 'moonshine-medium', false)).rejects.toThrow('Download')
    await expect(speechAction('cloud', undefined, false)).rejects.toThrow('not configured')
    local.add('moonshine-tiny')
    vi.stubEnv('DEEPGRAM_API_KEY', 'mock')
    await speechAction('use', 'moonshine-tiny', false)
    expect(libraryState(false)).toMatchObject({ cloud: false, cloudAvailable: true, offline: 'moonshine-tiny' })
    await speechAction('cloud', undefined, false)
    expect(libraryState(false).cloud).toBe(true)
    await speechAction('offline', undefined, false)
    expect(configuredOffline()).toBe('moonshine-tiny')
    expect(fetchPack).not.toHaveBeenCalled()
  })

  it('protects the current choice, active services and training', async () => {
    local.add('moonshine-small')
    await expect(speechAction('remove', 'moonshine-small', false)).rejects.toThrow('Choose another')
    for (const action of ['test', 'use', 'download', 'remove', 'offline', 'cloud'] as const) {
      await expect(speechAction(action, 'moonshine-small', true)).rejects.toThrow('Stop listening')
    }
    expect(fetchPack).not.toHaveBeenCalled()
  })

  it('keeps unavailable installations removable and rejects use with the wrong language', async () => {
    settings.asrLanguage = 'es'
    local.add('moonshine-small')
    expect(configuredOffline()).toBe('whisper-base')
    expect(libraryState(false).packs.find(p => p.id === 'moonshine-small')?.unavailable).toMatch(/English/)
    await expect(speechAction('use', 'moonshine-small', false)).rejects.toThrow('English')
    local.add('whisper-medium')
    await speechAction('use', 'whisper-medium', false)
    expect(settings.whisperModelSize).toBe('medium')
    settings.asrLanguage = 'en-GB'
    expect(configuredOffline()).toBe('whisper-medium.en')
    settings.offlineSpeechModel = 'moonshine-small'
    hasRuntime = false
    expect(configuredOffline()).toBe('whisper-medium.en')
  })

  it('reports a single download and allows canceling first launch while the listener is starting', async () => {
    fetchPack.mockImplementationOnce((_root, _id, signal, progress) => new Promise((_resolve, reject) => {
      progress(34)
      signal.addEventListener('abort', () => reject(signal.reason))
    }))
    const download = speechAction('download', 'moonshine-small', false)
    expect(libraryState(false).job).toEqual({ kind: 'download', id: 'moonshine-small', progress: 34 })
    expect(() => changeServiceLanguage('fr', ['KJV', 'APEE'], false)).toThrow('speech setup')
    await expect(speechAction('download', 'moonshine-tiny', false)).rejects.toThrow('Wait')
    await speechAction('cancel', 'moonshine-small', true)
    await expect(download).rejects.toThrow('canceled')
    expect(speechBusy()).toBe(false)
  })

  it('advises Tiny when the measured speed leaves too little headroom without switching automatically', async () => {
    local.add('moonshine-small')
    speedRatio = 0.95
    await speechAction('test', 'moonshine-small', false)
    expect(libraryState(false)).toMatchObject({ recommended: 'moonshine-tiny', offline: 'moonshine-small' })
    speedRatio = 0.15
    await speechAction('test', 'moonshine-small', false)
    expect(libraryState(false).recommended).toBe('moonshine-small')
  })

  it('gives a live backlog priority over a fast sample until the operator checks again', async () => {
    local.add('moonshine-small')
    await speechAction('test', 'moonshine-small', false)
    reportSpeechBacklog('moonshine-small')
    expect(libraryState(false)).toMatchObject({ recommended: 'moonshine-tiny', offline: 'moonshine-small', computer: { reason: 'backlog' } })
    await speechAction('test', 'moonshine-small', false)
    expect(libraryState(false)).toMatchObject({ recommended: 'moonshine-small', computer: { reason: 'sample' } })
  })
})
