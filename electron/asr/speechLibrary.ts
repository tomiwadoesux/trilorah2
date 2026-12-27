import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import {
  DEFAULT_DEEPGRAM_MODEL, DEFAULT_SPEECH_MODEL, englishSpeech, isDeepgramModel, offlineSelection, speechInstallBytes, supportsNemotron, whisperId,
  type ComputerCheck, type LocalSpeechId, type SpeechAction, type SpeechLibrary, type SpeechPack, type StreamingId, type WhisperSize
} from '../../shared/speechModels'
import { currentServiceLanguage, serviceLanguages } from '../../shared/serviceLanguage'
import { getAllSettings, getStore, setSetting } from '../data/settings'
import { gateConfigured } from '../cloud/serviceGate'
import { downloadPack, freeSpeechBytes, isInstalled, isSpeechId, packLocation, speechBytes, speechIds, speechName } from './speechFiles'
import { sampleFile, speechRoot, startSpeechProcess, streamingConfig, supportsMoonshine } from './speechProcess'
import { cleanWhisperStdout, whisperArgs } from './whisperOutput'
import { ensureOfflineRuntime, whisperBinaryPath } from './offlineRuntime'
import { speechHints } from './speechHints'

let job: SpeechLibrary['job']
let abort: AbortController | undefined
const checks = new Map<LocalSpeechId, NonNullable<SpeechPack['check']>>()
// A live failure is stronger evidence than a short sample. Keep it for
// this app session until the operator checks that model again.
const backlogged = new Set<LocalSpeechId>()
export function reportSpeechBacklog(id: StreamingId) {
  backlogged.add(id)
}

function computerStats() {
  return { memoryGiB: os.totalmem() / 1024 ** 3, processors: os.availableParallelism(), freeBytes: freeSpeechBytes(speechRoot()) }
}

export function recommendation(language: string, moonshine: boolean, stats = computerStats()) {
  const computer: ComputerCheck = { ...stats, reason: 'hardware' }
  let recommended: LocalSpeechId = DEFAULT_SPEECH_MODEL
  const small = checks.get(DEFAULT_SPEECH_MODEL)
  if (!englishSpeech(language) || !moonshine) {
    computer.reason = englishSpeech(language) ? 'runtime' : 'language'
    recommended = whisperId('base', language)
  } else if (backlogged.has(DEFAULT_SPEECH_MODEL)) {
    computer.reason = 'backlog'
    recommended = 'moonshine-tiny'
  } else if (small) {
    computer.reason = 'sample'
    if (!small.text || small.ratio > 0.7) recommended = 'moonshine-tiny'
  } else if (stats.memoryGiB < 6 || stats.processors < 4) {
    computer.reason = 'limited'
    recommended = 'moonshine-tiny'
  } else if (stats.freeBytes !== null && stats.freeBytes < speechInstallBytes(speechBytes(DEFAULT_SPEECH_MODEL)) &&
    // A download already in progress has reserved some of its own space.
    !(job?.kind === 'download' && job.id === DEFAULT_SPEECH_MODEL) &&
    !isInstalled(speechRoot(), DEFAULT_SPEECH_MODEL)) {
    computer.reason = 'space'
    recommended = 'moonshine-tiny'
  }
  return { recommended, computer }
}

// First listen and training should fetch the same pack the setup screen
// recommends. Never replace a working installation after a speed check.
function initialChoice(settings: ReturnType<typeof getAllSettings>, moonshine: boolean, recommended: LocalSpeechId) {
  const choice = offlineSelection(settings, moonshine)
  return choice === DEFAULT_SPEECH_MODEL && recommended === 'moonshine-tiny' &&
    !isInstalled(speechRoot(), choice) ? recommended : choice
}

export function configuredOffline() {
  const settings = getAllSettings()
  const moonshine = supportsMoonshine()
  return initialChoice(settings, moonshine, recommendation(settings.asrLanguage || 'en-US', moonshine).recommended)
}

export function speechBusy() { return !!job }

export async function ensureSpeechPack(id: LocalSpeechId, status?: (message: string) => void) {
  const needsRuntime = id.startsWith('whisper-') && !whisperBinaryPath()
  if (!needsRuntime && isInstalled(speechRoot(), id)) return
  if (job) throw new Error('Wait for the speech model check or download to finish.')
  const controller = new AbortController()
  abort = controller
  job = { id, kind: 'download', progress: 0 }
  const update = (progress: number) => {
    if (job) job.progress = progress
    status?.('Downloading ' + speechName(id) + ' — ' + progress + '%')
  }
  try {
    if (needsRuntime) await ensureOfflineRuntime(message => status?.(message))
    controller.signal.throwIfAborted()
    update(0)
    await downloadPack(speechRoot(), id, controller.signal, update)
  } catch (error) {
    if (controller.signal.aborted) throw new Error('Speech download canceled.')
    const code = (error as NodeJS.ErrnoException | null)?.code
    if (code === 'ENOSPC' || code === 'EDQUOT') {
      throw new Error('Storage ran out during setup. Free up space on the drive for speech models and try again.')
    }
    if (error instanceof TypeError) throw new Error('Check your connection and try the speech download again.')
    throw error
  } finally { job = undefined; abort = undefined }
}

async function testPack(id: LocalSpeechId) {
  if (!isInstalled(speechRoot(), id)) throw new Error('Download this model before testing it.')
  job = { id, kind: 'test', progress: 0 }
  try {
    if (id.startsWith('whisper-')) {
      const binary = whisperBinaryPath() ?? await ensureOfflineRuntime(() => {})
      const wavPath = sampleFile()
      const seconds = fs.statSync(wavPath).size / 32000
      const start = performance.now()
      const { stdout } = await promisify(execFile)(binary, whisperArgs({
        modelPath: packLocation(speechRoot(), id), wavPath, language: 'en', threads: Math.max(1, Math.min(4, os.cpus().length - 2)),
      }), { cwd: path.dirname(binary), windowsHide: true, timeout: 60000 })
      checks.set(id, { text: cleanWhisperStdout(stdout), ratio: (performance.now() - start) / 1000 / seconds })
    } else {
      const config = streamingConfig(id as StreamingId, 'en', speechHints([], null, null, true).local)
      const result = await new Promise<NonNullable<SpeechPack['check']>>((resolve, reject) => {
        startSpeechProcess(config, { result: resolve, error: reject })
      })
      checks.set(id, result)
      backlogged.delete(id)
    }
  } finally { job = undefined }
}

export function libraryState(listening: boolean): SpeechLibrary {
  const settings = getAllSettings()
  const language = settings.asrLanguage || 'en-US'
  const english = englishSpeech(language)
  const moonshine = supportsMoonshine()
  const { recommended, computer } = recommendation(language, moonshine)
  const offline = initialChoice(settings, moonshine, recommended)
  const packs = speechIds.map(id => {
    const installed = isInstalled(speechRoot(), id)
    let unavailable: string | undefined
    if (id === 'nemotron' && !supportsNemotron(language)) unavailable = 'Choose a supported speech language first.'
    else if (id.startsWith('moonshine-') && !moonshine) unavailable = 'Moonshine is unavailable on this computer.'
    else if (!english && (id.startsWith('moonshine-') || id.endsWith('.en'))) unavailable = 'Choose English as the service language first.'
    else if (english && id.startsWith('whisper-') && !id.endsWith('.en')) unavailable = 'For other speech languages.'
    return { id, installed, name: speechName(id), bytes: speechBytes(id), unavailable,
      check: checks.get(id), fellBehind: backlogged.has(id) }
  }).filter(p => !p.unavailable || p.installed)
  return {
    packs, language, offline, recommended, computer, job, listening,
    engineLanguage: settings.engineLanguage, displayVersion: settings.displayVersion,
    cloud: settings.asrProvider === 'deepgram', hasCloudKey: !!process.env.DEEPGRAM_API_KEY,
    cloudModel: isDeepgramModel(settings.deepgramModel) ? settings.deepgramModel : DEFAULT_DEEPGRAM_MODEL,
    cloudAvailable: !!process.env.DEEPGRAM_API_KEY || gateConfigured(),
  }
}

function localModel(id: LocalSpeechId) {
  return { offlineSpeechModel: id, ...(id.startsWith('whisper-')
    ? { whisperModelSize: id.slice(8).split('.')[0] as WhisperSize } : {}) }
}

/** One store write keeps speech, reference rules and Bible in step. */
export function changeServiceLanguage(code: unknown, available: readonly string[], listening: boolean) {
  if (listening || job) throw Error('Stop listening and finish any speech setup before changing the service language.')
  const next = serviceLanguages.find(l => l.code === code)
  if (!next) throw Error('Choose an available service language.')
  const settings = getAllSettings()
  const current = currentServiceLanguage(settings.asrLanguage, settings.engineLanguage)
  if (current === next.code) return
  const languageChoices = { ...settings.languageChoices }
  const offline = configuredOffline()
  if (current) languageChoices[current] = {
    asrLanguage: settings.asrLanguage, displayVersion: settings.displayVersion, offlineSpeechModel: offline
  }
  const saved = languageChoices[next.code]
  const asrLanguage = saved?.asrLanguage || next.locale
  const moonshine = supportsMoonshine()
  const { recommended } = recommendation(asrLanguage, moonshine)
  const compatible = (id: LocalSpeechId | undefined): id is LocalSpeechId =>
    !!id && isSpeechId(id) && offlineSelection({ asrLanguage, offlineSpeechModel: id }, moonshine) === id &&
    isInstalled(speechRoot(), id)
  const model = [saved?.offlineSpeechModel, offline, recommended, ...speechIds].find(compatible) ?? recommended
  const displayVersion = [saved?.displayVersion, next.bible, settings.displayVersion, 'KJV']
    .find((v): v is string => !!v && available.includes(v)) ?? settings.displayVersion
  getStore().set({ languageChoices, engineLanguage: next.code, asrLanguage, displayVersion, ...localModel(model) })
}

export async function speechAction(action: SpeechAction, id: LocalSpeechId | undefined, listening: boolean) {
  if (action === 'cancel' && job?.kind === 'download' && job.id === id) {
    abort?.abort()
    return
  }
  if (listening) throw new Error('Stop listening or finish voice training to change speech models.')
  if (job) throw new Error('Wait for the speech model check or download to finish.')
  const state = libraryState(listening)
  if (action === 'cloud') {
    if (!state.cloudAvailable) throw new Error('Deepgram is not configured on this computer.')
    setSetting('asrProvider', 'deepgram')
    return
  }
  if (action === 'offline') {
    setSetting('asrProvider', 'offline')
    return
  }
  if (!isSpeechId(id)) throw new Error('Choose a speech model.')
  const model = state.packs.find(p => p.id === id)
  if (!model) throw new Error('Choose a model for your speech language.')
  if (action === 'remove') {
    if (id === state.offline) throw new Error('Choose another offline model first.')
    fs.rmSync(packLocation(speechRoot(), id), { recursive: !id.startsWith('whisper-'), force: true })
    checks.delete(id)
    return
  }
  if (model.unavailable) throw new Error(model.unavailable)
  if (action === 'download') {
    // On a constrained computer the first choice can be Tiny even though
    // the stored factory default says Small. Installing an alternative in
    // Advanced must not change the active model without pressing Use.
    if (id === DEFAULT_SPEECH_MODEL && state.offline !== id &&
        offlineSelection(getAllSettings(), supportsMoonshine()) === id) {
      getStore().set(localModel(state.offline))
    }
    await ensureSpeechPack(id)
    return
  }
  if (action === 'test') return testPack(id)
  if (action !== 'use') throw new Error('Unknown speech action.')
  if (!model.installed) throw new Error('Download this model first.')
  getStore().set({ asrProvider: 'offline', ...localModel(id) })
}
