import { installCollectionMenus } from './collectionMenu'
import { matchesFollowedReading, type ReadAlongGuard } from '../shared/readAlongGuard'
import { capitalizeScriptureNames } from '../shared/scriptureNames'
import { formatNoteText } from '../shared/noteDisplay'

// `session` is already the ScriptureSession instance in this file, so Electron's
// comes in aliased rather than renaming an engine object used throughout.
import { app, BrowserWindow, Menu, Tray, desktopCapturer, dialog, ipcMain, nativeImage, protocol, screen as electronScreen, session as electronSession, shell, systemPreferences } from 'electron'
import path from 'node:path'
import fs from 'node:fs'
import Database from 'better-sqlite3'
import dotenv from 'dotenv'
import {
  shouldEmit,
  emitVerseDetected,
  emitTranscript,
  emitTranscriptLine,
  emitASRStatus,
  emitSegmentChanged,
  emitMediaSuggestion,
  emitVerseAutoDismiss,
  emitVoiceCommand,
  emitVersionChanged,
  emitQueueUpdated,
  emitPrayerMode,
  emitIntentState,
  emitAudioLevel,
  setEmitterTap
} from './emitters'
import { ControlDispatcher, type ControlHost } from './control/dispatcher'
import { deskRequest } from './control/consoleDesk'
import { startControlServer, type ControlServer } from './control/socketServer'
import { OWN_TARGET, switchableHost } from '../controller/recipes/targets'
import { searchSongsLive, tailWords } from './songs/liveSearch'
import { loadRecipes, taughtRecipesDir } from '../controller/recipes/store'
import { findInspectorBinary, spawnInspector, watchClicks } from '../controller/recipes/inspect'

/** The session's inspector server (Windows), stopped with the app. */
let inspectorToStop: { stop?: () => void } | null = null
import { parseRecipe } from '../controller/recipes/schema'
import { verify as verifyRecipe } from '../controller/recipes/runner'
import { proPresenterTarget } from '../controller/propresenter/target'
import { openLpTarget } from '../controller/openlp/target'
import { parseControlCommand, type ConsoleDesk, type ControlCommand, type ControlVerse } from '../shared/control/schema'
import { samePassage } from '../shared/control/passage'
import { feedAudioChunk } from './asr/audioBus'
import { queueHealth } from './cloud/offlineQueue'
import { retryPublishing, checkTranscriptDelivery } from './cloud/cloudSync'
import { currentServiceNotices, observeServiceNotices, observeCloudHealth, publishServiceNotice } from './serviceNotices'
// In-process TS resolver — drop-in replacement for the lost Python ml/ service
import {
  connectML,
  disconnectML,
  sendTranscript,
  awaitingSpokenChapter,
  sendVerseNumber,
  sendBookCue,
  namedVersionRequest,
  confirmSpokenQuote,
  discardPartialReference,
  setBareBookGate,
  setResolverLanguage,
  makePackNumberParser
} from './engine/referenceResolver'
import { getLanguagePack, availableLanguages } from './engine/lang'
import {
  DEFAULT_COMMANDS,
  mergeCommandConfigs,
  loadUserCommandConfig,
  saveUserCommandConfig,
  userCommandFilePath,
  loadPreacherCommandConfig,
  savePreacherCommandConfig,
  stripIgnoreTails,
  type CommandPhraseConfig
} from './engine/commandConfig'
// --- 2026-09 engine additions (IDEAS-BACKLOG.md / BUILD-MAP.md) ---
import { buildCandidates, candidatesFromQuotes, type Candidate } from './engine/candidates'
import { AutoModeController } from './engine/autoMode'
import { alreadyShowing, VerseDelivery, detectionKey, readVersePreview, readVerseRange, type VersePushSource } from './engine/verseDelivery'
import { sortVersions, versionInfo, versionLabel, versionName, type BibleVersionRow } from '../shared/bibleVersions'
import { verseToText } from '../shared/scriptureText'
import { DOWNLOADED_BIBLES, type DownloadedBibleCode } from '../shared/downloadedBibles'
import { chooseVersion } from './data/versionChoice'
import { OnlineBibles, WANTED_ONLINE, failureText, type OnlineFailure } from './data/bibleOnline/onlineBibles'
import { OnlineBibleLibrary, type OnlineBibleProvider } from './data/bibleOnline/onlineBibleLibrary'
import { OnlineBibleCache } from './data/bibleOnline/onlineCache'
import { YouVersionClient } from './data/bibleOnline/youversionClient'
import { YOUVERSION_DEFAULTS } from './data/bibleOnline/youversionDefaults'
import { deviceJwt, ensureDeviceSession, gateBibleBase, gateConfigured } from './cloud/serviceGate'
import { cloudConfig } from './cloud/supabaseClient'
import { parseReference } from '../shared/parseReference'
import { CommandLog } from './preachers/commandLog'
import { VocabularyStore, applyVocabulary, deepgramKeywords } from './preachers/vocabulary'
import { exportFixturesFromLedger } from './preachers/evalExport'
import { changeServiceLanguage, configuredOffline, libraryState, speechAction, speechBusy } from './asr/speechLibrary'
import { serviceLanguages } from '../shared/serviceLanguage'
import { speechHints } from './asr/speechHints'
import { contextualCaption } from './asr/contextualCaption'
import { deepgramModelName, englishSpeech } from '../shared/speechModels'
import { isInstalled, speechName } from './asr/speechFiles'
import { speechRoot } from './asr/speechProcess'
import { setDeepgramKeyterms, setDeepgramKeywords } from './asr/deepgram'
import { TeachingStore, applyBookAliases } from './preachers/teaching'
import { VoiceTraining, TrainingLog } from './preachers/voiceTraining'
import { bookStandings, nextTrainingBooks, shelfBook, trainingSummary, type BookAlias, type PreacherTeaching } from '../shared/preacherLearning'
import { PairingStore } from './integrations/pairing'
import { MobileServer } from './integrations/mobileServer'
import { MobileBridge } from './integrations/mobileBridge'
import { PhoneMicLink, supabaseMicChannel } from './mic/phoneMicLink'
import { hostname } from 'node:os'

let mobileServer: MobileServer | null = null
let mobilePairing: PairingStore | null = null
let publicSharingPaused = false
let cloudLifecycle: Promise<unknown> = Promise.resolve()
function serializeService<T>(operation: () => Promise<T>): Promise<T> {
  const next = cloudLifecycle.then(operation, operation)
  cloudLifecycle = next.catch(() => undefined)
  return next
}
const mobileBridge = new MobileBridge(request => {
  if (!mainWindow || mainWindow.isDestroyed()) throw new Error('Open the desktop control surface first.')
  mainWindow.webContents.send('mobile-request', request)
})
ipcMain.on('mobile-reply', (event, reply) => {
  if (event.sender === mainWindow?.webContents) mobileBridge.reply(reply.id, reply.result, reply.error)
})
/*
 * The phone microphone. Main holds the code and the approval; the renderer
 * holds the call. See shared/phoneMic.ts.
 */
let phoneMic: PhoneMicLink | null = null
const PHONE_MIC_NOTICE = 'phone-mic'
/** The phone was the microphone and stopped being it: a notice that says why. */
function phoneMicLost(reason: string): void {
  publishServiceNotice({
    id: PHONE_MIC_NOTICE,
    title: 'Phone microphone lost',
    detail: `The phone stopped being the microphone — ${reason}. Trilorah is not hearing anything until it reconnects or another input is chosen.`,
    severity: 'warning',
    target: 'audio',
    actions: [{ kind: 'navigate', target: 'audio', label: 'Choose audio input' }],
  })
}
function getPhoneMic(): PhoneMicLink {
  if (phoneMic) return phoneMic
  const supa = getSupabase()
  if (!supa) throw new Error('cloud is off in this build — the phone microphone needs it to find the laptop')
  phoneMic = new PhoneMicLink({
    openChannel: supabaseMicChannel(supa),
    qr: async (url) => (await import('qrcode')).toDataURL(url, { width: 320, margin: 1, color: { dark: '#e5f3f2', light: '#0e1413' } }),
    laptopName: hostname().replace(/\.local$/i, '').replace(/-/g, ' ') || 'the laptop',
    onStatus: (status) => broadcastToWindows('on-phone-mic-status', status),
    onSignal: (message) => {
      // The phone's goodbye carries its reason ("a call took the microphone",
      // "the page was closed") — said to the operator before the link forgets it.
      if (message.kind === 'bye' && message.from === 'phone' && phoneMic?.status().state === 'connected') {
        phoneMicLost(message.reason ?? 'it hung up')
      }
      mainWindow?.webContents.send('on-phone-mic-signal', message)
    },
  })
  return phoneMic
}
const noPhoneMic = (error: string) => ({ state: 'error', code: null, url: null, qr: null, phoneName: null, expiresAt: null, error })
ipcMain.handle('phone-mic-start', async () => {
  try { return await getPhoneMic().start(String(getSetting('publicWebUrl') ?? '')) }
  catch (e: any) { return noPhoneMic(e?.message || 'could not start') }
})
ipcMain.handle('phone-mic-stop', async () => { await phoneMic?.stop(); return phoneMic?.status() ?? noPhoneMic('') })
ipcMain.handle('phone-mic-approve', async (_event, allow: boolean) => { await phoneMic?.approve(allow === true); return phoneMic?.status() ?? noPhoneMic('') })
ipcMain.handle('phone-mic-status', () => phoneMic?.status() ?? { state: 'idle', code: null, url: null, qr: null, phoneName: null, expiresAt: null, error: null })
ipcMain.on('phone-mic-signal', (event, message) => {
  if (event.sender !== mainWindow?.webContents) return
  const parsed = parsePhoneMicMessage(message)
  if (parsed) void phoneMic?.signal(parsed)
})
ipcMain.on('phone-mic-peer-state', (event, state, detail) => {
  if (event.sender !== mainWindow?.webContents) return
  const reason = typeof detail === 'string' ? detail : undefined
  if (state === 'connected') {
    publishServiceNotice({ id: PHONE_MIC_NOTICE, title: 'Phone microphone connected', detail: `${phoneMic?.status().phoneName ?? 'The phone'} is the microphone.`, severity: 'info', target: 'audio', status: 'resolved' })
  } else if (state === 'failed' && phoneMic?.status().state === 'connected') {
    phoneMicLost(reason ?? 'the call dropped')
  }
  if (state === 'connected' || state === 'failed') phoneMic?.peerState(state, reason)
})

/* What the phone says about itself mid-call: its screen went off, a call is
   taking the microphone, or it came back. Operator-facing words live here. */
ipcMain.on('phone-mic-phone-state', (event, state) => {
  if (event.sender !== mainWindow?.webContents) return
  if (phoneMic?.status().state !== 'connected') return
  const phone = phoneMic.status().phoneName ?? 'The phone'
  if (state === 'hidden') {
    publishServiceNotice({
      id: PHONE_MIC_NOTICE,
      title: `${phone} left the mic page`,
      detail: 'Its screen turned off or another app was opened. The sound may stop until someone brings the page back and keeps the screen on.',
      severity: 'warning',
      target: 'audio',
      actions: [{ kind: 'navigate', target: 'audio', label: 'Choose audio input' }],
    })
  } else if (state === 'interrupted') {
    publishServiceNotice({
      id: PHONE_MIC_NOTICE,
      title: `${phone} went quiet`,
      detail: 'A call may be coming in on it, or another app took its microphone. The sound is paused until the phone is free again.',
      severity: 'warning',
      target: 'audio',
      actions: [{ kind: 'navigate', target: 'audio', label: 'Choose audio input' }],
    })
  } else if (state === 'visible' || state === 'resumed') {
    publishServiceNotice({ id: PHONE_MIC_NOTICE, title: 'Phone microphone is back', detail: `${phone} is sending sound again.`, severity: 'info', target: 'audio', status: 'resolved' })
  }
})

ipcMain.handle('mobile-status', () => mobileServer?.status() ?? {running:false,urls:[],pending:[],devices:[],error:null})
ipcMain.handle('mobile-enable', async (_event, enabled: boolean) => {
  if (!mobilePairing) mobilePairing = new PairingStore(path.join(app.getPath('userData'),'mobile'))
  if (!enabled) { mobileServer?.stop(); return true }
  if (!mobileServer) {
    const root = app.getAppPath()
    const file = path.join(root, app.isPackaged ? 'dist' : 'public', 'mobile-remote.html')
    mobileServer = new MobileServer(mobilePairing, () => fs.readFileSync(file,'utf8'), (command,args) => mobileBridge.request(command,args))
  }
  await mobileServer.start()
  return true
})
ipcMain.handle('mobile-approve', (_event, id: string, allow: boolean) => mobileServer?.approve(id,allow) ?? false)
ipcMain.handle('mobile-code', (_event, generate: boolean) => {
  if (generate) mobilePairing?.generateCode()
  return mobilePairing?.currentCode() ?? null
})
ipcMain.handle('mobile-revoke', (_event, id: string) => mobilePairing?.revoke(id) ?? false)
ipcMain.handle('mobile-thumbnail', (_event, imagePath: string) => {
  if (typeof imagePath !== 'string') return null
  if (imagePath.startsWith('data:image/') && imagePath.length < 4_000_000) return imagePath
  try {
    let file = imagePath
    if (/^(file|local-media):/.test(file)) file = decodeURIComponent(new URL(file).pathname)
    if (process.platform === 'win32' && /^\/[a-z]:/i.test(file)) file = file.slice(1)
    if (!/\.(png|jpe?g|gif|webp|svg)$/i.test(file) || fs.statSync(file).size > 3_000_000) return null
    return `data:${getMimeType(file)};base64,${fs.readFileSync(file).toString('base64')}`
  } catch { return null }
})
ipcMain.handle('mobile-qr', async (_event, url: string) => {
  if (!mobileServer?.status().urls.includes(url)) throw new Error('Invalid remote address')
  const qr = await import('qrcode')
  return qr.toDataURL(url, {width:240,margin:2})
})
ipcMain.handle('mobile-verse', async (_event, reference: string, version: string, live: boolean, followFrom?: ReadAlongGuard) => {
  const mayFollow = () => !followFrom || (following() && readAlongOwner?.id === _event.sender.id && matchesFollowedReading(followFrom, verseDelivery.live))
  if (!mayFollow()) return { superseded: true }
  if (!db || typeof reference !== 'string' || reference.length > 160 || typeof version !== 'string') throw new Error('Invalid reference')
  const stillCurrent = live ? startPress() : () => true
  // An online Bible's chapter not kept yet is fetched first (or the fallback is said).
  version = await versionForPress(reference, resolveVersion(version))
  const verse = readVersePreview(bibleFor(version, reference)!, reference, version)
  if (!verse) throw new Error('That verse or translation is unavailable.')
  // Overtaken while its chapter loaded: the newer thing stays up (the renderer drops it too).
  if (!stillCurrent() || !mayFollow()) return { ...verse, superseded: true }
  if (live) { if (!stageOperatorPush(() => stageVerseReference(reference,version))) throw new Error('Could not load verse'); pushPreviewToLive('remote') }
  return verse
})
import { PollEngine, VOTE_WEIGHT_IN_VENUE, VOTE_WEIGHT_REMOTE } from './companion/polls'
import { ViewerStats, nullGeo } from './companion/viewerStats'
import { parseCompanionMessage, shareLink, parseShareMode } from './companion/events'
import { CommandRegistry } from './search/registry'
import { SearchIndex } from './search/index'
import { ALL_ENTRIES } from './search/entries'
import { FolderIndex } from './library/folders'
import { presetForReference } from './media/presetPicker'
import { parseSong } from './songs/import'
import type { ImportedSong } from './songs/import'
import { registerLyricsIpc } from './songs/lyricsIpc'
import { SongStore } from './songs/store'
// --- 2026-09-08 EasyWorship parity pass (BUILD-MAP 2.10–2.13) ---
import { AlertManager, type AlertTarget } from './alerts/alerts'
// --- 2026-09-09 ProPresenter parity pass (BUILD-MAP 2.16–2.21) ---
import { fillTokens, hasUnfilledTokens, parseTokens } from './alerts/tokens'
import { TimerStore } from './engine/timers'
import { ScreenStateMachine, roleFor, ROLE_TITLES, isScreenState } from './output/outputState'
import { Readable } from 'node:stream'
import { placeOutput } from './output/displays'
import { applyDisplaySelection } from './output/displaySelection'
import { moveOutputWindow } from './output/moveWindow'
import { CatchSignalOverlay } from './output/catchSignalOverlay'
import { isCatchSignal, type SignalAnswer } from '../shared/catchSignal'
import { describeOutputs } from './output/outputsStatus'
import { formatLiveContent, type LiveContent } from '../shared/liveContent'
import type { WordTiming } from '../shared/wordTimings'
import { buildQrCard } from '../shared/qrCard'
import { searchBible } from './data/bibleSearch'
import { createVerseLookup } from './data/verseLookup'
import { emitEngineEvent } from './emitters'
import { practiceSermonProvider, resolveASRProvider, type ASRProvider } from './asr/provider'
import { PRACTICE_SERMON_DEVICE } from '../shared/practiceSermon'
import { parsePhoneMicMessage } from '../shared/phoneMic'
// (startDeepgram/stopDeepgram now flow through the provider abstraction)
import { VoiceCommandEngine, type VoiceCommandCallbacks } from './engine/voiceCommands'
import { IntentEngine } from './engine/intentEngine'
import { CorrectionLedger } from './preachers/correctionLedger'
import { seasonalBoost, seasonalThemeId } from './engine/seasonalPriors'
import { resolveNotesProvider } from './llm/notesProvider'
import { ScriptureSession } from './engine/scriptureSession'
import { GIVING_SETTING_KEYS, givingFromSettings, publicStreamUrl } from '../shared/companionSettings'
import { getAllSettings, getSetting, setSetting, getStore } from './data/settings'
import { registerTriPackages } from './packages/triIpc'
import { TransitionDetector } from './engine/transitionDetector'
import { FalsePositiveFilter } from './engine/falsePositiveFilter'
import { DisplayTimingManager } from './engine/displayTimingManager'
import { extractKeywords, processSlides } from './media/ocrProcessor'
import { MediaMatcher } from './media/mediaMatcher'
import { searchStock, downloadStock, stockProviders } from './media/stockImages'
import { importMediaPaths, localPathFromUrl, mediaSizeWarning, pickerExtensions, saveClipPoster } from './media/mediaImport'
import { fileWarnings } from '../shared/fileStorage'
import { ServiceAgent } from './engine/serviceAgent'
import { PostServiceSummary } from './notes/postServiceSummary'
import {
  ToolRegistry,
  createTransitionDetectorTool,
  createFalsePositiveFilterTool,
  createDisplayTimingTool,
  createQuoteMatcherTool,
  createSermonPlanTool,
  createContextQueryTool
} from './llm/toolRegistry'
import { LLMFallback } from './llm/llmFallback'
import { ReasoningLoop } from './llm/reasoningLoop'
import { SlowPathOrchestrator } from './llm/slowPathOrchestrator'
import { loadSermonPlan, getExpectedVerseRefs } from './data/sermonPlan'
import {
  createProfile,
  loadProfile,
  saveProfile,
  listProfiles,
  deleteProfile,
  extractAndUpdateProfile
} from './preachers/preacherProfiles'
import { IncrementalNotesBuilder } from './notes/incrementalNotesBuilder'
import { generateSermonNotes } from './notes/sermonNotesGenerator'
import { exportSermonNotesPdf, exportSermonNotesMarkdown } from './notes/sermonNotesGenerator'
import { TranscriptUpdates } from './asr/transcriptUpdates'
import { quoteForVersion } from './engine/quoteWording'
import { getQuoteMatcher, isQuoteLeadIn } from './engine/quoteMatcher'
import { quotesForNamedPassage } from './engine/recognitionPriority'
import { ScriptureSearch, type ScopeHit } from './engine/scriptureSearch'
import { DescriptionFlow, asStory, broadScope, findDescription } from './engine/descriptionFlow'
import { scopeLabel, type ScriptureScope } from '../shared/scriptureScope'
import { bibleNames } from './engine/bibleNames'
import { SemanticMatcher, loadEmbedder, loadJudge } from './engine/semanticMatcher'
import { AllusionFinder } from './engine/allusionFinder'
import { correctSearchSpelling } from './engine/searchSpelling'
import { HeardWindow } from './engine/heardWindow'
import { SuggestionTracker, protectsReading, type RecognitionCandidate } from './engine/suggestionTracker'
import { ReadingContext, focusPassage } from './engine/readingContext'
import type { ScriptureRecognition } from '../shared/types'
import { initAliasLogger } from './data/aliasLogger'
import { convertPresentationToImages, needsUhd, presentationExtensions } from './media/pptxConverter'
import { randomUUID } from 'node:crypto'
import {
  startWebSocketServer,
  stopWebSocketServer,
  broadcastState,
  broadcastToClients,
  connectedDevices,
  type RemoteHandlers
} from './integrations/websocketServer'
import { startStageLink, stopStageLink } from './lan/stageLink'
import { getOBSClient, disposeOBSClient } from './integrations/obsClient'
import { getVMixClient } from './integrations/vmixClient'
import { announceSender, closeNetworkSound, isSending, listNetworkSounds, senderStatus, sendSound, stopSending, type SoundFrame } from './ndi/networkSound'
import { importScheduleFromImage } from './media/ocrSchedule'
import { suggestSchedule, suggestionToEntries } from './data/scheduleLearner'
import {
  isCloudConfigured,
  getSupabase,
  signIn,
  signUp,
  signOut,
  getCurrentUser
} from './cloud/supabaseClient'
import {
  initCloudSync,
  startService,
  endService,
  getActiveServiceId,
  pushSegment,
  setRehearsal,
  pushTranscriptChunk,
  pushDetectedVerse,
  markVersePushed,
  upsertNotes,
  syncGivingMethods,
  syncServiceCompanion,
  generateLinkCode,
  redeemLinkCode,
  completeAccountSetup,
  hasAccount,
  fetchMyAccount,
  fetchPastors,
  fetchCampuses,
  fetchRecentServices,
  fetchRecentNotes,
  fetchAudienceSessions,
  runRetentionCleanup,
  verifyPassword,
  signOutAllDevices
} from './cloud/cloudSync'
import { findDatabase, db, setDb, bookNames, resolveBookId } from './data/bibleDb'
import type { ScheduleEntry } from '../shared/types'

if (!process.versions.electron) {
  console.error('❌ Electron main process was started with Node.js.')
  console.error(
    'Run with Electron instead: `npm run dev:backend` or `./node_modules/.bin/electron .`'
  )
  process.exit(1)
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'local-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true
    }
  }
])

// Dev-only: packaged apps have no .env.local — keys live in electron-store
// settings (see data/settings.ts, which syncs env → store on first run).
if (!app.isPackaged) {
  dotenv.config({ path: path.join(process.cwd(), '.env.local') })
}

function getMimeType(filePath: string): string {
  const extension = path.extname(filePath).toLowerCase()
  if (extension === '.png') return 'image/png'
  if (extension === '.jpg' || extension === '.jpeg') return 'image/jpeg'
  if (extension === '.webp') return 'image/webp'
  if (extension === '.gif') return 'image/gif'
  if (extension === '.avif') return 'image/avif'
  if (extension === '.bmp') return 'image/bmp'
  if (extension === '.svg') return 'image/svg+xml'
  if (extension === '.mp4' || extension === '.m4v') return 'video/mp4'
  if (extension === '.mov') return 'video/quicktime'
  if (extension === '.webm') return 'video/webm'
  if (extension === '.mp3') return 'audio/mpeg'
  if (extension === '.wav') return 'audio/wav'
  return 'application/octet-stream'
}

const isDev = process.env.NODE_ENV === 'development'
if (app.isPackaged && !app.requestSingleInstanceLock()) app.quit()

// TRI_DEBUG_PORT=9222 lets a script attach over CDP (screenshots, driving the
// sandbox from the terminal). Dev-only affordance; nothing reads it in prod.
if (process.env.TRI_DEBUG_PORT) {
  app.commandLine.appendSwitch('remote-debugging-port', process.env.TRI_DEBUG_PORT)
}

/*
 * A projector window must keep drawing when it is covered, unfocused or
 * being shared — a Zoom window share, another app on top of it. Chromium
 * otherwise marks a covered window hidden and stops painting it: measured on
 * 2026-10-07 at 0 frames in 2 s, with a 2 s timer taking 5 s. That is the
 * "it only updates once I click on it" the owner saw while sharing the
 * output in Zoom.
 */
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows')
app.commandLine.appendSwitch('disable-renderer-backgrounding')
app.commandLine.appendSwitch('disable-background-timer-throttling')

let transitionDetector: TransitionDetector | null = null
const falsePositiveFilter = new FalsePositiveFilter()
const displayTimingManager = new DisplayTimingManager()
const mediaMatcher = new MediaMatcher()
let recentTranscriptBuffer: string[] = []
let serviceAgent: ServiceAgent | null = null
let slowPath: SlowPathOrchestrator | null = null
const postServiceSummary = new PostServiceSummary()

let currentPreviewData: any = null
const verseDelivery = new VerseDelivery()
let previewRevision = 0

/* ---------------- agentic layer state (added post-recovery) ---------------- */

let ledger: CorrectionLedger | null = null
let voiceCommands: VoiceCommandEngine | null = null

/* -------- 2026-09 engine additions: state -------- */
let commandLog: CommandLog | null = null
let vocabulary: VocabularyStore | null = null
let pairing: PairingStore | null = null

// Screen state + message alerts fan out to every open window: the outputs
// repaint, the operator UI mirrors, paired remotes get a fresh state.
function broadcastToWindows(channel: string, payload: unknown): void {
  BrowserWindow.getAllWindows().forEach((win) => {
    if (!win.isDestroyed()) win.webContents.send(channel, payload)
  })
}
/* The control surface (shared/control/schema.ts): the console view and the
   CLI command the same engine through this one dispatcher. Built in
   whenReady, once the functions it wraps exist. */
let controlDispatcher: ControlDispatcher | null = null
let controlServer: ControlServer | null = null
let consoleWindow: BrowserWindow | null = null
let consoleDesk: ConsoleDesk | undefined
function refreshConsole(): void {
  if (consoleWindow && !consoleWindow.isDestroyed()) consoleWindow.webContents.send('on-console-changed')
}
function clearConsoleDesk(): void {
  if (!consoleDesk) return
  consoleDesk = undefined
  refreshConsole()
}
ipcMain.on('console-desk', (event, desk: ConsoleDesk | null) => {
  if (event.sender !== mainWindow?.webContents) return
  consoleDesk = desk ?? undefined
  refreshConsole()
})

/*
 * The screen pointed at another app (trilorah target). Two things kept for it here:
 *  - followTarget: spoken references are typed into the app as they are heard. Off at
 *    every start, by the owner's choice (2026-11-28): nothing is typed into someone
 *    else's software until the operator says so; until then a take stages and shows in
 *    one go. Quotes, named passages and stories are never typed ahead - the operator
 *    confirms those with the take.
 *  - mirrorToTarget: an operator's press in Trilorah's own windows (the catch card's
 *    live, the phone, the main window's clear) reaches the app too. Without it the main
 *    window drove only Trilorah's wall while the console drove the app.
 * Both are wired once the target host exists (app.whenReady).
 */
let followTarget = false
let mirrorToTarget: ((what: 'take' | 'clear' | 'next' | 'previous') => void) | null = null

/** What Trilorah's verse pushed off the wall, for Put back: a song or slide, or the reading before it. */
let displaced: { content: LiveContent } | { verse: NonNullable<VerseDelivery['live']> } | null = null

// Only the popup can size its transparent frame. Keep the upper controls
// anchored unless the expanded reading would run off this display.
ipcMain.on('fit-console', (event, height: unknown) => {
  const win = consoleWindow
  if (!win || win.isDestroyed() || event.sender !== win.webContents ||
      typeof height !== 'number' || !Number.isFinite(height)) return
  const bounds = win.getBounds()
  const work = electronScreen.getDisplayMatching(bounds).workArea
  const next = Math.max(220, Math.min(Math.ceil(height), work.height))
  const y = Math.max(work.y, Math.min(bounds.y, work.y + work.height - next))
  if (next !== bounds.height || y !== bounds.y) win.setBounds({ ...bounds, height: next, y })
})

// A transparent frameless window has no edge to drag on Windows, so the console's own
// grip asks for its width (owner, 31 Dec 2026: "I should be able to enlarge the console
// left and right"). Clamped to its minimum and to the display it sits on; the height
// stays what fit-console last chose.
ipcMain.on('resize-console', (event, width: unknown) => {
  const win = consoleWindow
  if (!win || win.isDestroyed() || event.sender !== win.webContents ||
      typeof width !== 'number' || !Number.isFinite(width)) return
  const bounds = win.getBounds()
  const work = electronScreen.getDisplayMatching(bounds).workArea
  const next = Math.max(340, Math.min(Math.round(width), work.width))
  const x = Math.max(work.x, Math.min(bounds.x, work.x + work.width - next))
  if (next !== bounds.width || x !== bounds.x) win.setBounds({ ...bounds, width: next, x })
})

/** The pop-up console: the command layer as buttons, in its own small window. */
function createConsoleWindow(): void {
  if (consoleWindow && !consoleWindow.isDestroyed()) {
    consoleWindow.show()
    consoleWindow.focus()
    return
  }
  // Where it was left last time, when that place is still on a screen.
  const kept = getSetting('consoleWindowBounds')
  const onAScreen = !!kept && electronScreen.getAllDisplays().some((d) =>
    kept.x >= d.bounds.x - 40 && kept.y >= d.bounds.y - 40 && kept.x < d.bounds.x + d.bounds.width && kept.y < d.bounds.y + d.bounds.height)
  consoleWindow = new BrowserWindow({
    ...(onAScreen ? kept! : { width: 768, height: 262 }),
    minWidth: 340,
    minHeight: 220,
    title: 'Trilorah Console',
    // The console draws its own curved bezel. Keep the space around it clear.
    transparent: true,
    hasShadow: false,
    backgroundColor: '#00000000',
    // A small window that floats over the presentation app and stays where it is dragged:
    // no title bar (the console draws its own handle), on top of everything, never full screen.
    frame: false,
    alwaysOnTop: true,
    fullscreenable: false,
    maximizable: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  })
  if (isDev) consoleWindow.loadURL('http://localhost:5173/console.html')
  else consoleWindow.loadFile(path.join(__dirname, '../dist/console.html'))
  consoleWindow.setAlwaysOnTop(true, 'floating')
  let keep: NodeJS.Timeout | null = null
  const remember = () => {
    if (keep) clearTimeout(keep)
    keep = setTimeout(() => { const w = consoleWindow; if (w && !w.isDestroyed()) setSetting('consoleWindowBounds', w.getBounds()) }, 400)
  }
  consoleWindow.on('moved', remember)
  consoleWindow.on('resized', remember)
  consoleWindow.on('closed', () => { consoleWindow = null })
}

/*
 * Invisible mode: `--hidden` (what the CLI passes when it wakes the app)
 * starts Trilorah with the operator window made but not shown — the engine,
 * the mic capture and the control socket all live, nothing on screen but a
 * menu-bar icon. "Open Trilorah" brings the window whenever wanted.
 */
const startHidden = process.argv.includes('--hidden') || process.env.TRILORAH_HIDDEN === '1'
let tray: Tray | null = null
function createTray(): void {
  if (tray) return
  const icon = nativeImage
    .createFromPath(path.join(__dirname, isDev ? '../public/tray-icon.png' : '../dist/tray-icon.png'))
    .resize({ width: 18, height: 18 })
  tray = new Tray(icon)
  tray.setToolTip('Trilorah')
  tray.setContextMenu(Menu.buildFromTemplate([
    {
      label: 'Open Trilorah',
      click: () => {
        if (process.platform === 'darwin') void app.dock?.show()
        if (mainWindow && !mainWindow.isDestroyed()) { mainWindow.show(); mainWindow.focus() }
        else createWindow()
      },
    },
    { label: 'Open console', click: () => createConsoleWindow() },
    { type: 'separator' },
    { label: 'Quit Trilorah', click: () => app.quit() },
  ]))
}

/** Every clear, black, logo or restore: half of what a waiting press checks (wallMark). */
let screenChanges = 0
const screen = new ScreenStateMachine((state) => {
  console.log(`🖥️ Screen → ${state}`)
  syncSpeechReading()
  screenChanges++
  controlDispatcher?.event('screen', state)
  broadcastToWindows('on-screen-state', state)
  broadcastState()
})
const alerts = new AlertManager((alert) => {
  console.log(alert ? `📣 Alert: ${alert.text}` : '📣 Alert cleared')
  broadcastToWindows('on-alert', alert)
  broadcastState()
})

// Service timers (BUILD-MAP 2.16). Definitions persist in settings so a
// church's pre-service countdown survives a restart; the running state is
// deliberately in-memory — a countdown left running overnight should be
// stopped on Sunday morning, not resumed forty thousand seconds overrun.
const timers = new TimerStore((snapshot) => {
  broadcastToWindows('on-timers', snapshot)
})

/*
 * How many saved timers are worth carrying across a restart.
 *
 * A church runs a handful — the countdown to the service, the offering, the
 * sermon. Anything beyond that is residue: before the dashboard learned to
 * reuse a stopped countdown, every press of START wrote another row, and a
 * morning of pressing could leave dozens behind. They were invisible in the
 * UI (the face only ever shows one) but they came back on every boot and the
 * panel's own header counted them, so "service timer (21)" was the only sign
 * anything was wrong. Newest wins, because the ones a church still uses are
 * the ones it touched last.
 */
const MAX_RESTORED_TIMERS = 8

function restoreTimers(): void {
  const saved = getSetting('timers')
  if (!Array.isArray(saved)) return
  const keep = saved.slice(-MAX_RESTORED_TIMERS)
  for (const t of keep) {
    if (t && typeof t === 'object') timers.create(t as never)
  }
  /* Write the trimmed list straight back, so the pile is gone for good rather
     than re-trimmed on every launch. */
  if (keep.length < saved.length) persistTimers()
}

function persistTimers(): void {
  setSetting(
    'timers',
    timers.list().map((t) => ({
      id: t.id,
      name: t.name,
      kind: t.kind,
      durationSec: t.durationSec,
      targetTime: t.targetTime,
      overrun: t.overrun
      // extraSec is deliberately NOT persisted: grace granted to last week's
      // preacher must not still be on the clock next Sunday.
    })) as never
  )
}

/**
 * The values a message template can draw on right now: the wall clock, every
 * timer's current display, and the church constants an operator would
 * otherwise retype every week.
 */
function tokenContext(values?: Record<string, string>) {
  const byName: Record<string, string> = {}
  for (const t of timers.snapshot()) {
    byName[t.id] = t.display
    byName[t.name] = t.display
  }
  return {
    now: Date.now(),
    timers: byName,
    values: values ?? {},
    constants: {
      church: String(getSetting('churchName') ?? ''),
      room: String(getSetting('churchName') ?? '')
    }
  }
}
let isListening = false
let lastResolverConfidence: number | undefined = 0.85
let lastHeardText = ''
let lastQuoteCandidates: Candidate[] = []
let lastCandidates: Candidate[] = []
const libraryFolders: Record<string, FolderIndex> = {}
let songs: SongStore | null = null
const searchRegistry = new CommandRegistry(ALL_ENTRIES)
const searchIndex = new SearchIndex(searchRegistry)
const viewerStats = new ViewerStats({ geo: nullGeo, roundBelow: 5 })
const polls = new PollEngine({
  onEvent: (e) => {
    emitEngineEvent('on-companion-event', e)
    broadcastToClients(e)
  }
})
const autoMode = new AutoModeController({
  isEligible: (pid) => !!ledger?.stats(pid).autoModeEligible,
  isEnabled: (pid) => !!ledger?.isAutoModeEnabled(pid),
  onEvent: (evt) => {
    emitEngineEvent('on-auto-mode-event', {
      ...evt,
      ping: evt.type === 'auto-push' ? !!getSetting('autoPingEnabled') : undefined
    })
    if (evt.type === 'clash') console.log(`⚖️ Clash — holding for the operator (${evt.candidates.length} candidates)`)
  }
})

let verseLookup: ReturnType<typeof createVerseLookup> | undefined
function bundledVerseLookup() {
  if (!db) return undefined
  return verseLookup ??= createVerseLookup(db, bundledVersions())
}

function verseExists(book: string, chapter: number, verse: number): boolean {
  if (!db) return true
  try {
    return bundledVerseLookup()?.verseExists(book, chapter, verse) ?? false
  } catch {
    return false
  }
}

function remoteState() {
  const ref = currentPreviewData
    ? `${currentPreviewData.book} ${currentPreviewData.chapter}:${currentPreviewData.verse}`
    : null
  return {
    listening: isListening,
    pendingRef: currentPreviewData?.isPreview ? ref : null,
    liveRef: verseDelivery.live
      ? `${verseDelivery.live.book} ${verseDelivery.live.chapter}:${verseDelivery.live.verse}`
      : null,
    autoMode: false,
    screen: screen.get(),
    alert: alerts.current() ? { id: alerts.current()!.id, text: alerts.current()!.text } : null
  }
}

function folderIndex(libraryId: 'presentations' | 'songs' | 'media'): FolderIndex {
  if (!libraryFolders[libraryId]) {
    libraryFolders[libraryId] = new FolderIndex(app.getPath('userData'), libraryId)
  }
  return libraryFolders[libraryId]
}

/**
 * The song library, built on first use — lazy for the same reason the folder
 * index is: it reads a JSON file off disk, and a church that never opens the
 * songs screen should not pay for that at boot.
 *
 * Seeding happens here rather than at startup so the public-domain hymns
 * appear the first time somebody actually looks at the library. It is a
 * no-op afterwards, and stays a no-op for hymns the church deleted.
 */
function songStore(): SongStore {
  if (!songs) {
    songs = new SongStore(app.getPath('userData'))
    songs.seedIfNeeded()
  }
  return songs
}

const intentEngine = new IntentEngine({
  onStateChange: (state) => emitIntentState(state),
  onReadingStarted: () => {
    // Reading is an operator hint; it cannot promote a verse to the wall.
  },
  onDefer: () => console.log('🗂️ Defer window open — next detection goes to the queue')
})
type DisplayedRef = { book: string; chapter: number; verse: number; displayedAt: number }
let lastDisplayedRef: DisplayedRef | null = null
let lastReviewItemId: string | null = null
const verseQueue: Array<{ ref: string; reason: string; ts: number }> = []
let activeASR: ASRProvider | null = null
let listeningDevice = ''

function activePreacherId(): string {
  return getSetting('activePreacherId') || ''
}

let teachingStore: TeachingStore | null = null
function teachings() {
  return teachingStore ??= new TeachingStore(path.join(app.getPath('userData'), 'preacher-teaching'))
}
function teachingFor(id: string): PreacherTeaching {
  if (!id) return { soundsLike: [], vocabulary: [], ignoreTails: [], voiceCommands: true }
  const store = teachings()
  if (!store.has(id)) store.patch(id, {
    vocabulary: vocabulary?.get(id).terms ?? [],
    ignoreTails: loadPreacherCommandConfig(app.getPath('userData'), id).ignoreTails ?? [],
  })
  return store.get(id)
}
function teachTranscript(id: string, text: string, extra: BookAlias[] = []): string {
  const t = teachingFor(id)
  if (getSetting('rememberPreacherStyle')) text = ledger?.correctedUtterance(id, text) ?? text
  return applyBookAliases(getSetting('vocabularyEnabled') ? applyVocabulary(text, t.vocabulary) : text, [...t.soundsLike, ...extra])
}
function preacherCommandsEnabled() {
  return getSetting('voiceCommandsEnabled') && teachingFor(activePreacherId()).voiceCommands
}
let trainingLog: TrainingLog | null = null
function trainingRounds() {
  return trainingLog ??= new TrainingLog(path.join(app.getPath('userData'), 'preacher-training'))
}
/* Voice training listens through the engine the operator picks, runs the
   live pipeline's own clean-up, and saves each proven book-name fix into
   the preacher's teaching file — see preachers/voiceTraining.ts. */
function speechFor(requested: string, pid = activePreacherId()) {
  const vocabulary = pid && getSetting('vocabularyEnabled') ? teachingFor(pid).vocabulary : []
  const hints = speechHints(
    vocabulary,
    getSetting('operatorRunV1'), triCurrentNotes, englishSpeech(getSetting('asrLanguage') || 'en-US'),
    serviceAgent?.context.sermonPlanVerses ?? []
  )
  // Nova-3 takes the whole phrases; Nova-2, the former setup, takes the
  // boosted words it always did. deepgram.ts sends whichever model is chosen.
  setDeepgramKeyterms(hints.cloud)
  setDeepgramKeywords(deepgramKeywords(vocabulary))
  return resolveASRProvider(requested, configuredOffline(), hints.local)
}

/** The engine the service will hear through, in one line, for the console,
    the CLI and the startup log: the model, where it runs, and the number
    helper that listens beside English Moonshine Small. */
function speechSummary(): string {
  const wantsCloud = getSetting('asrProvider') === 'deepgram'
  const cloudReady = !!process.env.DEEPGRAM_API_KEY || gateConfigured()
  if (wantsCloud && cloudReady) return 'Deepgram ' + deepgramModelName(getSetting('deepgramModel')) + ' · cloud'
  const local = configuredOffline()
  const english = englishSpeech(getSetting('asrLanguage') || 'en-US')
  return speechName(local) + ' · on this computer' +
    (local === 'moonshine-small' && english ? ' · Vosk reads verse numbers' : '') +
    (isInstalled(speechRoot(), local) ? '' : ' · download needed') +
    (wantsCloud ? ' · Deepgram chosen but unavailable' : '')
}

/*
 * The speech engine loaded ahead of play (asr/streamingLocal.ts): at launch,
 * after every stop, and after a model is changed, so the microphone opens on
 * a loaded model and the first words are heard at once. Not while a service
 * is being heard, not during a download or a check, not while quitting.
 */
let quitting = false
function warmSpeech() {
  if (quitting || isListening || training.active || speechBusy() || BrowserWindow.getAllWindows().length === 0) return
  try { speechFor(getSetting('asrProvider')).warm?.() } catch (error) { console.warn('Could not load the speech engine ahead of play:', error) }
}

const training = new VoiceTraining({
  speech: (engine, pid) => {
    // Existing training histories use "whisper-local" to mean offline.
    const provider = speechFor(engine === 'deepgram' ? engine : 'offline', pid)
    return { engine: provider.id === 'deepgram' ? 'deepgram' : 'whisper-local', speech: provider }
  },
  transform: (pid, text, extra) => stripIgnoreTails(teachTranscript(pid, text, extra), teachingFor(pid).ignoreTails),
  learn: (pid, alias) => { teachingFor(pid); teachings().addAlias(pid, alias) },
  forget: (pid, heard) => { teachings().removeAlias(pid, heard) },
  save: (pid, record) => trainingRounds().add(pid, record),
})
let trainingOwner: number | null = null
function quotedBooks(id: string): Map<string, number> {
  const books = new Map<string, number>()
  for (const item of loadProfile(id)?.favoriteVerses ?? []) {
    const book = item.ref.replace(/\s+\d.*$/, '')
    books.set(book, (books.get(book) ?? 0) + item.frequency)
  }
  return books
}
function standingsFor(id: string) {
  return bookStandings(trainingRounds().list(id), teachingFor(id).soundsLike, Object.fromEntries(quotedBooks(id)))
}
let lastRawHeardText = ''
let manualReferenceInput = false
let recentReview: { id: string; preacherId: string; ref: string; ts: number } | null = null

function queueRecognitionReview(data: { book: string; chapter: number | null; verse: number | null }, heard = lastRawHeardText) {
  const pid = activePreacherId()
  if (manualReferenceInput || !heard.trim() || !pid || !ledger || !data.chapter || !data.verse || !verseExists(data.book, data.chapter, data.verse)) return
  const ref = `${data.book} ${data.chapter}:${data.verse}`
  const item = ledger.addReviewItem({ preacherId: pid, ts: Date.now(), kind: 'detection', reason: 'detected', heard,
    proposed: { book: data.book, chapter: data.chapter, verse: data.verse } })
  lastReviewItemId = item.id
  recentReview = { id: item.id, preacherId: pid, ref, ts: Date.now() }
}

/** The active merged phrase config (defaults + language pack + user file). */
let activeCommandConfig: CommandPhraseConfig = DEFAULT_COMMANDS

function localServiceBible(language: string) {
  if (language === 'en' || !db) return null
  const bible = serviceLanguages.find(l => l.code === language)?.bible
  return bible && bundledVersions().includes(bible) ? bible : null
}

/**
 * (Re)build everything language- or phrase-dependent. Called at startup
 * and whenever engineLanguage / thresholds / voice-commands.json change —
 * the whole engine is reconfigurable live, no restart.
 */
function applyLanguageAndConfig(): void {
  const langCode = getSetting('engineLanguage') || 'en'
  const pack = getLanguagePack(langCode)
  const substring = pack?.matchMode === 'substring'

  // 1. Resolver hears the new language (English always stays underneath).
  setResolverLanguage(pack)
  const local = localServiceBible(langCode)
  const quotes = getQuoteMatcher()
  try {
    quotes.setServiceBible(local, () => db!.prepare(
      'SELECT Book AS bookId, Chapter AS chapter, Versecount AS verse, verse AS text FROM bible WHERE Version=?'
    ).iterate(local) as Iterable<{ bookId: number; chapter: number; verse: number; text: string }>)
  } catch (error) {
    console.warn('Could not load the service Bible for quote matching', error)
    quotes.setServiceBible(null, () => [])
  }

  // 2. Merged phrase config: defaults ∪ pack ∪ user file.
  let config = mergeCommandConfigs(DEFAULT_COMMANDS, pack?.commands ?? {})
  config = mergeCommandConfigs(config, loadUserCommandConfig(app.getPath('userData')))
  // 4th layer: the active preacher's own phrases ("How they say it").
  const pid = activePreacherId()
  if (pid) config = mergeCommandConfigs(config, { ...loadPreacherCommandConfig(app.getPath('userData'), pid), ignoreTails: teachingFor(pid).ignoreTails })
  activeCommandConfig = config

  // 3. Engines pick up the config.
  voiceCommands = new VoiceCommandEngine(voiceCallbacks, {
    config,
    numberParser: makePackNumberParser(pack),
    substringMode: substring,
    isSuppressed: (u) => !!(pid && commandLog?.isSuppressed(pid, u))
  })
  intentEngine.setConfig(config, substring)
  session.configureCommands(config)

  // 4. Ledger gates from settings.
  ledger?.setThresholds({
    autoModeMinTrust: getSetting('autoModeMinTrust'),
    autoModeMinSamples: getSetting('autoModeMinSamples'),
    autoModeMinServices: getSetting('autoModeMinServices'),
    matureMaxCorrections: getSetting('matureMaxCorrections'),
    matureStreak: getSetting('matureStreak'),
    reopenCorrections: getSetting('reopenCorrections')
  })

  console.log(
    `🌍 Engine language: ${pack ? `${pack.label} + English` : 'English'} · ` +
      `${config.versionPhrases.length} version phrases · auto-mode gate ${Math.round(getSetting('autoModeMinTrust') * 100)}%`
  )
}

/** Settings keys that require an engine reconfiguration when they change. */
const RECONFIGURE_KEYS = new Set([
  'engineLanguage',
  'activePreacherId',
  'vocabularyEnabled',
  'autoModeMinTrust',
  'autoModeMinSamples',
  'autoModeMinServices',
  'matureMaxCorrections',
  'matureStreak',
  'reopenCorrections'
])

/** Callbacks the voice-command engine drives — extracted so the engine can
 *  be rebuilt on language/config changes without re-stating the wiring. */
const voiceCallbacks: VoiceCommandCallbacks = {
  getDisplayedRef: () => lastDisplayedRef,
  hasLiveReading: () => following(),
  getAvailableVersions: () => installedVersions(),
  /* The preacher's "read it in the NIV" is for this service. It used to
     overwrite the church's saved default, so one sermon changed every
     service after it. */
  onVersionSwitch: (version) => {
    const requested = namedVersionRequest(lastHeardText, verseExists)
    const changePassage = requested && !alreadyShowing(currentPreviewData, requested)
    setSessionVersion(version, !changePassage)
    if (changePassage) sendTranscript(lastHeardText, true)
  },
  onVerseCorrection: (verse) => {
    const pid = activePreacherId()
    const heard = lastDisplayedRef
      ? `${lastDisplayedRef.book} ${lastDisplayedRef.chapter}:${lastDisplayedRef.verse}`
      : ''
    const corrected = lastDisplayedRef
      ? `${lastDisplayedRef.book} ${lastDisplayedRef.chapter}:${verse}`
      : String(verse)
    if (pid && ledger) {
      if (lastReviewItemId && lastDisplayedRef) {
        ledger.markOperatorChange(pid, lastReviewItemId)
        lastReviewItemId = null
      } else {
        ledger.addReviewItem({ preacherId: pid, ts: Date.now(), kind: 'correction', reason: 'operator-change',
          heard: `${heard} → ${corrected}`, proposed: lastDisplayedRef ? { book: lastDisplayedRef.book, chapter: lastDisplayedRef.chapter, verse: lastDisplayedRef.verse } : null })
      }
    }
    session.applyVerseCorrection(verse)
  },
  onChapterCorrection: (chapter) => {
    const pid = activePreacherId()
    if (pid && ledger && lastDisplayedRef) {
      ledger.addReviewItem({ preacherId: pid, ts: Date.now(), kind: 'correction', reason: 'operator-change',
        heard: `${lastDisplayedRef.book} ${lastDisplayedRef.chapter} → chapter ${chapter}`,
        proposed: { book: lastDisplayedRef.book, chapter: lastDisplayedRef.chapter, verse: lastDisplayedRef.verse } })
    }
    session.applyChapterCorrection(chapter)
  },
  onDismiss: () => {
    dismissLiveVerse()
    intentEngine.onDisplayCleared()
  },
  onHold: () => {
    const held = liveReading() ?? currentPreviewData
    if (held?.text) displayTimingManager.onVerseDisplayed(held.text, false)
  },
  onPrayerChange: (inPrayer) => {
    emitPrayerMode(inPrayer)
    // Taking a verse down because the room went into prayer is a projector
    // write triggered by nothing but speech. Opt-in.
    if (inPrayer && getSetting('autoScreenActions')) dismissLiveVerse()
  },
  onNavigate: (direction) => {
    if (following()) { readAlongOwner!.send('on-read-along-nav', direction); return }
    session.exitReadingMode()
    if (direction === 'next') session.advance()
    else session.goBack()
  },
  onCommand: (event) => {
    emitVoiceCommand(event)
    // "Next verse" said to a screen pointed at another app steps that app's slide. Both
    // the local reading and the target receive one event per accepted step.
    if (event.kind === 'navigate-next') mirrorToTarget?.('next')
    else if (event.kind === 'navigate-previous') mirrorToTarget?.('previous')
    const pid = activePreacherId()
    if (pid) commandLog?.record(pid, event)
  }
}

/** The operator manually reversed something — if a voice command fired just
 *  before, that command was a false positive and the log learns it. */
function noteOperatorReversal(kind: 'display-dismiss' | 'display-hold' | 'navigate-next' | 'navigate-previous' | 'version-switch'): void {
  if (!commandLog) return
  const hit = commandLog.wasRecentlyFired(kind, getSetting('commandUndoWindowMs'), activePreacherId() || undefined)
  if (hit) {
    commandLog.markUndone(hit.id)
    console.log(`↩️ Voice command undone by operator — logged as false positive: "${hit.utterance}"`)
  }
}

function dismissLiveVerse(): void {
  clearLiveReading()
  mirrorToTarget?.('clear')
  displayTimingManager.onVerseCleared()
  emitVerseAutoDismiss()
  broadcastState()
}

/** Promote a preview only from an explicit operator or remote action. */
function pushPreviewToLive(via: VersePushSource): void {
  const wasLive = verseDelivery.live
  const liveVerse = verseDelivery.promote(via)
  if (!liveVerse) return
  readingContext.stage(null)
  if (currentLiveContent) displaced = { content: currentLiveContent }
  else if (wasLive && (wasLive.book !== liveVerse.book || wasLive.chapter !== liveVerse.chapter || wasLive.verse !== liveVerse.verse)) displaced = { verse: wasLive }
  console.log(
    `🔴 Pushing to LIVE (${via}):`,
    `${currentPreviewData.book} ${currentPreviewData.chapter}:${currentPreviewData.verse}`
  )
  currentLiveContent = null
  screen.onContentPushed()
  syncSpeechReading()
  emitVerseDetected(liveVerse)
  mirrorToTarget?.('take')
  // Only an operator's press teaches the finder what is being preached.
  if (!via.startsWith('auto') && currentPreviewData.book && currentPreviewData.chapter) {
    allusionFinder.sermon.noteLive(currentPreviewData.book, currentPreviewData.chapter)
    descriptions.observe(currentPreviewData)
    clearScope()
  }
  // Explicit Go live is held until the operator clears or replaces it.
  displayTimingManager.onVerseDisplayed(currentPreviewData.text, false)
  intentEngine.disarmGraceWindow()
  // Congregation poll (if one is open) closes with this verse as the label.
  const openPoll = polls.current()
  if (openPoll) {
    const idx = openPoll.candidates.findIndex(
      (c) => c.book === currentPreviewData.book && c.chapter === currentPreviewData.chapter && c.verse === currentPreviewData.verse
    )
    polls.close(openPoll.id, idx >= 0 ? idx : null, via.startsWith('auto') ? 'auto' : 'operator')
  }
  if (autoMode.hasPendingClash()) autoMode.dismissClash()
  broadcastState()
  // Manual display changes do not count as successful recognition.
}

/**
 * Stage the current reference in a different translation (voice or UI).
 * `replaces` names the version the catch card is showing when this is that
 * same catch arriving in its online Bible — the card is updated in place,
 * not joined by a second one (engine.tsx onVersePreview).
 */
function reEmitCurrentVerseInVersion(version: string, replaces?: string): void {
  if (!currentPreviewData || !db) return
  try {
    const start = currentPreviewData.verse
    const end = currentPreviewData.endVerse ?? currentPreviewData.verse
    const reference = `${currentPreviewData.book} ${currentPreviewData.chapter}:${start}-${end}`
    /* An online chapter not kept yet: fetch it, then re-stage this same
       preview once it is here (if it still is the preview). */
    if (!readableNow(reference, version)) {
      const revision = previewRevision
      const at = chapterOf(reference)!
      const showing = String(currentPreviewData.version || bundledFallback(version))
      void onlineBibles!.ensureChapter(version, at.bookId, at.chapter, READ_FETCH_MS).then((result) => {
        if (!result.ok) sayOnlineFallback(version, showing, result.reason)
        else if (previewRevision === revision) reEmitCurrentVerseInVersion(version)
      })
      return
    }
    const preview = readVersePreview(bibleFor(version, reference)!, reference, version)
    if (!preview) return
    currentPreviewData = verseDelivery.stage({ ...currentPreviewData, ...preview })
    if (!currentPreviewData.recognition && !currentPreviewData.operator) readingContext.stage(currentPreviewData)
    session.version = version
    session.setCurrentVerseText(preview.text)
    previewRevision++
    emitVerseDetected(replaces && replaces !== version ? { ...currentPreviewData, replaces } : currentPreviewData)
    // The picker follows the service's Bible, not every verse re-read (a phone naming one, a catch upgraded).
    announceVersion()
  } catch (e) {
    console.error('❌ Version re-emit failed:', e)
  }
}

/* ---- Which Bible: the church's default, this service's, what is installed ---- */

/** Online translations, each read through its own provider cache. */
let onlineBibles: OnlineBibleLibrary<Database.Database> | null = null

/** The codes bible.db holds. The bundled file does not change while the app runs. */
let installedVersionCache: string[] | null = null
function bundledVersions(): string[] {
  if (installedVersionCache) return installedVersionCache
  if (!db) return ['KJV']
  try {
    const codes = (db.prepare('SELECT DISTINCT Version FROM bible').all() as { Version: string }[]).map((r) => r.Version)
    if (!codes.length) return ['KJV']
    installedVersionCache = sortVersions(codes)
    return installedVersionCache
  } catch {
    return ['KJV']
  }
}
/** Every Bible a verse can be read in: bible.db's and enabled YouVersion versions. */
function installedVersions(): string[] {
  const online = onlineBibles?.codes() ?? []
  return online.length ? sortVersions([...bundledVersions(), ...online]) : bundledVersions()
}

/**
 * The Bible this service reads from when the operator (LIVE's dropdown) or
 * the preacher ("in the NIV") has changed it; null means the church's saved
 * default. Never written to settings — Settings promises the default is
 * "what it goes back to", and finishing a service (or relaunching) is when.
 */
let sessionVersion: string | null = null
/**
 * When each missing version was last reported. Once in ten minutes, not on
 * every verse: the log is for the operator, and one line says it.
 */
const reportedMissingVersions = new Map<string, number>()
const MISSING_VERSION_REPEAT_MS = 10 * 60_000

/**
 * An installed version (versionChoice: the one asked for, else the church's
 * default, else KJV), saying so in the service log when it had to fall
 * back. `report` is false for questions (which Bible is on?) so only a
 * verse actually read in the fallback speaks.
 */
function resolveVersion(requested?: unknown, report = true): string {
  const { version, missing } = chooseVersion(requested, getSetting('displayVersion'), installedVersions())
  const last = missing ? reportedMissingVersions.get(missing) ?? -Infinity : Infinity
  if (report && missing && db && Date.now() - last > MISSING_VERSION_REPEAT_MS) {
    reportedMissingVersions.set(missing, Date.now())
    // Short: the header's log line is narrow, and this is the part to read.
    const text = `${missing} isn't installed — using ${version}`
    console.warn(`📖 ${missing} isn't installed on this computer — verses show in ${versionLabel(version)}`)
    /* After the verse it was read for: the log shows its newest line, and
       a "caught …" arriving a moment later would cover the reason. */
    setTimeout(() => emitEngineEvent('on-bible-notice', { text, requested: missing, using: version }), 0)
  }
  return version
}

/** The version every read uses unless the request names its own. */
function activeVersion(report = true): string {
  return resolveVersion(sessionVersion ?? getSetting('displayVersion'), report)
}

/** The Bible LIVE's picker (and the library, which reads from it) was last told. */
let announcedVersion: string | null = null
/**
 * Tell LIVE's picker the Bible this service reads from, when that changed.
 * Called after everything that can change it — this service's choice, the
 * saved default, an online Bible coming or going (a refused key, a listing
 * that drops NIV, the key working again) — so the picker never names a
 * Bible the reads have quietly left. A verse merely re-read in another one
 * (a phone naming it, a catch upgraded to its online text) does not move it.
 */
function announceVersion(version = activeVersion(false)): void {
  if (version === announcedVersion) return
  announcedVersion = version
  emitVersionChanged(version)
}

/**
 * Change this service's Bible (null: back to the church's default).
 *
 * `restage` re-reads the verse waiting in preview in the new version — what
 * the preacher means by "read that in the BSB" straight after a verse. The
 * LIVE dropdown and the end of a service do not: a catch from minutes ago
 * coming back as a fresh card would be the engine acting on its own.
 */
function setSessionVersion(requested: string | null, restage = false): string {
  if (requested !== null && !installedVersions().includes(String(requested).toUpperCase())) {
    resolveVersion(requested) // says so in the service log; the session stays as it was
    return activeVersion(false)
  }
  const next = requested === null ? null : String(requested).toUpperCase()
  // The same choice twice (a picker answers pointerdown and click) is one change.
  if (next === sessionVersion && !restage) return activeVersion(false)
  sessionVersion = next
  const version = activeVersion(false)
  console.log(`📖 This service's Bible → ${version}${sessionVersion ? '' : ' (the default)'}`)
  if (restage) {
    reEmitCurrentVerseInVersion(version)
  } else {
    // A reading in progress carries on in the new version, not the one it was heard in.
    session.version = undefined
  }
  announceVersion(version)
  return version
}

/* ---- Online Bibles: cache-first, never a wait on the wall ---- */

/** How long an operator's press waits for a chapter not kept yet, before it goes out in the fallback. */
const PRESS_FETCH_MS = 4000
/** The library and the projector's own reads can wait a little longer. */
const READ_FETCH_MS = 8000

/** A YouVersion key this build carries itself — a developer's env or a
 *  hand-baked installer. Published builds carry none and use the gate. */
function ownYouVersionKey(): string {
  return process.env.YOUVERSION_APP_KEY?.trim() || YOUVERSION_DEFAULTS.appKey
}

/**
 * NKJV/NLT live in bible.db. Only additional translations enabled for the
 * build's YouVersion key use a chapter cache.
 */
function openOnlineBibles(): void {
  if (onlineBibles) return
  try {
    const dir = path.join(app.getPath('userData'), 'bibles')
    fs.mkdirSync(dir, { recursive: true })
    const sources: { provider: OnlineBibleProvider; db: Database.Database }[] = []
    const openSource = (filename: string, make: (cache: OnlineBibleCache) => OnlineBibleProvider) => {
      let connection: Database.Database | undefined
      try {
        connection = new Database(path.join(dir, filename))
        const cache = new OnlineBibleCache(connection)
        cache.init()
        sources.push({ provider: make(cache), db: connection })
      } catch (error) {
        connection?.close()
        console.error(`❌ Online Bible cache ${filename} could not open:`, error)
      }
    }
    openSource('online-cache.db', (cache) => new OnlineBibles({
      cache,
      // A developer's .env.local first, then the key compiled into the build.
      // A developer's .env.local first, then a key compiled into the build.
      // Without either, the device's own session token stands in: it goes to
      // the service gate, which swaps it for the real key it keeps.
      appKey: () => ownYouVersionKey() || deviceJwt(),
      bundled: bundledVersions,
      makeClient: (appKey) => new YouVersionClient({
        appKey,
        // A loopback mock, or — when the build has no key of its own — the
        // service gate; safeBaseUrl refuses every other host.
        baseUrl: process.env.YOUVERSION_API_BASE ||
          (ownYouVersionKey() ? undefined : gateBibleBase() ?? undefined),
        allowOrigin: cloudConfig()?.url,
        userAgent: `Trilorah/${app.getVersion()} (+https://trilorah.com)`,
      }),
      onChange: onOnlineBiblesChanged,
      log: (line) => console.log(line),
    }))
    if (!sources.length) return
    onlineBibles = new OnlineBibleLibrary(sources)
    onOnlineBiblesChanged()
    void onlineBibles.refresh()
    // Builds without their own key lean on the device session; once it
    // exists, ask again so the licensed Bibles light up on first run.
    void ensureDeviceSession().then((jwt) => {
      if (jwt && !ownYouVersionKey()) void onlineBibles?.refresh()
    })
    // Hourly: drop chapters past their 30 days, and re-ask once the day's listing is old.
    setInterval(() => { onlineBibles?.purgeStale(); void onlineBibles?.refresh() }, 60 * 60_000).unref()
  } catch (error) {
    console.error('❌ Online Bible library could not open:', error)
    onlineBibles = null
  }
}

/**
 * The pickers refresh. A service on a Bible that just went away — chosen
 * for this service, or the church's default — carries on in the fallback,
 * and LIVE's picker says so; when it comes back, the picker goes back too.
 */
function onOnlineBiblesChanged(): void {
  emitEngineEvent('on-bible-versions-changed', bibleVersionRows())
  // Quietly: the service log speaks when a verse is actually read in the fallback.
  announceVersion()
}

/** Every provider uses the same picker rows; unavailable versions retain a reason. */
function bibleVersionRows(): { versions: BibleVersionRow[]; online: ReturnType<OnlineBibleLibrary<Database.Database>['status']> | null } {
  const rows: BibleVersionRow[] = installedVersions().map((code) => {
    const online = onlineBibles?.version(code)
    return online
      ? { code, name: online.title || versionName(code), source: 'online', available: true, attribution: online.attribution }
      : { code, name: versionName(code), source: 'bundled', available: true,
        attribution: DOWNLOADED_BIBLES[code as DownloadedBibleCode]?.attribution }
  })
  for (const code of Object.keys(DOWNLOADED_BIBLES)) {
    if (!rows.some((r) => r.code === code)) rows.push({ code, name: versionName(code), source: 'bundled', available: false,
      note: 'not in this Bible database' })
  }
  for (const code of WANTED_ONLINE) {
    if (rows.some((r) => r.code === code)) continue
    rows.push({ code, name: versionName(code), source: 'online', available: false,
      note: onlineBibles ? onlineBibles.unavailableNote(code) : 'online Bibles unavailable' })
  }
  return { versions: rows, online: onlineBibles?.status() ?? null }
}

/**
 * The database a verse is read from. An online version's kept chapter comes
 * from its cache; a chapter not kept yet reads from bible.db when it carries
 * the same translation (NKJV, NLT) — same words, no wait — while the licensed
 * copy is quietly fetched for next time. `at` pins the read to a chapter:
 * a reference string, or the ids themselves.
 */
function bibleFor(version: string, at?: { bookId: number; chapter: number } | string | null): Database.Database | null {
  const online = onlineBibles?.databaseFor(version)
  if (!online) return db
  const where = typeof at === 'string' ? chapterOf(at) : at
  if (!where) return online
  if (onlineBibles!.isCached(version, where.bookId, where.chapter)) return online
  if (db && bundledVersions().includes(version)) {
    // The bundled copy stands in; order the licensed chapter behind it.
    void onlineBibles!.ensureChapter(version, where.bookId, where.chapter)
    return db
  }
  return online
}

/** The one chapter a reference reads from (readVersePreview never crosses chapters). */
function chapterOf(reference: string): { bookId: number; chapter: number } | null {
  const parsed = parseReference(reference)
  const bookId = parsed ? resolveBookId(parsed.bookQuery) : undefined
  return parsed && bookId !== undefined && Number.isSafeInteger(parsed.chapter) ? { bookId, chapter: parsed.chapter! } : null
}

/**
 * True when nothing has to be waited for before `reference` can be read in
 * `version`: the chapter is kept, or bible.db carries the same translation
 * and stands in while it is fetched (bibleFor).
 */
function readableNow(reference: string, version: string): boolean {
  if (!onlineBibles?.has(version)) return true
  if (db && bundledVersions().includes(version)) return true
  const at = chapterOf(reference)
  return !at || onlineBibles.isCached(version, at.bookId, at.chapter)
}

/** A Bible that is always here to stand in for an online one: the church's default if it ships, else KJV. */
function bundledFallback(version: string): string {
  const bundled = bundledVersions()
  const saved = String(getSetting('displayVersion') ?? '').toUpperCase()
  return saved !== version && bundled.includes(saved) ? saved : bundled.includes('KJV') ? 'KJV' : bundled[0] ?? 'KJV'
}

/** When an online miss was last explained, per version and reason: once a minute is enough for the log. */
const reportedOnlineMisses = new Map<string, number>()
function sayOnlineFallback(version: string, fallback: string, reason: OnlineFailure): void {
  const key = `${version}:${reason}`
  if (Date.now() - (reportedOnlineMisses.get(key) ?? -Infinity) < 60_000) return
  reportedOnlineMisses.set(key, Date.now())
  const detail = onlineBibles?.failureText(version, reason) ?? failureText(reason)
  console.warn(`📖 ${version} chapter unavailable (${detail}) — showing ${fallback}`)
  setTimeout(() => emitEngineEvent('on-bible-notice', { text: `${version}: ${detail} — using ${fallback}`, requested: version, using: fallback }), 0)
}

/**
 * For an operator's press: wait briefly for an online chapter, then read
 * it — or the fallback, said in the service log, so the press still puts
 * words up. The press itself still goes resolve → stage → push.
 */
async function versionForPress(reference: string, version: string, timeoutMs = PRESS_FETCH_MS): Promise<string> {
  if (readableNow(reference, version)) return version
  const at = chapterOf(reference)!
  const result = await onlineBibles!.ensureChapter(version, at.bookId, at.chapter, timeoutMs)
  if (result.ok) return version
  const fallback = bundledFallback(version)
  sayOnlineFallback(version, fallback, result.reason)
  return fallback
}

/** Changes whenever the wall does: a verse put up or taken down (a song or a picture takes it down first), or the screen state. */
function wallMark(): string {
  return `${verseDelivery.acts}:${screenChanges}`
}

/**
 * An operator's press that may wait for an online chapter (mobile-verse
 * with live, push-to-live). While presses were synchronous, IPC order kept
 * them in order; a press that waits can be overtaken — by a newer press, or
 * by anything else reaching the wall (a song, a picture, clear, black, a
 * remote's push). The answer says whether this press is still the newest
 * act: an overtaken one is dropped, or an old verse would land over the
 * newer thing.
 */
let pressTicket = 0
function startPress(): () => boolean {
  const ticket = ++pressTicket
  const wall = wallMark()
  return () => ticket === pressTicket && wallMark() === wall
}

/**
 * For the engine's own staging, which cannot wait: the version readable
 * now. An online chapter not kept yet is read in the fallback for the
 * moment and fetched in the background; `onReady` (a PREVIEW re-stage,
 * never the wall) runs if it arrives.
 */
function versionForCatch(reference: string, version: string, onReady?: () => void): string {
  if (readableNow(reference, version)) return version
  const at = chapterOf(reference)!
  const fallback = bundledFallback(version)
  void onlineBibles!.ensureChapter(version, at.bookId, at.chapter, READ_FETCH_MS).then((result) => {
    if (result.ok) onReady?.()
    else sayOnlineFallback(version, fallback, result.reason)
  })
  return fallback
}

/** Library, phone and projector reads: fetch the chapter first if it is online and not kept. */
async function ensureReadable(version: string, bookId: number, chapter: number): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!onlineBibles?.has(version)) return { ok: true }
  // bible.db carries the same translation: read it now, bibleFor orders the licensed copy.
  if (db && bundledVersions().includes(version)) return { ok: true }
  const result = await onlineBibles.ensureChapter(version, bookId, chapter, READ_FETCH_MS)
  return result.ok ? result : { ok: false, error: `${version} couldn’t load — ${onlineBibles.failureText(version, result.reason)}.` }
}

const suggestionTracker = new SuggestionTracker()
const readingContext = new ReadingContext()
const liveReading = () => screen.get() === 'live' ? verseDelivery.live : null
let captionReading: string[] = []
let previousLine: { text: string; at: number } | undefined

// Only the passage the operator put on screen supplies vocabulary. A false
// suggestion must never make its own words more likely in the next draft.
function syncSpeechReading() {
  const live = liveReading()
  captionReading = live && versionInfo(live.version)?.language === 'English'
    ? live.verses.slice(0, 3).map(v => verseToText(v.text)) : []
  if (!activeASR?.setReadingHints) return
  const terms = captionReading.join(' ').match(/[a-z]{5,}/gi) ?? []
  activeASR.setReadingHints(terms.filter(w => !/^(?:their|there|these|those|shall|which|would|should|about|every|among|themselves|where|because|before|after|other)$/i.test(w)))
}

function clearLiveReading() {
  verseDelivery.clearLive()
  descriptions.reset()
  clearScope()
  resetStoryMemory()
  syncSpeechReading()
}

// An evidence update cannot create or revive a catch, restart its timer or
// change any scripture text. Only the operator's existing card consumes it.
function noteReadingEvidence(reading: NonNullable<typeof verseDelivery.preview>, evidence: string[]) {
  const reference = `${reading.book} ${reading.chapter}:${reading.verse}${reading.endVerse ? '-' + reading.endVerse : ''}`
  emitEngineEvent('on-reading-evidence', { reference, version: reading.version, evidence })
}
// Two independent histories share the same immutable local index. Neither
// typing a search nor clicking Find reference may move the speaker's place.
const speechSearch = new ScriptureSearch()
const manualSearch = new ScriptureSearch()
const descriptions = new DescriptionFlow(speechSearch)
const heardWindow = new HeardWindow()
/** Names, stories, meaning, who "he" is and what is being preached, in one place. */
const allusionFinder = new AllusionFinder({ semantic: null, judge: null, detectStory: text => asStory(manualSearch.find(text)) })
let lastScope: { label: string; at: number } | null = null

// A book/chapter has no verse to preview. Keep it entirely outside the
// delivery, queue, reference resolver, remote and projector event paths.
function clearScope() {
  if (!lastScope) return
  lastScope = null
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('on-scripture-scope', null)
}

function offerScope(scope: ScriptureScope, confidence: number) {
  if (!mainWindow || mainWindow.isDestroyed() || !db || resolveBookId(scope.book) === undefined) return
  if (scope.scope === 'chapter' && !verseExists(scope.book, scope.chapter, 1)) return
  if (getSetting('falsePositiveFilterEnabled') && transitionDetector && falsePositiveFilter.shouldBlock(
    { book: scope.book, chapter: scope.chapter, verse: null, source: 'passage', confidence },
    recentTranscriptBuffer, transitionDetector.getCurrentSegment().type
  )) return
  const label = scopeLabel(scope)
  const at = Date.now()
  if (lastScope?.label === label && at - lastScope.at < 12_000) return
  lastScope = { label, at }
  mainWindow.webContents.send('on-scripture-scope', scope)
}
/** Recent finals that reached no other matcher, for an allusion split across two. */
let allusionFinals: { text: string; at: number }[] = []
/** Bumped on every reset, so a search that was under way knows it is stale. */
let storyEpoch = 0
let spokenSearchEpoch = 0

const transcriptUpdates = new TranscriptUpdates()

function resetSpokenSearch() {
  descriptions.reset()
  clearScope()
  previousLine = undefined
  readingContext.stage(null)
  transcriptUpdates.reset()
  voiceCommands?.resetUtterance()
  discardPartialReference()
  heardWindow.reset()
  allusionFinder.names.reset()
  allusionFinder.sermon.reset()
  spokenSearchEpoch++
}

function resetStoryMemory() {
  allusionFinals = []
  storyEpoch++
}

/** Vectors and the two small models ship beside the app; without them allusions are off. */
async function loadSemanticMatcher() {
  const roots = [process.resourcesPath, path.join(process.cwd(), 'electron', 'data', 'passages'), path.join(process.cwd(), 'data')].filter(Boolean)
  const vectors = roots.map(root => path.join(root, 'bsb-vectors.bin')).find(file => fs.existsSync(file))
  const model = (name: string) => roots.map(root => path.join(root, 'models', name)).find(dir => fs.existsSync(path.join(dir, 'model_quantized.onnx')))
  const sentenceModel = model('all-MiniLM-L6-v2')
  if (!vectors || !sentenceModel) { console.log('ℹ️ Allusion matching off: vectors or sentence model not installed'); return }
  try {
    const matcher = new SemanticMatcher()
    if (!matcher.loadVectors(vectors)) { console.warn('⚠️ Allusion vectors do not match the passage corpus. Run npm run passages:vectors.'); return }
    matcher.setEmbedder(await loadEmbedder(sentenceModel))
    // The judge is optional: without it the automatic path keeps its stricter thresholds.
    const judgeModel = model('ms-marco-MiniLM-L-6-v2')
    const judge = judgeModel ? await loadJudge(judgeModel).catch(() => null) : null
    allusionFinder.install(matcher, judge)
    console.log(`🧭 Allusion matching ready${judge ? '' : ' (judge model not installed)'}`)
  } catch (error) {
    console.warn('⚠️ Allusion matching unavailable:', error)
  }
}

/**
 * Last resort on a final: nothing was named, quoted or retold in the Bible's
 * own words. A passage is staged only when the judge says the sentence is
 * about it, and only if nothing else reached the preview while it was thinking.
 */
function suggestAllusion(text: string) {
  // Leave inference time for speech when a backlog develops. Explicit
  // references, commands, quotations and operator searches still run.
  if (activeASR?.catchingUp?.() || protectsReading(lastDisplayedRef) || readingContext.discussing(liveReading())) {
    allusionFinals = []
    return
  }
  if (!allusionFinder.meaning || (screen.get() === 'live' && verseDelivery.live)) return
  const now = Date.now()
  allusionFinals = [...allusionFinals.filter(final => now - final.at < 12_000), { text, at: now }].slice(-4)
  const words = text.split(/\s+/).filter(Boolean)
  const heard = words.length >= 8 ? text : allusionFinals.map(final => final.text).join(' ').split(/\s+/).slice(-25).join(' ')
  const revision = previewRevision
  const epoch = storyEpoch
  void allusionFinder.suggest(heard, now).then((best) => {
    if (!best || previewRevision !== revision || storyEpoch !== epoch) return
    stageRecognizedPassage({
      book: best.book, chapter: best.chapter, verse: best.verse,
      endVerse: best.endVerse > best.verse ? best.endVerse : null,
      source: 'passage', passageId: best.passageId, evidence: best.evidence
    }, heard)
  }).catch(() => undefined)
}
let pendingRecognition: ScriptureRecognition | undefined
/*
 * An operator's own push stages its verse through the session like a heard
 * one, so the stage-then-promote round trip and the session's place (for a
 * spoken "next verse") stay as they are. Without a mark, the windows took
 * that preview as a catch — a card in the caught pane for the verse the
 * operator was already putting up — and it ran the candidates, polls and
 * grace window with the last resolver confidence as if it had been heard.
 * Only Go live and push-by-reference set it; a queued or typed reference
 * that merely stages is still a catch.
 */
let operatorStaging = false
function stageOperatorPush(stage: () => boolean): boolean {
  operatorStaging = true
  try { return stage() } finally { operatorStaging = false }
}
let provisionalRecognition: {
  candidate: RecognitionCandidate
  recognition: ScriptureRecognition
  previous: DisplayedRef | null
} | null = null

// A draft must not earn protection against its own correction on the final.
function confirmedReading() {
  return provisionalRecognition && currentPreviewData?.recognition?.suggestionId === provisionalRecognition.recognition.suggestionId
    ? provisionalRecognition.previous : lastDisplayedRef
}

function withdrawProvisionalRecognition(): void {
  if (!provisionalRecognition) return
  const { candidate, recognition, previous } = provisionalRecognition
  provisionalRecognition = null
  suggestionTracker.withdraw(recognition.suggestionId)
  if (currentPreviewData?.recognition?.suggestionId === recognition.suggestionId) {
    currentPreviewData = null
    verseDelivery.preview = null
    lastDisplayedRef = previous
    previewRevision++
    session.exitReadingMode()
  }
  broadcastToWindows('on-recognition-withdrawn', { suggestionId: recognition.suggestionId,
    book: candidate.book, chapter: candidate.chapter, verse: candidate.verse, endVerse: candidate.endVerse })
  broadcastState()
}

const session = new ScriptureSession((display: any) => {
  if (!db) return
  if (!operatorStaging && !display.stepped && screen.get() === 'live' && alreadyShowing(verseDelivery.live, { book: display.book, chapter: display.chapter, verse: display.verseStart, endVerse: display.verseEnd })) return
  const wanted = display.version ? resolveVersion(display.version) : activeVersion()
  const reference = `${display.book} ${display.chapter}:${display.verseStart}-${display.verseEnd}`
  /* An online Bible's chapter not kept yet: the catch shows now in the
     bundled fallback, and is re-staged in `wanted` — the preview only,
     and only if nothing has replaced it — when the chapter arrives. */
  let stagedRevision = -1
  const displayVersion = versionForCatch(reference, wanted, () => {
    // The same catch, now in its own Bible: its card is updated, not doubled.
    if (previewRevision === stagedRevision) reEmitCurrentVerseInVersion(wanted, displayVersion)
  })
  let preview
  try {
    preview = readVersePreview(bibleFor(displayVersion, reference)!, reference, displayVersion)
  } catch (e) {
    console.error('❌ DB error:', e)
    return
  }
  if (!preview) return
  const operatorPush = operatorStaging
  clearScope()
  // A descriptive guess is never reintroduced as an explicit reference.
  // Confirmed quotations are observed at the quote priority gate below.
  if (!pendingRecognition || pendingRecognition.source === 'named') descriptions.observe(preview)
  const detection = verseDelivery.stage({
    ...preview,
    ...(operatorPush ? ({ operator: true } as Record<string, unknown>) : { confidence: lastResolverConfidence }),
    ...(pendingRecognition ? { recognition: pendingRecognition, source: pendingRecognition.source } : {}),
    // The session moved on by itself: still a catch, but not a reference named.
    ...(display.stepped ? { stepped: true } : {}),
    // Pass range metadata
    rangeEnd: display.rangeEnd,
    chunkSize: display.chunkSize
  })
  currentPreviewData = detection
  // Keep an explicitly called range while the preacher reads it. Live
  // readings are tracked separately, including operator and follower pushes.
  if (!pendingRecognition) readingContext.stage(operatorPush ? null : detection)
  previewRevision++
  stagedRevision = previewRevision
  // Only a LIVE push lifts a CLEAR. This used to run for previews too, so a
  // reference the engine merely HEARD un-cleared the projector — the verse
  // itself stayed off, but the operator's blank screen came back on. The
  // session only ever emits previews (isPreview is hardcoded true there), so
  // in practice this branch is dormant and pushPreviewToLive is the lifter.
  if (!detection.isPreview) screen.onContentPushed()
  // Marked on the message only: the stored preview may be re-sent later (a
  // translation switch) and must read as itself then.
  emitVerseDetected(operatorPush ? { ...detection, operatorPush: true } : detection)
  const refStr = detection.endVerse
    ? `${detection.book} ${detection.chapter}:${detection.verse}-${detection.endVerse}`
    : `${detection.book} ${detection.chapter}:${detection.verse}`
  const cloudVerseId = pushDetectedVerse(
    refStr,
    'ml',
    0.7,
    !detection.isPreview
  )
  if (cloudVerseId) {
    detection.cloudId = cloudVerseId
    currentPreviewData.cloudId = cloudVerseId
  }
  if (!detection.isPreview) {
    displayTimingManager.onVerseDisplayed(detection.text)
  }
  session.setCurrentVerseText(detection.text)
  // --- agentic layer (added post-recovery) ---
  lastDisplayedRef = {
    book: detection.book,
    chapter: detection.chapter,
    verse: detection.verse,
    displayedAt: Date.now()
  }
  intentEngine.onReferenceDetected()
  if (detection.isPreview && detection.text && lastResolverConfidence !== undefined && !operatorPush) {
    const preacherId = activePreacherId()
    // Ranked candidates: the primary plus ASR-confusion alternates, quote
    // matches and context. Feeds the clash rule, the operator prompt and
    // the congregation poll.
    const ranked = buildCandidates(
      {
        book: detection.book,
        chapter: detection.chapter,
        verse: detection.verse,
        endVerse: detection.endVerse,
        confidence: lastResolverConfidence
      },
      {
        verseExists,
        recentRefs: lastDisplayedRef ? [{ book: lastDisplayedRef.book, chapter: lastDisplayedRef.chapter }] : [],
        quoteCandidates: lastQuoteCandidates,
        seasonalBoost: getSetting('seasonalEnabled')
          ? (b) => Math.round((seasonalBoost(b, detection.chapter, new Date()) - 1) * 100)
          : undefined,
        heardText: lastHeardText
      }
    )
    // A quotation supplies words, not a spoken chapter or number that
    // could have been misheard. Keep only alternatives with real evidence.
    const candidates = pendingRecognition?.source === 'quote'
      ? ranked.filter(c => c.source !== 'confusion') : ranked
    lastQuoteCandidates = []
    lastCandidates = candidates
    emitEngineEvent('on-candidates', { ref: refStr, candidates })
    if (getSetting('companionPollsEnabled')) {
      polls.maybeOpen(candidates, {
        minTop: getSetting('companionPollMinTop'),
        maxTop: getSetting('companionPollMaxTop'),
        minSecond: getSetting('companionPollMinSecond'),
        ttlMs: getSetting('companionPollTtlMs'),
        cooldownMs: getSetting('companionPollCooldownMs')
      })
    }
    const decision = autoMode.decide(preacherId, candidates, {
      manualOnly: true,
      graceWindow: !!getSetting('graceWindowEnabled'),
      clashMarginPts: getSetting('clashMarginPts')
    })
    if (decision.action === 'arm-grace') {
      // Hold as preview; reading provides a hint for the operator.
      intentEngine.armGraceWindow(refStr, detection.text)
    }
    // 'hold-clash' and 'preview': stays on preview; UI shows the candidates.
  }
  broadcastState()
})

/** The reference as Trilorah's Bible names it ("Psalms 23:1-3"), or null when it has no such passage. */
function canonicalReference(reference: string, requested?: string): string | null {
  if (!db) return null
  try {
    const version = requested ? resolveVersion(requested) : activeVersion()
    const readable = versionForCatch(reference, version)
    const p = readVersePreview(bibleFor(readable)!, reference, readable)
    if (!p) return null
    const range = p.endVerse && p.endVerse !== p.verse ? `-${p.endVerse}` : ''
    return `${p.book} ${p.chapter}:${p.verse}${range}`
  } catch { return null }
}

function stageVerseReference(reference: string, requested?: string): boolean {
  if (!db) return false
  const version = requested ? resolveVersion(requested) : activeVersion()
  try {
    // The passage must exist; an online chapter still on its way is checked in the fallback.
    const readable = versionForCatch(reference, version)
    const preview = readVersePreview(bibleFor(readable, reference)!, reference, readable)
    if (!preview) return false
    if (recentReview && recentReview.preacherId === activePreacherId() && Date.now() - recentReview.ts < 30_000 &&
        recentReview.ref !== `${preview.book} ${preview.chapter}:${preview.verse}`) {
      ledger?.markOperatorChange(recentReview.preacherId, recentReview.id)
    }
    session.onReferenceDetected({
      book: preview.book, chapter: preview.chapter, verse: preview.verse,
      rangeEnd: preview.endVerse, version
    })
    return true
  } catch (error) {
    console.error('Could not load selected verse:', error)
    return false
  }
}

/*
 * Everything heard goes through here: the speech provider's words, and words fed in by
 * text (the console's and the CLI's `hear`) to rehearse without a microphone or to
 * prove what a sentence does. Nothing below can tell the two apart - that is the point.
 */
function onHeard(rawText: string, isFinal: boolean, display?: string, wordTimings?: WordTiming[] | null): void {
      if (!transcriptUpdates.accept(display ?? rawText, isFinal, wordTimings?.[0]?.s)) return
      // Per-preacher vocabulary fixes proper nouns before anything reads the text.
      lastRawHeardText = rawText
      let text = rawText
      const vocabPid = activePreacherId()
      if (vocabPid) {
        text = teachTranscript(vocabPid, rawText)
      }
      lastHeardText = text
      console.log(`📝 ${isFinal ? 'Final' : 'Partial'}: ${text}`)
      emitTranscript(text)
      const now = Date.now()
      const caption = englishSpeech(getSetting('asrLanguage') || 'en-US')
        ? contextualCaption({ raw: rawText, corrected: text, display, isFinal, reading: captionReading,
          previous: previousLine && now - previousLine.at < 4000 ? previousLine.text : undefined })
        : undefined
      if (isFinal) previousLine = { text: (display ?? rawText).slice(-160), at: now }
      emitTranscriptLine(display ?? text, isFinal, caption)
      heardWindow.note(text, isFinal)
      if (isFinal) allusionFinder.names.note(text)
      // Detection always watches final speech, independently of optional AI tools.
      if (isFinal && transitionDetector) {
        const speakers = wordTimings?.map(w => w.speaker).filter((s): s is number => s !== undefined) ?? []
        const speaker = speakers.length && new Set(speakers).size === 1 ? speakers[0] : undefined
        transitionDetector.processTranscript(text, speaker)
        serviceAgent?.processTranscript(text, true)
      }
      if (isFinal) {
        const segType = transitionDetector?.getCurrentSegment().type ?? 'unknown'
        pushTranscriptChunk(text, true, segType, wordTimings)
      }
      const words = text.toLowerCase().split(/\s+/).filter(Boolean)
      if (isFinal) {
        recentTranscriptBuffer.push(...words)
        if (recentTranscriptBuffer.length > 30) {
          recentTranscriptBuffer = recentTranscriptBuffer.slice(-30)
        }
      }
      // Intent engine sees everything — it tracks what the preacher is DOING.
      intentEngine.process(text)
      // One route for both fast and final navigation. In particular a
      // debounced action cannot fall through to a second command parser.
      if (preacherCommandsEnabled() && voiceCommands?.process(text, isFinal)) {
        withdrawProvisionalRecognition()
        discardPartialReference()
        getQuoteMatcher().clearBuffer()
        resetStoryMemory()
        if (voiceCommands.isInPrayer()) { descriptions.reset(); clearScope() }
        return
      }
      // The renderer follows an actual live reading. An unaccepted
      // suggestion must never advance from its last three words alone.
      if (getSetting('agentEnabled')) {
        displayTimingManager.onTranscript(text, isFinal)
        if (isFinal && transitionDetector) {
          mediaMatcher.processTranscript(
            text,
            transitionDetector.getCurrentSegment().type
          )
        }
      }
      if (slowPath) {
        slowPath.enqueue({
          text,
          timestamp: Date.now(),
          isFinal,
          segment: transitionDetector?.getCurrentSegment().type ?? 'unknown'
        })
      }
      const quoteMatcher = getQuoteMatcher()
      quoteMatcher.updateTranscript(text, isFinal)
      handleASRText(text, isFinal)
}

function acceptSpeechCue(resolve: () => boolean) {
  if (!isListening || (preacherCommandsEnabled() && voiceCommands?.isInPrayer()) || !resolve()) return
  getQuoteMatcher().clearBuffer()
  resetStoryMemory()
  suggestionTracker.reset()
  withdrawProvisionalRecognition()
}

function startASR(deviceLabel?: string) {
  if (isListening) return
  if (speechBusy() && deviceLabel !== PRACTICE_SERMON_DEVICE) { emitASRStatus('Error: Finish the speech download or test before listening.'); return }
  if (training.active) { emitASRStatus('Finish voice training before starting a service.'); return }
  resetSpokenSearch()
  withdrawProvisionalRecognition()
  getQuoteMatcher().reset()
  resetStoryMemory()
  suggestionTracker.reset()
  lastNamedPassage = null
  /* The practice sermon stands in for a microphone, and is not a service. */
  activeASR = deviceLabel === PRACTICE_SERMON_DEVICE ? practiceSermonProvider : speechFor(getSetting('asrProvider'))
  listeningDevice = deviceLabel ?? ''
  setRehearsal(activeASR.id === 'practice')
  console.log(`🎤 Starting ASR (${activeASR.id})...`, deviceLabel ? `(device: ${deviceLabel})` : '(default device)')
  // Both of these BEFORE start(), never after. A provider that cannot run at
  // all — Deepgram chosen with no access, or a speech model that cannot load —
  // reports its error synchronously, from inside start(). Setting the status
  // and the guard afterwards overwrote that error with "Connecting..." and
  // re-armed the guard the error handler had just released: the pill sat on
  // "connecting" forever and the button went dead.
  isListening = true
  emitASRStatus('Connecting...')
  activeASR.start(
    onHeard,
    // onError callback
    (error) => {
      activeASR?.stop()
      console.error('❌ ASR error:', error)
      emitASRStatus('Error: ' + error.message)
      // Release the guard below, or a connection that failed on open would
      // wedge the button: isListening stayed true, so every later Start
      // returned immediately and only Stop could clear it.
      isListening = false
      resetSpokenSearch()
      withdrawProvisionalRecognition()
      getQuoteMatcher().reset()
      resetStoryMemory()
      suggestionTracker.reset()
      activeASR = null
    },
    deviceLabel,
    // onStatus callback — model download progress, and the provider's own
    // 'Listening...' once it is really capturing.
    (message) => emitASRStatus(message),
    cue => acceptSpeechCue(() => sendVerseNumber(cue, session.getState())),
    cue => acceptSpeechCue(() => sendBookCue(cue, !!activeASR?.catchingUp?.()))
  )
  syncSpeechReading()
  // The status pill is left to the provider from here: it is the only thing
  // that knows whether audio is actually flowing.
}

function stopASR() {
  transitionDetector?.sermonStart.suspend()
  resetSpokenSearch()
  if (!isListening) return
  activeASR?.stop()
  activeASR = null
  setRehearsal(false)
  isListening = false
  withdrawProvisionalRecognition()
  getQuoteMatcher().reset()
  resetStoryMemory()
  suggestionTracker.reset()
  emitASRStatus('Stopped')
  warmSpeech()
}

function handleMLVerseDetection(data: any) {
  console.log('🔍 Raw ML data:', JSON.stringify(data))
  // --- agentic layer (added post-recovery) ---
  if (preacherCommandsEnabled() && voiceCommands?.isInPrayer()) {
    console.log('🙏 Prayer mode — detection suppressed')
    return
  }
  // Learned per-preacher alias: "rome and" → Romans
  if (data.book && resolveBookId(data.book) === undefined && ledger) {
    const alias = ledger.resolveAlias(activePreacherId(), data.book)
    if (alias) {
      // Stored value may be a full ref ("Romans 8:1") or a bare book name.
      const bookOnly = alias.replace(/\s+\d+(?::\d+)?$/, '')
      console.log(`🔤 Alias resolved: "${data.book}" → ${bookOnly}`)
      data = { ...data, book: bookOnly }
    }
  }
  if (data.alternateBooks?.length && data.chapter && data.verse) {
    const books = data.alternateBooks.filter((book: string) => verseExists(book, data.chapter, data.verse) &&
      (!data.endVerse || verseExists(book, data.chapter, data.endVerse)))
    if (books.length) emitEngineEvent('on-scripture-ambiguity', { books, chapter: data.chapter, verse: data.verse, endVerse: data.endVerse, heard: lastHeardText })
    return
  }
  if (data.alternateBooks?.length) return
  if (screen.get() === 'live' && alreadyShowing(verseDelivery.live, data)) return
  if (typeof data.confidence === 'number') lastResolverConfidence = data.confidence
  // Seasonal prior: in-season chapters get a small confidence boost
  if (getSetting('seasonalEnabled') && typeof data.confidence === 'number') {
    const boost = seasonalBoost(data.book, data.chapter ?? null, new Date())
    if (boost > 1) {
      data = { ...data, confidence: Math.min(1, data.confidence * boost) }
    }
  }
  // "We'll come back to that" — queue instead of display
  if (intentEngine.shouldDefer() && data.chapter) {
    const ref = `${data.book} ${data.chapter}:${data.verse || 1}`
    verseQueue.push({ ref, reason: 'deferred by preacher', ts: Date.now() })
    emitQueueUpdated(verseQueue)
    console.log(`🗂️ Queued (deferred): ${ref}`)
    return
  }
  const refString = `${data.book} ${data.chapter}:${data.verse ?? ''}`
  queueRecognitionReview(data)
  if (data.confidence < 0.85) {
    console.log('⏭️ Low confidence:', refString, data.confidence)
    return
  }
  console.log(`🎯 ML Detected: ${refString} (confidence: ${data.confidence})`)
  console.log(`   → verse from ML: ${data.verse} (type: ${typeof data.verse})`)
  if (getSetting('falsePositiveFilterEnabled') && transitionDetector) {
    const segment = transitionDetector.getCurrentSegment()
    if (falsePositiveFilter.shouldBlock(
      { book: data.book, chapter: data.chapter, verse: data.verse, confidence: data.confidence, explicitBook: data.explicitBook },
      recentTranscriptBuffer,
      segment.type
    )) {
      return
    }
  }
  if (data.book && data.chapter && data.verse && !verseExists(data.book, data.chapter, data.verse)) return
  if (data.book && data.chapter && data.endVerse && !verseExists(data.book, data.chapter, data.endVerse)) return
  if (!shouldEmit(detectionKey(data))) {
    console.log('⏭️ Skipping duplicate:', refString)
    return
  }
  if (data.book && !data.verse && (data.chapter || intentEngine.allowBareBook())) {
    clearScope()
    descriptions.observe({ book: data.book, chapter: data.chapter })
  }
  session.onReferenceDetected({
    book: data.book,
    chapter: data.chapter,
    verse: data.verse || null,
    rangeEnd: data.rangeEnd || data.endVerse || null
  })
}

function lookupVerseText(book: string, chapter: number, verse: number, version = 'KJV'): string {
  const bookId = resolveBookId(book)
  const source = bookId === undefined ? null : bibleFor(version, { bookId, chapter })
  if (source && bookId !== undefined) {
    try {
      const row = source
        .prepare(
          `SELECT verse as text FROM bible
           WHERE Book = ? AND Chapter = ? AND Versecount = ? AND Version = ?`
        )
        .get(bookId, chapter, verse, version) as { text: string } | undefined
      return row?.text || ''
    } catch {
      return ''
    }
  }
  return ''
}

let lastNamedPassage: { name: string; at: number } | null = null

function handleVerseJump(text: string): boolean {
  if (!preacherCommandsEnabled() || voiceCommands?.isInPrayer() || !session.onVerseJump(text)) return false
  if (session.currentVerse !== null) voiceCallbacks.onCommand({
    kind: 'correction-verse', utterance: text, phrase: text, value: session.currentVerse, ts: Date.now()
  })
  return true
}

function handleASRText(text: string, isFinal = true) {
  // A slower meaning search from an older final cannot overtake this turn.
  if (isFinal) storyEpoch++
  if (activeCommandConfig.ignoreTails?.length) {
    text = stripIgnoreTails(text, activeCommandConfig.ignoreTails)
  }
  if (isFinal && !awaitingSpokenChapter() && handleVerseJump(text)) {
    withdrawProvisionalRecognition()
    const { book, chapter, currentVerse } = session
    discardPartialReference(book && chapter && currentVerse ? { book, chapter, verse: currentVerse } : undefined)
    getQuoteMatcher().clearBuffer()
    resetStoryMemory()
    return
  }
  const before = previewRevision
  const completeReference = sendTranscript(text, isFinal)
  if (previewRevision !== before || completeReference || awaitingSpokenChapter()) {
    // A complete spoken reference wins over older words in the quote buffer.
    getQuoteMatcher().clearBuffer()
    resetStoryMemory()
    suggestionTracker.reset()
    withdrawProvisionalRecognition()
    return
  }
  // The quote buffer already received the draft. When recognition is
  // behind, spend time on explicit calls first and search the reading on
  // the final instead of ranking every outdated revision across editions.
  if (!isFinal && activeASR?.catchingUp?.()) return
  if (isFinal && !voiceCommands?.isInPrayer()) {
    const match = readingContext.observe(text, liveReading())
    if (match) {
      noteReadingEvidence(match.reading, [text])
      if (match.reading === verseDelivery.preview && session.book === match.reading.book &&
          session.chapter === match.reading.chapter && lastDisplayedRef) {
        // An internal position for preview-only navigation. Never re-stage the range.
        session.currentVerse = match.verse
        lastDisplayedRef = { ...lastDisplayedRef, verse: match.verse, displayedAt: Date.now() }
      }
    }
  }
  // Keep the words available for a distinctive continuation. A speech
  // introduction alone should not launch a quote, story or meaning search.
  if (isQuoteLeadIn(text)) {
    withdrawProvisionalRecognition()
    resetStoryMemory()
    return
  }
  // A quote within a named passage is more precise than its title. Keep an
  // interim Psalm 23:1 when "the Lord is my shepherd" becomes final rather
  // than withdrawing it and replacing it with the whole named psalm.
  const named = isFinal ? descriptions.named(text) : null
  const matcher = getQuoteMatcher()
  const matches = quotesForNamedPassage(matcher.findAllQuotedVerses(), named)
  const displayBible = matches.length ? activeVersion() : null
  const quoteResults = displayBible ? matches.map(hit => quoteForVersion(hit, displayBible)) : matches
  if (preacherCommandsEnabled() && voiceCommands?.isInPrayer()) {
    withdrawProvisionalRecognition()
    clearScope()
    descriptions.reset()
    resetStoryMemory()
    return
  }
  // A genuinely new named passage still beats unrelated older context.
  // Even a repeated title consumes its chunk instead of reviving a story.
  if (named && quoteResults.length === 0) {
    withdrawProvisionalRecognition()
    if (!(lastNamedPassage?.name === named.name && Date.now() - lastNamedPassage.at < 60_000)) {
      const accepted = stageRecognizedPassage({
        book: named.book, chapter: named.chapter, verse: named.verse,
        endVerse: named.end > named.verse ? named.end : null,
        source: 'named', evidence: [named.name]
      }, text)
      if (accepted) lastNamedPassage = { name: named.name, at: Date.now() }
    }
    getQuoteMatcher().clearBuffer()
    resetStoryMemory()
    return
  }
  // Only a source clarification or independently supported range can
  // resolve a shared quotation. Never fill the gap with a weaker result.
  if (matcher.waitingForContext) {
    const decision = isFinal && descriptions.finish(text, descriptionContext(true))
    withdrawProvisionalRecognition()
    if (decision) handleDescription(text, decision)
    else resetStoryMemory()
    return
  }
  // The tracker owns duplicate suppression across quote/story refinements.
  // Retain the strongest current quotation even when it was already suggested.
  if (quoteResults.length > 0) {
    const best = quoteResults[0]
    const bestBook = best.ref.split(' ').slice(0, -1).join(' ')
    const quote = { ...best, book: bestBook, matchedWords: best.matchedWords ?? 0 }
    let replacesDescription = false
    let corroborated = false
    if (!named) {
      if (isFinal) {
        const decision = descriptions.finish(text, { ...descriptionContext(false), quote })
        replacesDescription = !!decision.replacesDescription
        corroborated = !!decision.corroborated
        if (!decision.preferQuote) {
          withdrawProvisionalRecognition()
          handleDescription(text, decision)
          return
        }
      } else if (!descriptions.allowDraft(text, quote)) {
        withdrawProvisionalRecognition()
        return
      }
    }
    if ((!replacesDescription && protectsReading(confirmedReading(), quote)) ||
        (readingContext.discussing(liveReading()) && (best.matchedWords ?? 0) < 7 &&
          !corroborated &&
          !readingContext.covers({ book: bestBook, chapter: best.chapter, verse: best.verse, source: 'quote' }, liveReading()))) {
      withdrawProvisionalRecognition()
      return
    }
    lastQuoteCandidates = candidatesFromQuotes(quoteResults.filter(q => (q.matchedWords ?? 0) >= (best.matchedWords ?? 0) - 1).slice(0, 4))
    const accepted = stageRecognizedPassage({
      book: bestBook, chapter: best.chapter, verse: best.verse, source: 'quote', evidence: [best.phrase || text]
    }, text, best.confidence, isFinal)
    // Alternatives are available on the catch itself. Only the operator
    // should add a runner-up to the queue.
    lastQuoteCandidates = []
    if (accepted && isFinal && (best.matchedWords ?? 0) >= 7 && best.confidence >= 0.85) {
      confirmSpokenQuote(bestBook, best.chapter, best.verse, verseExists)
      descriptions.confirmQuote(quote)
    }
    if (!accepted) withdrawProvisionalRecognition()
    resetStoryMemory()
    return
  }
  withdrawProvisionalRecognition()
  if (isFinal) handleDescription(text, descriptions.finish(text, descriptionContext(false)))
}

function handleDescription(text: string, { hit, allowMeaning }: ReturnType<DescriptionFlow['finish']>) {
  if (allowMeaning) { suggestAllusion(text); return }
  resetStoryMemory()
  if (!hit) return
  const scope = broadScope(hit)
  if (scope) { offerScope(scope, hit.confidence); return }
  if (hit.chapter && hit.verse) stageRecognizedPassage({
    book: hit.book, chapter: hit.chapter, verse: hit.verse, endVerse: hit.endVerse,
    source: 'passage', passageId: hit.passageId, evidence: hit.evidence
  }, text, hit.confidence, true, hit)
}

function descriptionContext(ambiguous: boolean) {
  const live = liveReading()
  return {
    last: confirmedReading(), live: !!live, discussing: readingContext.discussing(live),
    praying: !!voiceCommands?.isInPrayer(), ambiguous,
    priorDescription: verseDelivery.preview?.recognition?.source === 'passage',
    priorQuote: !provisionalRecognition && verseDelivery.preview?.recognition?.source === 'quote'
  }
}

function stageRecognizedPassage(candidate: RecognitionCandidate, heard: string, strength?: number, isFinal = true, description?: ScopeHit): boolean {
  // While scripture is live, keep broad story and semantic guesses out
  // of the operator's way. References, names and quotes still go through.
  const live = liveReading()
  // DescriptionFlow already applied the preview guard and checked for an
  // explicit change of source. Unanchored meaning searches always defer.
  if (candidate.source === 'passage' && ((!description && protectsReading(lastDisplayedRef)) ||
      readingContext.discussing(live) || live)) return false
  if (readingContext.covers(candidate, live)) {
    withdrawProvisionalRecognition()
    return true
  }
  // A heading locates the search area. Only put the supported lines on the card.
  if (!description?.precise && db && candidate.endVerse && candidate.endVerse > candidate.verse) {
    const bookId = resolveBookId(candidate.book)
    if (bookId === undefined) return false
    const rows = readVerseRange(db, bookId, candidate.chapter, candidate.verse, candidate.endVerse, 'KJV')
    candidate = focusPassage(candidate, rows, heard)
  }
  if (!db || !verseExists(candidate.book, candidate.chapter, candidate.verse)) return false
  if (candidate.endVerse && !verseExists(candidate.book, candidate.chapter, candidate.endVerse)) return false
  // A reference existing in another translation is not enough: only accept a
  // suggestion when the entire requested passage can actually be previewed.
  const reference = `${candidate.book} ${candidate.chapter}:${candidate.verse}-${candidate.endVerse ?? candidate.verse}`
  /* An online chapter not kept yet is checked in the fallback. The session
     is still handed the Bible the service reads from: it stages the catch
     in the fallback for now, fetches the chapter, and re-stages the preview
     when it arrives — handing it the fallback left the catch there. */
  const version = activeVersion()
  const readable = readableNow(reference, version) ? version : bundledFallback(version)
  if (!readVersePreview(bibleFor(readable, reference)!, reference, readable)) return false
  if (getSetting('falsePositiveFilterEnabled') && transitionDetector && falsePositiveFilter.shouldBlock(
    { ...candidate, confidence: strength },
    [...recentTranscriptBuffer, ...heard.toLowerCase().split(/\s+/)].slice(-60),
    transitionDetector.getCurrentSegment().type
  )) return false
  if (provisionalRecognition) {
    const previous = provisionalRecognition.candidate
    const broadens = previous.book === candidate.book && previous.chapter === candidate.chapter &&
      candidate.verse <= previous.verse && (candidate.endVerse ?? candidate.verse) >= (previous.endVerse ?? previous.verse) &&
      (candidate.endVerse ?? candidate.verse) - candidate.verse > (previous.endVerse ?? previous.verse) - previous.verse
    if (broadens) withdrawProvisionalRecognition()
  }
  const recognition = suggestionTracker.accept(candidate)
  if (!recognition) {
    if (isFinal && candidate.evidence?.length && verseDelivery.preview?.recognition &&
        alreadyShowing(verseDelivery.preview, candidate)) {
      noteReadingEvidence(verseDelivery.preview, candidate.evidence)
    }
    if (isFinal) provisionalRecognition = null // The final confirms the preview.
    return true
  }
  if (provisionalRecognition && provisionalRecognition.recognition.suggestionId !== recognition.suggestionId) {
    withdrawProvisionalRecognition()
  }
  if (candidate.source !== 'quote') lastQuoteCandidates = []
  lastResolverConfidence = strength
  pendingRecognition = recognition
  try {
    const previous = confirmedReading()
    queueRecognitionReview(candidate, heard)
    session.onReferenceDetected({ ...candidate, rangeEnd: candidate.endVerse, version })
    // An early match must not advance to the following verse when the same
    // unfinished quotation arrives again with its last few words attached.
    session.exitReadingMode()
    provisionalRecognition = isFinal ? null : { candidate, recognition, previous }
  } finally {
    pendingRecognition = undefined
  }
  return true
}

let mainWindow: BrowserWindow | null = null

const outputWindows: Record<string, BrowserWindow | null> = {
  main: null,
  alternate: null,
  third: null
}

/** Output ids whose window is open right now. */
function openOutputIds(): string[] {
  return Object.keys(outputWindows).filter((id) => {
    const win = outputWindows[id]
    return !!win && !win.isDestroyed()
  })
}

/**
 * The dashboard's outputs card and the Settings display map draw what
 * `get-outputs-status` answers. This tells them to ask again: a display came
 * or went, an output window opened or closed, or a job or a display choice
 * changed. Without it they would show the room as it was when they mounted.
 */
function notifyOutputsChanged(): void {
  broadcastToWindows('on-outputs-changed', null)
}

ipcMain.on('output-media-health', (event, data) => {
  const id = Object.keys(outputWindows).find(key => outputWindows[key]?.webContents === event.sender)
  if (!id || !data || !['video', 'image'].includes(data.kind) || typeof data.failed !== 'boolean') return
  publishServiceNotice({
    id: `output-media:${id}:${data.kind}`,
    title: `${data.kind === 'video' ? 'Video' : 'Image'} could not load on ${id}`,
    detail: data.failed ? 'Check that the file is available and supported, then choose it again or replace it in the media library.' : 'The media loaded on this output.',
    severity: 'error', target: 'media', status: data.failed ? 'active' : 'resolved'
  })
})

/** Where this output belongs right now, per the operator's choice and what
 *  is actually plugged in. Read fresh every time: displays come and go, and
 *  so does the setting. */
function placementFor(id: string) {
  return placeOutput(
    id,
    electronScreen.getAllDisplays(),
    electronScreen.getPrimaryDisplay().id,
    getSetting('outputDisplays') as Partial<Record<string, number | 'none'>>
  )
}

/**
 * Put an already-open output where it now belongs.
 *
 * Choosing a screen in Settings used to do nothing at all while the
 * projector was open: the placement was read only inside the constructor,
 * and nothing in the app ever moved a window afterwards. So the operator
 * picked "Display 2", watched the picture stay where it was, and reasonably
 * concluded the setting was broken.
 *
 * Fullscreen has to come off before a move and go back on after — a
 * fullscreen window on macOS owns its Space and ignores setBounds, which is
 * the failure that looks like the move "half worked".
 */
function moveOutputToItsDisplay(id: string): boolean {
  const win = outputWindows[id]
  if (!win || win.isDestroyed()) return false
  const placement = placementFor(id)
  if (placement.disabled) {
    win.close()
    return true
  }
  moveOutputWindow(win, placement, electronScreen.getPrimaryDisplay())
  console.log(
    `🖥️ Output "${id}" moved → ${placement.display ? `display ${placement.display.id}${placement.fullscreen ? ', fullscreen' : ''}` : 'windowed on primary'}`
  )
  return true
}

function createOutputWindow(id: string, title: string) {
  if (placementFor(id).disabled) return
  if (outputWindows[id]) {
    // Already open: honour whatever screen it is meant to be on now, rather
    // than only raising it. Pressing the projector button again is how an
    // operator asks for exactly this.
    moveOutputToItsDisplay(id)
    outputWindows[id]?.focus()
    return
  }
  // The projector gets the external screen. See output/displays.ts.
  const placement = placementFor(id)
  const onDisplay = placement.display?.bounds
  const win = new BrowserWindow({
    ...(onDisplay
      ? { x: onDisplay.x, y: onDisplay.y, width: onDisplay.width, height: onDisplay.height }
      : { width: 1280, height: 720 }),
    fullscreen: placement.fullscreen,
    title,
    transparent: true,
    frame: false,
    // Frameless window
    hasShadow: false,
    backgroundColor: '#00000000',
    // Transparent background
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      // Nobody ever clicks inside the projector window, so Chromium's
      // "a user gesture is needed before sound" rule would leave every
      // video silent there, permanently.
      autoplayPolicy: 'no-user-gesture-required',
      // Keeps painting and timing while covered or shared (see the switches
      // at the top of this file).
      backgroundThrottling: false
    }
  })
  console.log(
    `🖥️ Output "${id}" → ${placement.display ? `display ${placement.display.id} (${onDisplay!.width}×${onDisplay!.height})${placement.fullscreen ? ', fullscreen' : ''}` : 'windowed on primary'}`
  )
  const query = `?outputId=${id}`
  if (isDev) {
    win.loadURL(`http://localhost:5173/output.html${query}`)
  } else {
    win.loadFile(path.join(__dirname, '../dist/output.html'), {
      search: query
    })
  }
  win.on('closed', () => {
    outputWindows[id] = null
    notifyOutputsChanged()
  })
  win.webContents.on('render-process-gone', (_event, details) => {
    if (details.reason === 'clean-exit') return
    publishServiceNotice({ id: `output-crash:${id}`, title: `${title} stopped responding`, detail: 'The output renderer stopped. Reopen this output and check its display before continuing.', severity: 'error', target: 'displays', actions: [{ kind: 'command', command: 'reopen-output', outputId: id, label: 'Reopen output' }] })
    if (!win.isDestroyed()) win.destroy()
  })
  win.webContents.on('did-finish-load', () => {
    publishServiceNotice({ id: `output-crash:${id}`, title: `${title} reopened`, detail: 'The output window loaded again.', severity: 'info', target: 'displays', status: 'resolved' })
  })
  outputWindows[id] = win
  notifyOutputsChanged()
}

function createWindow(opts: { hidden?: boolean } = {}) {
  const { workArea } = electronScreen.getDisplayNearestPoint(electronScreen.getCursorScreenPoint())
  const width = Math.min(1400, workArea.width)
  const height = Math.min(900, workArea.height)
  mainWindow = new BrowserWindow({
    width,
    height,
    x: workArea.x + Math.round((workArea.width - width) / 2),
    y: workArea.y + Math.round((workArea.height - height) / 2),
    // Invisible mode: the window exists (the engine and mic capture live in
    // its renderer) but never shows until asked for from the tray.
    show: !opts.hidden,
    backgroundColor: '#151819',
    // On Windows the title bar takes the app's own colours instead of the
    // person's system colour (the Mac already draws it in the app's tone):
    // the bar is hidden and the caption buttons are drawn over the app in
    // its ink on its ground, whatever theme the computer has. The renderer
    // marks the drag regions along its top edge (studio6/app.css).
    ...(process.platform === 'win32' ? { titleBarStyle: 'hidden' as const, titleBarOverlay: { color: '#151819', symbolColor: '#edeee9', height: 40 } } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      // The operator is often in another app mid-service (Zoom, a browser):
      // the catches' clocks and the phone remote run in this window.
      backgroundThrottling: false
    }
  })
  installCollectionMenus(mainWindow)
  mainWindow.webContents.on('did-start-loading', clearConsoleDesk)
  mainWindow.webContents.on('render-process-gone', clearConsoleDesk)
  if (isDev) {
    mainWindow.loadURL('http://localhost:5173')
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'))
  }
  // The signal window goes with it, or the app could never quit.
  const win = mainWindow
  win.on('closed', () => {
    catchSignalOverlay.dispose()
    // Sender mode closes this window while the app runs on; a destroyed
    // window left here would throw on the next `mainWindow?.webContents`.
    if (mainWindow === win) { mainWindow = null; clearConsoleDesk() }
  })
}

/*
 * Sender mode: this computer only sends its sound to another Trilorah over
 * the network (electron/ndi/networkSound.ts) — the soundboard computer at the
 * back, say. It opens as one small window instead of the operator window,
 * the way vMix Desktop Capture is a small bar, and keeps doing so on every
 * start until "back to Trilorah" is pressed.
 */
let senderWindow: BrowserWindow | null = null
let senderStatusTimer: ReturnType<typeof setInterval> | null = null

function createSenderWindow() {
  if (senderWindow && !senderWindow.isDestroyed()) {
    senderWindow.focus()
    return
  }
  senderWindow = new BrowserWindow({
    width: 460,
    height: 340,
    minWidth: 380,
    minHeight: 320,
    title: 'Trilorah Sender',
    backgroundColor: '#050505',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      // Sound keeps flowing while the window sits behind vMix all service.
      backgroundThrottling: false
    }
  })
  if (isDev) {
    senderWindow.loadURL('http://localhost:5173/sender.html')
  } else {
    senderWindow.loadFile(path.join(__dirname, '../dist/sender.html'))
  }
  senderWindow.on('closed', () => {
    senderWindow = null
    stopSenderStatus()
    stopSending()
  })
}

function stopSenderStatus() {
  if (senderStatusTimer) clearInterval(senderStatusTimer)
  senderStatusTimer = null
}

function sendSenderStatus(error?: string) {
  if (!senderWindow || senderWindow.isDestroyed()) return
  senderWindow.webContents.send('on-network-sound-status', { ...senderStatus(), ...(error ? { error } : {}) })
}

/** Close everything this computer shows, for the switch into sender mode. */
function closeOperatorWindows() {
  if (isListening) stopASR()
  for (const win of Object.values(outputWindows)) if (win && !win.isDestroyed()) win.close()
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close()
}

/*
 * A catch's signal (owner, 2026-10-17: "over other apps too, never on the
 * projector"). The app window asks for its own edges or the whole screen;
 * this lights the screen the operator is on, or lets the window light its
 * edges, and answers 'none' when either would be a screen the room sees.
 */
function outputDisplayIds(): Set<number> {
  const ids = new Set<number>()
  for (const win of Object.values(outputWindows)) {
    if (!win || win.isDestroyed()) continue
    const bounds = win.getBounds()
    const display = electronScreen.getDisplayMatching(bounds)
    // An output that fills its screen. One in a window on the operator's own
    // screen (no projector plugged in) is a preview, not the room's picture.
    const fills = bounds.width >= display.bounds.width && bounds.height >= display.bounds.height
    if (win.isFullScreen() || fills) ids.add(display.id)
  }
  // The projector's screen, even before its window is opened.
  const projector = placementFor('main')
  if (!projector.disabled && projector.display) ids.add(projector.display.id)
  return ids
}

const catchSignalOverlay = new CatchSignalOverlay({
  load: (win) => (isDev ? win.loadURL('http://localhost:5173/signal.html') : win.loadFile(path.join(__dirname, '../dist/signal.html'))),
  outputDisplayIds,
  appWindow: () => mainWindow
})

ipcMain.handle('catch-signal', async (event, signal: unknown, place: unknown): Promise<SignalAnswer> => {
  if (!isCatchSignal(signal)) return 'none'
  if (place === 'screen' && (await catchSignalOverlay.play(signal))) return 'screen'
  // The asking window's own edges — unless that window is on the room's screen.
  const win = BrowserWindow.fromWebContents(event.sender)
  if (!win || win.isDestroyed()) return 'none'
  return outputDisplayIds().has(electronScreen.getDisplayMatching(win.getBounds()).id) ? 'none' : 'window'
})

let designWindow: BrowserWindow | null = null

function createDesignWindow() {
  designWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    title: 'Design Sandbox',
    backgroundColor: '#0a0a0a',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true
    }
  })
  if (isDev) {
    designWindow.loadURL('http://localhost:5173/design.html')
  } else {
    designWindow.loadFile(path.join(__dirname, '../dist/design.html'))
  }
  designWindow.on('closed', () => {
    designWindow = null
  })
}

// The chassis lab (skin.html): the skeuomorphic redesign, built as its own
// page so the current UI is never touched. SKIN=1 opens it beside the app.
let skinWindow: BrowserWindow | null = null

function createSkinWindow() {
  skinWindow = new BrowserWindow({
    width: 1500,
    height: 960,
    title: 'Trilorah Chassis',
    backgroundColor: '#0b0c0e',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true
    }
  })
  if (isDev) {
    skinWindow.loadURL('http://localhost:5173/skin.html')
  } else {
    skinWindow.loadFile(path.join(__dirname, '../dist/skin.html'))
  }
  skinWindow.on('closed', () => {
    skinWindow = null
  })
}

ipcMain.on('open-output', (_event, outputId) => {
  const role = roleFor(String(outputId), getSetting('outputRoles') as Record<string, unknown>)
  createOutputWindow(outputId, ROLE_TITLES[role])
})

/* -------- screen state, output roles, message alerts (BUILD-MAP 2.10–2.11) -------- */

ipcMain.handle('screen-state-set', (_event, state: string) => {
  if (isScreenState(state)) screen.set(state)
  if (state === 'clear') mirrorToTarget?.('clear')
  return screen.get()
})
ipcMain.handle('screen-state-get', () => screen.get())
ipcMain.handle('output-role-get', (_event, outputId: string) =>
  roleFor(String(outputId), getSetting('outputRoles') as Record<string, unknown>)
)
ipcMain.handle(
  'alert-show',
  (
    _event,
    {
      text,
      target,
      durationSec,
      values
    }: { text: string; target?: AlertTarget; durationSec?: number | null; values?: Record<string, string> }
  ) => {
    const seconds = durationSec === null ? null : durationSec ?? getSetting('alertDefaultSeconds')
    // Templates are filled at trigger time, so '{clock}' and '{timer:x}' show
    // the values as they were when the operator pressed Show.
    const filled = fillTokens(String(text ?? ''), tokenContext(values))
    return alerts.show(filled, { target, durationSec: seconds })
  }
)

/** Which holes a saved message still has, so the Live panel can prompt. */
ipcMain.handle('alert-inspect', (_event, text: string) => {
  const ctx = tokenContext()
  return {
    slots: parseTokens(String(text ?? '')),
    unfilled: hasUnfilledTokens(String(text ?? ''), ctx),
    preview: fillTokens(String(text ?? ''), ctx)
  }
})

/* -------- service timers (BUILD-MAP 2.16) -------- */

ipcMain.handle('timers-list', () => timers.snapshot())
ipcMain.handle('timers-create', (_event, input) => {
  const created = timers.create(input)
  if (created) persistTimers()
  return created
})
ipcMain.handle('timers-update', (_event, { id, patch }) => {
  const updated = timers.update(String(id), patch)
  if (updated) persistTimers()
  return updated
})
ipcMain.handle('timers-remove', (_event, id: string) => {
  const removed = timers.remove(String(id))
  if (removed) persistTimers()
  return removed
})
ipcMain.handle('timers-start', (_event, id: string) => timers.start(String(id)))
ipcMain.handle('timers-pause', (_event, id: string) => timers.pause(String(id)))
ipcMain.handle('timers-reset', (_event, id: string) => timers.reset(String(id)))
ipcMain.handle('alert-dismiss', () => alerts.dismiss())
ipcMain.handle('alert-current', () => alerts.current())

/* -------- keyword search over the Bible text (BUILD-MAP 2.12) -------- */

ipcMain.handle('bible-keyword-search', (_event, { query, version, limit, includeServiceBible }: {
  query: string; version?: string; limit?: number; includeServiceBible?: boolean
}) => {
  if (!db) return []
  try {
    /* bible.db's word index: an online Bible has none (its text is only
       ever a few kept chapters). bible.db's own copy of the translation is
       searched when it has one (NKJV, NLT), else the fallback. */
    const wanted = version ? resolveVersion(version) : activeVersion()
    const searchable = !onlineBibles?.has(wanted) || bundledVersions().includes(wanted) ? wanted : bundledFallback(wanted)
    const hits = searchBible(db, String(query ?? ''), { version: searchable, limit })
    const spoken = includeServiceBible && localServiceBible(getSetting('engineLanguage'))
    if (spoken && spoken !== searchable) hits.push(...searchBible(db, String(query ?? ''), { version: spoken, limit }))
    return hits
  } catch (error) {
    console.error('Bible keyword search failed:', error)
    return []
  }
})

ipcMain.on('process-text', (_event, text) => {
  if (!text) return
  console.log('📥 Manual input:', text)
  manualReferenceInput = true
  try { sendTranscript(text, true) } finally { manualReferenceInput = false }
  emitTranscript(text)
  /*
   * Manual input is speech the operator typed instead of said, so it
   * belongs on the transcript surfaces like any other sentence. Without
   * this it drove detection perfectly and left the preacher transcript, the
   * bottom strip and the sermon notes blank — the one path where the app
   * caught a verse and could not show what had been said to catch it.
   */
  emitTranscriptLine(text, true)
  heardWindow.note(text, true)
  allusionFinder.names.note(text)
})

/*
 * Starting to listen IS starting the service, as far as the outside world is
 * concerned.
 *
 * Everything that reaches a phone — transcript chunks, detected verses,
 * segments — is keyed on `activeServiceId`, and every one of those functions
 * opens with `if (!activeServiceId) return`. So with no service row the app
 * transcribes perfectly, drives the projector perfectly, and posts NOTHING:
 * the companion page says "no live service yet today" through an entire
 * sermon. The only thing that ever created that row was a button in the
 * Cloud tab that an operator has no reason to press and no way to guess at.
 *
 * Pressing Start Listening is the operator saying the service has begun.
 * That is the signal, so it is the one used, and the cloud half stops being
 * a separate ritual nobody performs.
 *
 * Fire-and-forget on purpose: the microphone must not wait on the network.
 * If this fails the service runs exactly as it did before — locally correct,
 * publicly silent — and says so in the log rather than blocking the start.
 */
/** Why the last attempt to open the cloud service failed — shown on the companion card. */
let cloudServiceError: string | null = null

async function ensureCloudService(): Promise<void> {
  if (publicSharingPaused) return
  if (!isCloudConfigured()) return
  if (getActiveServiceId()) return
  try {
    /* No sermon title: there is no setting holding one, and the page reads
       fine without it. The operator can name the service in the Cloud tab. */
    const res = await serializeService(async () => {
      if (publicSharingPaused || getActiveServiceId()) return {success:true,serviceId:getActiveServiceId()}
      return startService({ preacherId: activePreacherId() || null, streamUrl: publicStreamUrl(getSetting('streamUrl')), audienceTrainingEnabled: Boolean(getSetting('audienceTrainingEnabled')) })
    })
    if (res.success && res.serviceId) {
      cloudServiceError = null
      console.log(`☁️  Service opened for the companion page: ${res.serviceId}`)
    } else if (!res.success) {
      cloudServiceError = res.error ?? 'could not open the service'
      console.error(`☁️  Could not open the cloud service — the phone page will stay empty: ${res.error}`)
    }
  } catch (e: any) {
    cloudServiceError = e?.message ?? 'could not open the service'
    console.error('☁️  Could not open the cloud service:', e?.message)
  }
}

ipcMain.on('start-listening', (_event, deviceLabel) => {
  if (training.active) return
  console.log('▶️ Start listening requested', deviceLabel ? `(device: ${deviceLabel})` : '')
  startASR(deviceLabel)
  if (deviceLabel !== PRACTICE_SERMON_DEVICE) void ensureCloudService()
})

/** One operator window owns reading-follow navigation; a reload releases it. */
let readAlongOwner: import('electron').WebContents | null = null
let releaseReadAlong = () => {}
function following(): boolean {
  return !!readAlongOwner && !readAlongOwner.isDestroyed() && !!verseDelivery.live && screen.get() === 'live'
}
ipcMain.on('set-read-along', (event, enabled: unknown) => {
  if (enabled !== true) {
    if (readAlongOwner === event.sender) releaseReadAlong()
    return
  }
  if (readAlongOwner === event.sender) return
  releaseReadAlong()
  readAlongOwner = event.sender
  const owner = event.sender
  const release = () => {
    if (readAlongOwner === owner) readAlongOwner = null
    owner.removeListener('destroyed', release)
    owner.removeListener('render-process-gone', release)
    owner.removeListener('did-start-loading', release)
  }
  releaseReadAlong = release
  owner.once('destroyed', release)
  owner.once('render-process-gone', release)
  owner.once('did-start-loading', release)
})

/* The operator stepped the live reading to another page: every output follows. */
ipcMain.on('set-live-slide', (_event, index: unknown) => {
  if (typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index > 999) return
  broadcastToWindows('on-live-slide', index)
})

ipcMain.on('stop-listening', () => {
  console.log('⏹️ Stop listening requested')
  stopASR()
  /* Deliberately NOT ending the cloud service. An operator stops and starts
     listening several times in one service — between songs, over a
     testimony, whenever the room gets loud — and ending the service on the
     first stop would take the page down mid-sermon and orphan every chunk
     that followed. The service ends when the operator ends it, or with the
     app. For the same reason this service's Bible is kept too: end-service
     (or a relaunch) is what puts the church's default back. */
})

ipcMain.on('push-to-live', async (_event, reference?: string, version?: string) => {
  const stillCurrent = startPress()
  // An online chapter not kept yet is fetched before staging, never drawn directly.
  if (typeof reference === 'string') version = await versionForPress(reference, version ? resolveVersion(version) : activeVersion())
  if (!stillCurrent()) return
  if (reference !== undefined && (typeof reference !== 'string' || !stageOperatorPush(() => stageVerseReference(reference, version)))) return
  pushPreviewToLive('operator')
})

/* -------- 2026-09 engine additions: IPC -------- */

// Auto mode (item 16): operator switch, gated by eligibility; clash resolution.
ipcMain.handle('auto-mode-set', (_event, { preacherId, enabled }) => {
  const pid = preacherId || activePreacherId()
  if (!pid || !ledger) return { success: false, error: 'no preacher' }
  if (enabled) return { success: false, enabled: false, error: 'Live scripture requires an operator press' }
  const ok = ledger.setAutoModeEnabled(pid, !!enabled)
  broadcastState()
  return { success: ok, enabled: ledger.isAutoModeEnabled(pid), eligible: ledger.stats(pid).autoModeEligible }
})
ipcMain.handle('auto-mode-get-candidates', () => ({
  candidates: lastCandidates,
  clash: autoMode.hasPendingClash() ? autoMode.pendingClash() : null
}))
ipcMain.handle('auto-mode-resolve-clash', (_event, index: number) => {
  const chosen = autoMode.resolveClash(index)
  if (!chosen) return { success: false }
  session.onReferenceDetected({
    book: chosen.book,
    chapter: chosen.chapter,
    verse: chosen.verse,
    rangeEnd: chosen.endVerse ?? null
  })
  pushPreviewToLive('operator picked from clash')
  return { success: true, chosen }
})
ipcMain.handle('auto-mode-dismiss-clash', () => {
  autoMode.dismissClash()
  return { success: true }
})
ipcMain.on('operator-reversal', (_event, kind) => noteOperatorReversal(kind))

// Voice command log + "How they say it" (item 17).
ipcMain.handle('command-log-recent', (_event, { preacherId, limit }) =>
  commandLog?.recent(preacherId || activePreacherId(), limit ?? 50) ?? []
)
ipcMain.handle('command-log-false-positives', (_event, preacherId?: string) =>
  commandLog?.falsePositives(preacherId || activePreacherId()) ?? []
)
ipcMain.handle('command-log-suppress', (_event, { preacherId, utterance }) => {
  commandLog?.suppress(preacherId || activePreacherId(), utterance)
  return { success: true }
})
ipcMain.handle('command-log-teach', (_event, { preacherId, utterance, kind }) => {
  const phrase = commandLog?.teach(preacherId || activePreacherId(), utterance, kind) ?? null
  if (ledger) applyLanguageAndConfig()
  return { success: phrase !== null, phrase }
})
ipcMain.handle('get-preacher-command-config', (_event, preacherId?: string) =>
  loadPreacherCommandConfig(app.getPath('userData'), preacherId || activePreacherId())
)
ipcMain.handle('save-preacher-command-config', (_event, { preacherId, config }) => {
  savePreacherCommandConfig(app.getPath('userData'), preacherId || activePreacherId(), config)
  if (ledger) applyLanguageAndConfig()
  return { success: true }
})

// Per-preacher vocabulary (item 18).
ipcMain.handle('vocabulary-get', (_event, preacherId?: string) =>
  vocabulary?.get(preacherId || activePreacherId()) ?? { terms: [] }
)
ipcMain.handle('vocabulary-set', (_event, { preacherId, terms }) => {
  const pid = preacherId || activePreacherId()
  if (pid) { teachingFor(pid); teachings().patch(pid, { vocabulary: terms }) }
  vocabulary?.set(preacherId || activePreacherId(), terms)
  if (ledger) applyLanguageAndConfig()
  return { success: true }
})

// Remote control pairing (item 22).
ipcMain.handle('remote-generate-code', () => pairing?.generateCode() ?? null)
ipcMain.handle('remote-current-code', () => pairing?.currentCode() ?? null)
ipcMain.handle('remote-list-devices', () => pairing?.listDevices() ?? [])
ipcMain.handle('remote-connected', () => connectedDevices())
ipcMain.handle('remote-revoke', (_event, deviceId: string) => {
  pairing?.revoke(deviceId)
  return { success: true }
})
ipcMain.handle('remote-revoke-all', () => {
  pairing?.revokeAll()
  return { success: true }
})

// Companion: share link, viewers, polls, inbound relay frames (items 7, 9, 10).
ipcMain.handle('companion-share-link', () => ({
  url: shareLink(getSetting('publicWebUrl'), getSetting('accountSlug')),
  mode: parseShareMode(getSetting('companionShareMode')),
  streamUrl: getSetting('streamUrl')
}))
ipcMain.handle('companion-viewer-snapshot', () => viewerStats.snapshot())
ipcMain.handle('companion-poll-current', () => polls.current())
ipcMain.handle('companion-poll-close', (_event, { pollId, index }) => polls.close(pollId, index, 'operator'))
/** Relay → laptop. The relay (or a local test client) forwards raw frames here. */
export function handleCompanionFrame(raw: string, remoteIp: string): void {
  const msg = parseCompanionMessage(raw)
  if (!msg) return
  if (msg.type === 'hello') {
    if (parseShareMode(getSetting('companionShareMode')) === 'wifi-only') {
      viewerStats.connect(msg.viewerId, remoteIp)
      if (!viewerStats.isInVenue(msg.viewerId)) {
        viewerStats.disconnect(msg.viewerId)
        return
      }
    } else {
      viewerStats.connect(msg.viewerId, remoteIp)
    }
    const snap = viewerStats.snapshot()
    emitEngineEvent('on-viewer-count', snap)
    broadcastToClients({ type: 'viewer-count', ...snap })
  } else if (msg.type === 'bye') {
    viewerStats.disconnect(msg.viewerId)
    emitEngineEvent('on-viewer-count', viewerStats.snapshot())
  } else if (msg.type === 'vote') {
    const w = viewerStats.isInVenue(msg.viewerId) ? VOTE_WEIGHT_IN_VENUE : VOTE_WEIGHT_REMOTE
    if (polls.vote(msg.pollId, msg.viewerId, msg.candidateIndex, w)) {
      emitEngineEvent('on-poll-tally', { pollId: msg.pollId, tally: polls.tally(msg.pollId) })
    }
  }
}
ipcMain.on('companion-frame', (_event, { raw, ip }) => handleCompanionFrame(raw, ip || '127.0.0.1'))

// Command palette search (item 6) — registry + local lexical index.
ipcMain.handle('search-query', async (_event, { query, limit }) => searchIndex.search(query, { limit: limit ?? 8 }))

// Library folders (item 12).
ipcMain.handle('folders-list', (_event, { libraryId, itemIds }) => {
  const idx = folderIndex(libraryId)
  if (Array.isArray(itemIds)) idx.strip(itemIds)
  return { folders: idx.listFolders(), stats: idx.stats(itemIds ?? []) }
})
ipcMain.handle('folders-create', (_event, { libraryId, name }) => folderIndex(libraryId).createFolder(name))
ipcMain.handle('folders-rename', (_event, { libraryId, id, name }) => folderIndex(libraryId).renameFolder(id, name))
ipcMain.handle('folders-color', (_event, { libraryId, id, color }) => folderIndex(libraryId).setColor(id, color))
ipcMain.handle('folders-delete', (_event, { libraryId, id }) => folderIndex(libraryId).deleteFolder(id))
ipcMain.handle('folders-move-item', (_event, { libraryId, itemId, folderId }) =>
  folderIndex(libraryId).moveItem(itemId, folderId ?? null)
)
ipcMain.handle('folders-reorder', (_event, { libraryId, ids }) => folderIndex(libraryId).reorderFolders(ids))
ipcMain.handle('folders-of-item', (_event, { libraryId, itemId }) => folderIndex(libraryId).folderOf(itemId))

// Scripture → background preset (stock backgrounds, still-to-do list).
ipcMain.handle('preset-for-reference', (_event, { book, chapter, verse }) =>
  presetForReference({ book, chapter, verse }, getSetting('seasonalEnabled') ? seasonalThemeId(new Date()) : undefined)
)

// Song import (item 23): ChordPro / plain text / OpenLyrics → sections.
//
// Import is deliberately two steps. Parsing returns songs and writes nothing,
// so the UI can show the duplicate review before anything lands in the
// library; 'songs-import-commit' is the step that writes. A church dropping
// forty files from SongSelect gets to look before it leaps.
ipcMain.handle('songs-import-text', (_event, { text, filename }) => parseSong(text, filename))
ipcMain.handle('songs-import-file', async () => {
  const result = await dialog.showOpenDialog({
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Songs', extensions: ['cho', 'chopro', 'crd', 'txt', 'xml'] }]
  })
  if (result.canceled) return { success: false, canceled: true }
  // Per file, not per batch: a folder of exports usually contains one file
  // saved wrong (binary, truncated, half a gigabyte of something else). That
  // file names itself in `errors` and the other thirty-nine still import —
  // and an unreadable file never takes the main process down with it.
  const parsed: ImportedSong[] = []
  const errors: { file: string; error: string }[] = []
  for (const fp of result.filePaths) {
    const file = path.basename(fp)
    try {
      parsed.push(parseSong(fs.readFileSync(fp, 'utf-8'), file))
    } catch (err) {
      errors.push({ file, error: err instanceof Error ? err.message : String(err) })
    }
  }
  return { success: true, songs: parsed, errors }
})
ipcMain.handle('songs-import-commit', (_event, { songs: parsed }) => songStore().importMany(parsed ?? []))

// Song library CRUD (item 1.11) — <userData>/songs.json, seeded with
// public-domain hymns on first run.
ipcMain.handle('songs-list', () => songStore().list())
// Null when the file read cleanly. Anything else is a songs.json the store
// could not parse: it has gone read-only rather than overwrite the church's
// library with an empty one, and the operator has to be told that before
// they conclude their songs are simply gone and start re-importing.
ipcMain.handle('songs-problem', () => songStore().problem)
ipcMain.handle('songs-get', (_event, { id }) => songStore().get(id))
ipcMain.handle('songs-add', (_event, { song }) => songStore().add(song))
// The store throws on a missing id or an empty title; across IPC that would
// reach the renderer as an unhandled rejection with a mangled message, so it
// becomes a null the caller can branch on instead.
ipcMain.handle('songs-update', (_event, { id, patch }) => {
  try {
    return songStore().update(id, patch)
  } catch {
    return null
  }
})
ipcMain.handle('songs-remove', (_event, { id }) => songStore().remove(id))
// Online lyric sources (LRCLIB search, YouTube captions) — electron/songs/lyricsIpc.ts
registerLyricsIpc(ipcMain)

// Evals (item 25): export ledger corrections as anonymised fixtures.
ipcMain.handle('evals-export-fixtures', async () => {
  const out = path.join(app.getPath('userData'), 'eval-fixtures.jsonl')
  const n = await exportFixturesFromLedger(path.join(app.getPath('userData'), 'preacher-ledgers'), out, { anonymise: true })
  return { success: true, file: out, count: n }
})

/* -------- agentic layer IPC (added post-recovery) -------- */

ipcMain.handle('get-preacher-stats', (_event, preacherId?: string) => {
  if (!ledger) return []
  const ids = preacherId ? [preacherId] : ledger.listPreacherIds()
  const active = activePreacherId()
  if (active && !ids.includes(active)) ids.push(active)
  return ids.map((id) => {
    const profile = loadProfile(id)
    const stats = ledger!.stats(id)
    return { ...stats, name: stats.name || profile?.name || id }
  })
})

ipcMain.handle('get-review-items', () => {
  return ledger?.getReviewItems() ?? []
})

ipcMain.handle(
  'resolve-review-item',
  (_event, { id, resolution, amendedTo }) => {
    if (!['confirmed', 'rejected', 'amended', 'skipped'].includes(resolution)) throw new Error('Choose a review answer.')
    if (resolution === 'amended' && (!amendedTo || !verseExists(amendedTo.book, amendedTo.chapter, amendedTo.verse ?? 1))) throw new Error('Choose an existing Bible reference.')
    if (!ledger?.resolveReviewItem(null, id, resolution, amendedTo)) throw new Error('This example was already reviewed or is no longer available.')
    return { success: true }
  }
)

function requirePreacher(id: string) {
  if (typeof id !== 'string' || !id || !loadProfile(id)) throw new Error('Choose a saved preacher profile.')
  if (!ledger) throw new Error('The speech engine is not available in this window.')
}
ipcMain.handle('preacher-learning-get', (_event, id: string) => {
  requirePreacher(id)
  const profile = loadProfile(id)!
  const history = profile.sermonHistory
  const books = quotedBooks(id)
  const sessions = trainingRounds().list(id)
  return {
    ...teachingFor(id), stats: ledger!.stats(id),
    training: trainingSummary(sessions), books: standingsFor(id),
    gates: { trust: getSetting('autoModeMinTrust'), samples: getSetting('autoModeMinSamples'), services: getSetting('autoModeMinServices') },
    reviews: ledger!.getReviewItems(id), history: ledger!.history(id), legacySamples: ledger!.legacySamples(id), serviceOpen: ledger!.hasOpenService(id),
    habits: { avgSermonMin: history.length ? Math.round(history.reduce((n, s) => n + s.durationMinutes, 0) / history.length) : null,
      mostQuoted: profile.favoriteVerses[0]?.ref ?? null, topBooks: [...books].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([b]) => b), lastPreached: history.at(-1)?.date ?? null },
    recent: history.slice(-5).reverse().map((s) => ({ date: s.date, verses: s.versesUsed.length, minutes: s.durationMinutes, accuracy: null })),
  }
})
ipcMain.handle('preacher-learning-save', (_event, { preacherId, patch }) => {
  requirePreacher(preacherId)
  /* Book names are saved as a whole list. While training runs it writes new
     fixes straight to the file, so a list built before them would wipe them. */
  if (patch && typeof patch === 'object' && Object.hasOwn(patch, 'soundsLike') &&
    training.active && training.snapshot()?.preacherId === preacherId) throw new Error('Finish voice training before changing book names.')
  teachingFor(preacherId)
  const result = teachings().patch(preacherId, patch)
  if (preacherId === activePreacherId()) applyLanguageAndConfig()
  return result
})
ipcMain.handle('preacher-review-missed', (_event, { preacherId, heard }) => {
  requirePreacher(preacherId)
  const text = typeof heard === 'string' ? heard.trim() : ''
  if (!text || text.length > 1200) throw new Error('Enter what was said, up to 1,200 characters.')
  return ledger!.addReviewItem({ preacherId, kind: 'miss', reason: 'missed', ts: Date.now(), heard: text, proposed: null })
})
ipcMain.handle('preacher-use-offline', () => {
  if (isListening || training.active) throw new Error('Stop listening before changing the speech engine.')
  if (getSetting('asrProvider') === 'deepgram') setSetting('asrProvider', 'offline')
  return { success: true }
})
ipcMain.handle('preacher-training-options', () => ({
  service: getSetting('asrProvider') === 'deepgram' ? 'deepgram' : 'whisper-local',
  online: !!process.env.DEEPGRAM_API_KEY || gateConfigured(),
}))
ipcMain.handle('preacher-training-start', (event, { preacherId, engine, books, deviceLabel }) => {
  requirePreacher(preacherId)
  if (isListening) throw new Error('Stop service listening before starting voice training.')
  if (speechBusy()) throw new Error('Finish the speech download or test first.')
  if (training.active) throw new Error('Voice training is already running.')
  if (engine !== 'deepgram' && engine !== 'whisper-local') throw new Error('Choose how training should listen.')
  if (engine === 'deepgram' && !process.env.DEEPGRAM_API_KEY && !gateConfigured()) throw new Error('Online speech is not set up on this computer. Use offline speech.')
  const chosen = Array.isArray(books) ? books.filter((b): b is string => typeof b === 'string' && !!shelfBook(b)).slice(0, 66) : []
  const owner = event.sender.id
  trainingOwner = owner
  event.sender.once('destroyed', () => { if (trainingOwner === owner) { training.stop(); trainingOwner = null } })
  return training.start(preacherId, engine, chosen.length ? chosen : nextTrainingBooks(standingsFor(preacherId)), typeof deviceLabel === 'string' ? deviceLabel : undefined)
})
ipcMain.handle('preacher-training-state', (event) => event.sender.id === trainingOwner ? training.snapshot() : null)
ipcMain.handle('preacher-training-action', (event, { sessionId, action, index }) => {
  const current = training.snapshot()
  if (event.sender.id !== trainingOwner || !current || current.sessionId !== sessionId) return null
  /* "Next" and "undo" act on the reference the operator saw. If the round
     has already moved on by itself, they would hit the following one. */
  if ((action === 'skip' || action === 'undo') && typeof index === 'number' && index !== current.index) return current
  if (action === 'skip') return training.skip()
  if (action === 'again') return training.again()
  if (action === 'undo') return training.undo()
  if (action === 'stop') return training.stop()
  throw new Error('Unknown training action.')
})
ipcMain.on('mic-capture-error', (_event, message) => {
  if (training.active) training.fail(typeof message === 'string' ? message : 'Microphone capture failed.')
  else { stopASR(); emitASRStatus(`Error: ${message}`) }
})

ipcMain.handle('get-verse-queue', () => verseQueue)

ipcMain.handle('show-queued-verse', async (_event, ref: string) => {
  if (typeof ref !== 'string' || !stageVerseReference(ref, await versionForPress(ref, activeVersion()))) return { success: false }
  const idx = verseQueue.findIndex((q) => q.ref === ref)
  if (idx >= 0) verseQueue.splice(idx, 1)
  emitQueueUpdated(verseQueue)
  return { success: true }
})

/**
 * The operator asks "what was that?". Unlike the auto path this never
 * uses the automatic confidence threshold: up to four supported matches
 * come back for a person to choose from. Nothing is staged here.
 */
ipcMain.handle('find-heard-scripture', async (_event, payload: { text?: string; correctTypos?: boolean; spoken?: boolean }) => {
  // No text given means "what was just said": words older than the window
  // have expired, so a press long after the sentence finds nothing.
  const typed = typeof payload?.text === 'string'
  const spoken = !typed || payload.spoken === true
  const original = (typed ? payload.text!.slice(0, 2000) : heardWindow.forSearch()).split(/\s+/).filter(Boolean).slice(-60).join(' ')
  const query = typed && payload.correctTypos !== false ? correctSearchSpelling(original) : { text: original, corrections: [] }
  const searchEpoch = spokenSearchEpoch
  const words = query.text.split(/\s+/).filter(Boolean)
  const version = activeVersion()
  const matches: { reference: string; title: string; text: string; version: string; evidence: string[]; kind: string }[] = []
  const { passages, scope } = await findDescription(manualSearch, allusionFinder, words, spoken)
  for (const hit of passages) {
    const reference = `${hit.book} ${hit.chapter}:${hit.verse}${hit.endVerse > hit.verse ? `-${hit.endVerse}` : ''}`
    // Only what the selected translation can actually show (an online one is fetched first).
    const readable = db ? await versionForPress(reference, version) : version
    const preview = db ? readVersePreview(bibleFor(readable, reference)!, reference, readable) : null
    if (preview) matches.push({ reference, title: hit.title, text: preview.text, version: readable, evidence: hit.evidence, kind: hit.kind })
  }
  if (spoken && searchEpoch !== spokenSearchEpoch) return { heard: '', corrections: [], meaning: allusionFinder.meaning, matches: [] }
  return { heard: words.join(' '), corrections: query.corrections, meaning: allusionFinder.meaning, matches, scope }
})

ipcMain.handle('set-display-version', (_event, version: string) => {
  setSetting('displayVersion', version)
  console.log(`📖 Display translation → ${version}`)
  reEmitCurrentVerseInVersion(version)
  return { success: true }
})

/* This service's Bible: LIVE's dropdown. Re-reads the pending catch, never saved. */
ipcMain.handle('set-session-version', (_event, version: unknown) =>
  setSessionVersion(typeof version === 'string' && version ? version : null))
ipcMain.handle('get-session-version', () => activeVersion(false))
ipcMain.handle('get-seasonal-theme', () => seasonalThemeId(new Date()))

ipcMain.handle('get-available-languages', () => availableLanguages())

ipcMain.handle('get-voice-command-config', () => ({
  merged: activeCommandConfig,
  user: loadUserCommandConfig(app.getPath('userData')),
  filePath: userCommandFilePath(app.getPath('userData'))
}))

ipcMain.handle('save-voice-command-config', (_event, userConfig) => {
  saveUserCommandConfig(app.getPath('userData'), userConfig ?? {})
  if (ledger) applyLanguageAndConfig()
  return { success: true }
})

/* -------- window-mic capture (no SoX dependency) -------- */

ipcMain.on('audio-chunk', (_event, chunk: ArrayBuffer) => {
  feedAudioChunk(Buffer.from(chunk))
})

ipcMain.on('audio-level', (_event, level: number) => {
  emitAudioLevel(level)
})

ipcMain.handle('get-audio-capture-capabilities', () => ({ deviceAudio: process.platform === 'win32' }))

/* -------- network sound (sender mode ⇄ the listening Trilorah) -------- */

ipcMain.handle('list-network-sounds', async () => {
  try {
    return await listNetworkSounds()
  } catch (e: any) {
    console.error('🔊 Could not look for network sound:', e?.message ?? e)
    return []
  }
})

ipcMain.handle('enter-sender-mode', () => {
  setSetting('senderMode', true)
  createSenderWindow()
  closeOperatorWindows()
  return true
})

ipcMain.handle('exit-sender-mode', (event) => {
  // Only the live sender window can leave sender mode, and only once.
  if (!senderWindow || senderWindow.isDestroyed() || event.sender !== senderWindow.webContents) return false
  setSetting('senderMode', false)
  stopSenderStatus()
  stopSending()
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.focus()
  else createWindow()
  senderWindow.close()
  return true
})

ipcMain.handle('network-sound-start', async () => {
  try {
    const status = await announceSender()
    stopSenderStatus()
    // The window may have closed while NDI was starting.
    if (isSending() && senderWindow && !senderWindow.isDestroyed()) senderStatusTimer = setInterval(() => sendSenderStatus(), 1000)
    return status
  } catch (e: any) {
    return { name: '', connections: 0, error: e?.message ?? String(e) }
  }
})

ipcMain.handle('network-sound-stop', () => {
  stopSenderStatus()
  stopSending()
  return senderStatus()
})

ipcMain.on('network-sound-frame', (event, frame: SoundFrame) => {
  if (event.sender !== senderWindow?.webContents) return
  if (!frame || !(frame.data instanceof ArrayBuffer) || frame.channels < 1 || frame.samples < 1) return
  sendSound(frame, (message) => sendSenderStatus(message))
})

ipcMain.handle('open-mic-permissions', async () => {
  const url = process.platform === 'darwin' ? 'x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone' : process.platform === 'win32' ? 'ms-settings:privacy-microphone' : null
  if (!url) return { supported: false }
  await shell.openExternal(url)
  return { supported: true }
})

ipcMain.handle('request-mic-permission', async () => {
  if (process.platform !== 'darwin') return { granted: true }
  try {
    const status = systemPreferences.getMediaAccessStatus('microphone')
    if (status === 'granted') return { granted: true }
    const granted = await systemPreferences.askForMediaAccess('microphone')
    return { granted }
  } catch (e: any) {
    return { granted: false, error: e?.message }
  }
})

/* -------- media display on the output windows -------- */

/*
 * Non-verse content on the projector — songs, today. Remembered here so an
 * output window opened mid-service can ask what is up, and cleared whenever a
 * verse or a picture takes the wall so nothing lingers behind them. One
 * thing is live at a time; the output windows draw whichever arrived last.
 */
let currentLiveContent: LiveContent | null = null

/** A song or slide onto the wall: the Songs tab's push, and Put back after a verse replaced it. */
function putLiveContent(content: LiveContent): void {
  content = formatLiveContent(content)
  currentLiveContent = content
  clearLiveReading()
  console.log(`🎵 Live: ${content.kind === 'song' ? `${content.title} — ${content.label}` : content.title}`)
  screen.onContentPushed()
  broadcastToWindows('on-live-content', content)
}

ipcMain.handle('push-live-content', (_event, content: LiveContent) => {
  if (!content || typeof content !== 'object' || (content.kind !== 'song' && content.kind !== 'slide')) return { success: false }
  putLiveContent(content)
  return { success: true }
})

ipcMain.handle('get-live-content', () => currentLiveContent)
// One read prevents a new output mixing a previous verse with a newer song.
ipcMain.handle('get-output-content', () => ({ verse: verseDelivery.live, content: currentLiveContent }))

ipcMain.handle('show-media', (_event, imagePath: string, kind?: 'photo' | 'video') => {
  currentLiveContent = null
  clearLiveReading()
  // Trust the extension over the caller: a row dragged in before `kind`
  // existed carries none, and a video sent down the image path shows nothing.
  const isVideo = kind === 'video' || /\.(mp4|m4v|mov|webm)$/i.test(imagePath)
  console.log(`${isVideo ? '🎬' : '🖼️'} Showing media on output: ${path.basename(imagePath)}`)
  screen.onContentPushed()
  BrowserWindow.getAllWindows().forEach((win) => {
    if (!win.isDestroyed()) win.webContents.send('on-show-media', imagePath, isVideo ? 'video' : 'photo')
  })
  return { success: true }
})

// Play / pause / restart / volume for a video on the wall. Broadcast like the
// media itself; the output windows decide what it means for them.
ipcMain.handle('media-control', (_event, action: { type: 'play' | 'pause' | 'toggle' | 'restart' | 'volume' | 'loop'; value?: number | boolean }) => {
  if (!action || typeof action.type !== 'string') return { success: false }
  broadcastToWindows('on-media-control', action)
  return { success: true }
})

ipcMain.handle('clear-media', () => {
  currentLiveContent = null
  clearLiveReading()
  BrowserWindow.getAllWindows().forEach((win) => {
    if (!win.isDestroyed()) win.webContents.send('on-show-clean-background')
  })
  return { success: true }
})

// Companion QR — rendered as media on every open output so congregants can
// scan straight from the projector. URL comes from Settings (web url + slug).
/*
 * The companion code as SVG, for drawing inside the app.
 *
 * Vector rather than the PNG the projector path writes: the tile renders it
 * at whatever size the layout gives it and at whatever the display's pixel
 * ratio is, with no temp file to write, find stale, or clean up. About 1.5KB
 * of markup, so it crosses IPC as a string.
 *
 * Returns null rather than an error when there is no link yet — a tile with
 * nothing to encode is a normal state before a church has signed in, not a
 * failure worth a red note.
 */
ipcMain.handle('get-qr-svg', async (_event, size?: number) => {
  const url = shareLink(String(getSetting('publicWebUrl') ?? ''), String(getSetting('accountSlug') ?? ''))
  if (!url) return { success: true, url: null, svg: null }
  try {
    const { toString: qrToString } = await import('qrcode')
    const svg = await qrToString(url, {
      type: 'svg',
      margin: 1,
      width: typeof size === 'number' && size > 0 ? size : 256,
      color: { dark: '#e5f3f2', light: '#0e1413' }
    })
    return { success: true, url, svg }
  } catch (e: any) {
    return { success: false, error: e?.message }
  }
})

ipcMain.handle('qr-background', async (_event, action: string) => {
  if (action === 'clear') { setSetting('qrBackgroundPath',''); return {success:true,name:null} }
  if (action === 'choose') {
    const result=await dialog.showOpenDialog({title:'Choose congregation QR background',properties:['openFile'],filters:[{name:'Images',extensions:['png','jpg','jpeg','webp']}]})
    if (result.canceled || !result.filePaths[0]) return {success:false,canceled:true}
    const source=result.filePaths[0]
    if (fs.statSync(source).size>12*1024*1024) return {success:false,error:'Choose an image smaller than 12 MB.'}
    const target=path.join(app.getPath('userData'),'congregation-qr-background'+path.extname(source).toLowerCase())
    if(path.resolve(source)!==path.resolve(target)) fs.copyFileSync(source,target)
    setSetting('qrBackgroundPath',target)
  }
  const file=String(getSetting('qrBackgroundPath') || '')
  return {success:true,name:file ? path.basename(file) : null}
})

ipcMain.handle('show-qr', async () => {
  try {
    const base = String(getSetting('publicWebUrl') ?? '').replace(/\/+$/, '')
    const slug = String(getSetting('accountSlug') ?? '')
    if (!base || !slug) {
      return { success: false, error: 'set public web url and account slug in Settings first' }
    }
    const url = `${base}/live/${slug}`
    const { toString: qrToString } = await import('qrcode')
    // margin 0: the card draws its own quiet zone, and the library's would
    // sit inside that as a second, visible border.
    const qrSvg = await qrToString(url, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' })
    const file = path.join(app.getPath('temp'), 'trilorah-companion-qr.svg')
    const backgroundPath=String(getSetting('qrBackgroundPath') || '')
    let backgroundDataUrl: string | undefined
    if (backgroundPath && fs.existsSync(backgroundPath) && fs.statSync(backgroundPath).size<=12*1024*1024) {
      backgroundDataUrl=`data:${getMimeType(backgroundPath)};base64,${fs.readFileSync(backgroundPath).toString('base64')}`
    }
    fs.writeFileSync(
      file,
      buildQrCard({
        qrSvg,
        backgroundDataUrl,
        caption: String(getSetting('qrCompanionCaption') ?? '').trim() || 'Follow along on your phone',
        url,
        churchName: String(getSetting('churchName') ?? '')
      })
    )
    console.log(`📱 Companion QR on outputs → ${url}`)
    currentLiveContent = null
    clearLiveReading()
    // Someone pressed "show the code": it goes up even over black or logo.
    // (An automatic push lifts only clear — see onContentPushed.)
    screen.set('live')
    BrowserWindow.getAllWindows().forEach((win) => {
      if (!win.isDestroyed()) win.webContents.send('on-show-media', file, 'photo')
    })
    return { success: true, url }
  } catch (e: any) {
    return { success: false, error: e?.message }
  }
})

ipcMain.handle('get-notes-provider-status', async () => {
  const provider = resolveNotesProvider(getSetting('notesProvider'))
  return { id: provider.id, status: await provider.status() }
})

// Bible database health — surfaced in the UI so a missing/broken DB is a
// visible red banner instead of silent reference-only displays.
ipcMain.handle('get-db-status', () => {
  if (!db) return { connected: false }
  try {
    const count = (db.prepare('SELECT COUNT(*) as count FROM bible').get() as { count: number }).count
    // bible.db's own Bibles: the online ones are counted on Settings' "Online Bibles" row.
    return { connected: true, verses: count, versions: bundledVersions() }
  } catch (e: any) {
    return { connected: false, error: e?.message }
  }
})

ipcMain.handle('get-chapter', async (_event, { bookId, chapter, version }) => {
  if (!db) return { success: false, error: 'Database not connected' }
  const ver = version || activeVersion(false)
  // An online Bible: the kept chapter, or fetched now — the library says why when it cannot be.
  const ready = await ensureReadable(ver, Number(bookId), Number(chapter))
  if (!ready.ok) return { success: false, error: ready.error }
  try {
    const verses = bibleFor(ver, { bookId: Number(bookId), chapter: Number(chapter) })!
      .prepare(
        `
      SELECT Versecount as verse, verse as text
      FROM bible
      WHERE Book = ? AND Chapter = ? AND Version = ?
      ORDER BY Versecount
    `
      )
      .all(bookId, chapter, ver) as { verse: number; text: string }[]
    const bookName = bookNames[bookId] || `Book ${bookId}`
    return {
      success: true,
      data: verses.map((row) => ({
        id: row.verse,
        ref: `${bookName} ${chapter}:${row.verse}`,
        text: capitalizeScriptureNames(row.text),
        version: ver
      }))
    }
  } catch (error) {
    console.error('SQL Error:', error)
    return { success: false, error: 'Database error' }
  }
})

ipcMain.handle('search-verse', async (_event, { book, chapter, verse, version }) => {
  if (!db) return { success: false, error: 'Database not connected' }
  const bookId = resolveBookId(book)
  if (bookId === undefined) {
    return { success: false, error: 'Book not found' }
  }
  const ver = version || activeVersion(false)
  if (!(await ensureReadable(ver, bookId, Number(chapter))).ok) return { success: false, data: null }
  try {
    const row = bibleFor(ver, { bookId, chapter: Number(chapter) })!
      .prepare(
        `
      SELECT verse as text FROM bible
      WHERE Book = ? AND Chapter = ? AND Versecount = ? AND Version = ?
    `
      )
      .get(bookId, chapter, verse, ver) as { text: string } | undefined
    return {
      success: !!row,
      data: row ? { text: capitalizeScriptureNames(row.text), version: ver } : null
    }
  } catch (error) {
    console.error('SQL Error:', error)
    return { success: false, error: 'Database error' }
  }
})

/*
 * A passage's verses in one read, for the projector and its second line.
 * The wall used to ask verse by verse and stop at the first number the
 * version lacks, so WEB Acts 8:36-38 put up 8:36 alone. Same rows, same
 * gaps, as the preview's readVersePreview (verseDelivery.readVerseRange).
 */
ipcMain.handle('get-verse-range', async (_event, { book, chapter, start, end, version }) => {
  if (!db) return { success: false, verses: [], error: 'Database not connected' }
  const bookId = typeof book === 'number' ? book : resolveBookId(String(book ?? ''))
  if (bookId === undefined || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || end - start > 200) {
    return { success: false, verses: [] }
  }
  /* Exactly the version asked for, no fallback: a second translation that
     is not installed has no line, rather than repeating the first. */
  const ver = version ? String(version) : activeVersion(false)
  if (!(await ensureReadable(ver, bookId, Number(chapter))).ok) return { success: false, verses: [] }
  try {
    const verses = readVerseRange(bibleFor(ver, { bookId, chapter: Number(chapter) })!, bookId, Number(chapter), start, end, ver).filter((row) => row.text.trim())
    return { success: verses.length > 0, verses, version: ver }
  } catch (error) {
    console.error('SQL Error:', error)
    return { success: false, verses: [], error: 'Database error' }
  }
})

async function confirmMediaSize(owner: BrowserWindow, paths: unknown, background = false) {
  const sizes = await mediaSizeWarning(paths, fileWarnings(getSetting('fileWarnings')))
  if (!sizes) return true
  const explanation = background
    ? 'Trilorah saves a copy on this computer and updates the projector background.'
    : 'Trilorah keeps a local copy and reuses files you’ve already added.'
  const choice = await dialog.showMessageBox(owner, {
    type: 'warning', message: background ? 'Use this large background?' : 'Add this media to your library?',
    detail: sizes + '\n\n' + explanation + ' You can change size warnings in Settings → Storage.',
    buttons: [background ? 'Use background' : 'Add media', 'Cancel'], defaultId: 0, cancelId: 1,
  })
  return choice.response === 0
}

// Themes: native file picker for the output background. The image is copied
// into userData so the theme survives the original file moving or a USB
// stick being unplugged.
ipcMain.handle('pick-background-image', async () => {
  if (!mainWindow) return { success: false, error: 'No window' }
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Choose Background Image',
    filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }],
    properties: ['openFile']
  })
  if (result.canceled || result.filePaths.length === 0) {
    return { success: false, canceled: true }
  }
  try {
    const src = result.filePaths[0]
    if (!await confirmMediaSize(mainWindow, [src], true)) return { success: false, canceled: true }
    const dir = path.join(app.getPath('userData'), 'backgrounds')
    await fs.promises.mkdir(dir, { recursive: true })
    const dest = path.join(dir, `bg-${Date.now()}${path.extname(src).toLowerCase()}`)
    await fs.promises.copyFile(src, dest)
    const posix = dest.split(path.sep).join('/')
    const url = `file://${posix}`
    // The setting keeps file:// (every existing install holds that); `src` is
    // what a window can actually draw. See shared/mediaUrl.ts.
    const displaySrc = `local-media://file${posix.startsWith('/') ? '' : '/'}${posix}`
    setSetting('defaultBackgroundUrl', url)
    BrowserWindow.getAllWindows().forEach((win) => {
      if (!win.isDestroyed()) win.webContents.send('on-theme-changed')
    })
    return { success: true, url, src: displaySrc }
  } catch (e: any) {
    return { success: false, error: e?.message ?? 'could not copy image' }
  }
})

/*
 * Pictures and clips from this laptop — electron/media/mediaImport.ts.
 *
 * Split in two so the renderer can say "adding 2 of 5…": the dialog only
 * names the files, and the renderer imports them one call at a time. The
 * dialog hangs off whichever window asked (the sandbox has no mainWindow),
 * and takes many files at once.
 */
async function pickMediaPaths(event: Electron.IpcMainInvokeEvent): Promise<{ canceled: boolean; paths: string[] }> {
  const owner = BrowserWindow.fromWebContents(event.sender) ?? mainWindow ?? undefined
  const options: Electron.OpenDialogOptions = {
    title: 'Add pictures and clips',
    filters: [{ name: 'Pictures and clips', extensions: pickerExtensions() }],
    properties: ['openFile', 'multiSelections'],
  }
  const result = owner ? await dialog.showOpenDialog(owner, options) : await dialog.showOpenDialog(options)
  return { canceled: result.canceled || result.filePaths.length === 0, paths: result.filePaths }
}
const mediaDir = () => path.join(app.getPath('userData'), 'media')
ipcMain.handle('pick-media-paths', (event) => pickMediaPaths(event))
ipcMain.handle('review-media-size', async (event, paths: unknown) => {
  const owner = BrowserWindow.fromWebContents(event.sender)
  return owner ? confirmMediaSize(owner, paths) : false
})
ipcMain.handle('import-media-files', (_event, paths: unknown) => importMediaPaths(paths, mediaDir()))
// A clip's card picture as a file, not a data: URL in localStorage (mediaImport.ts).
ipcMain.handle('save-clip-poster', (_event, id: unknown, dataUrl: unknown) => saveClipPoster(id, dataUrl, mediaDir()))

// The single-file picker older renderer code still calls: the first file of
// a pick, in the old shape. No longer a blocking copy (see mediaImport.ts).
ipcMain.handle('pick-media-file', async (event) => {
  const picked = await pickMediaPaths(event)
  if (picked.canceled) return { success: false, canceled: true }
  const owner = BrowserWindow.fromWebContents(event.sender)
  if (!owner || !await confirmMediaSize(owner, picked.paths.slice(0, 1))) return { success: false, canceled: true }
  const { items, skipped } = await importMediaPaths(picked.paths.slice(0, 1), mediaDir())
  const item = items[0]
  if (!item) return { success: false, error: skipped[0]?.reason ?? 'could not copy media file' }
  return { success: true, url: item.url, src: item.src, kind: item.kind, name: item.name }
})

// Real display status for connections tile
ipcMain.handle('get-displays-status', () => {
  const all = electronScreen.getAllDisplays()
  const primary = electronScreen.getPrimaryDisplay()
  const externals = all.filter((d) => d.id !== primary.id)
  return {
    totalDisplays: all.length,
    hasExternal: externals.length > 0,
    primary: { id: primary.id, bounds: primary.bounds },
    externals: externals.map((e) => ({ id: e.id, bounds: e.bounds }))
  }
})

// What the outputs card and the Settings display map draw: the displays that
// are really connected, where each output is or will open, and which are open.
ipcMain.handle('get-outputs-status', () =>
  describeOutputs({
    displays: electronScreen.getAllDisplays(),
    primaryId: electronScreen.getPrimaryDisplay().id,
    roleOverrides: getSetting('outputRoles') as Record<string, unknown>,
    displayOverrides: getSetting('outputDisplays') as Partial<Record<string, number | 'none'>>,
    openIds: openOutputIds(),
    screenState: screen.get(),
    platform: process.platform
  })
)

// Stock backgrounds: search a free library (Pixabay now, Pexels when keyed)
// and keep a copy of whatever is picked next to the native picker's copies.
ipcMain.handle('get-stock-providers', () => stockProviders())

ipcMain.handle('search-stock', async (_event, params) => {
  try {
    return { success: true, ...(await searchStock(params)) }
  } catch (e: any) {
    return { success: false, error: e?.message ?? 'search failed' }
  }
})

ipcMain.handle('download-stock', async (_event, { item, apply }) => {
  try {
    const { url, src } = await downloadStock(item)
    if (apply) {
      setSetting('defaultBackgroundUrl', url)
      BrowserWindow.getAllWindows().forEach((win) => {
        if (!win.isDestroyed()) win.webContents.send('on-theme-changed')
      })
    }
    return { success: true, url, src }
  } catch (e: any) {
    return { success: false, error: e?.message ?? 'could not download' }
  }
})

// A replacement is a preview until its library entry is saved. Keep suggestions
// tied to the persisted deck ID even when the underlying images change.
const slideIndex = new Map<string, { first: string, title: string, keywords: string[] }>()
function indexPresentations(decks: { id: string, title: string, slides: string[], slideTexts?: string[] }[], scan: boolean) {
  if (!Array.isArray(decks)) return
  const saved = new Set(decks.map(d => d?.id))
  for (const id of slideIndex.keys()) {
    if (saved.has(id)) continue
    mediaMatcher.removeMedia(id)
    slideIndex.delete(id)
  }
  for (const deck of decks) {
    if (!deck?.id || !Array.isArray(deck.slideTexts) || !deck.slides?.[0]) continue
    const { id, title, slides, slideTexts } = deck
    const first = slides[0]
    const existing = slideIndex.get(id)
    if (existing?.first === first && existing.title === title) continue
    const keywords = existing?.first === first ? existing.keywords : extractKeywords(slideTexts.join(' '))
    mediaMatcher.removeMedia(id)
    mediaMatcher.addMedia({ id, title, keywords })
    slideIndex.set(id, { first, title, keywords })
    if (!scan || existing?.first === first) continue
    // Only image-only pages need OCR. Never wait on a language download.
    const unread = slides.filter((_, i) => !slideTexts[i])
    if (unread.length && [process.resourcesPath, process.cwd()].some(dir => fs.existsSync(path.join(dir, 'eng.traineddata')))) {
      void processSlides(unread).then(results => {
        const extra = new Set(results.flatMap(page => page.keywords))
        for (const word of extra) if (!keywords.includes(word)) keywords.push(word)
      }).catch(error => console.warn('Slide text scan failed', error))
    }
  }
}

async function importDeck(file: string, title: string, sender: Electron.WebContents) {
  const root = app.isPackaged ? path.join(process.resourcesPath, 'app.asar.unpacked') : app.getAppPath()
  const deck = await convertPresentationToImages(file, path.join(app.getPath('userData'), 'presentations'), {
    worker: path.join(root, 'electron/media/slideWorker.mjs'),
    uhd: needsUhd(electronScreen.getAllDisplays()),
    onProgress(page, total) {
      if (!sender.isDestroyed()) sender.send('presentation-progress', { page, total })
    },
  })
  const id = 'pres-' + randomUUID()
  return { success: true, data: { id, title, ...deck } }
}

ipcMain.handle('import-presentation', async event => {
  if (!mainWindow) return { success: false, error: 'No window' }
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Import slides',
    filters: [{ name: 'PowerPoint, OpenDocument and PDF', extensions: presentationExtensions }],
    properties: ['openFile'],
  })
  const file = result.filePaths[0]
  if (result.canceled || !file) return { success: false, error: 'Cancelled' }
  try {
    // Keep the library and .tri exports independent of the original USB drive.
    return await importDeck(file, path.basename(file, path.extname(file)), event.sender)
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'Could not import this presentation.' }
  }
})

ipcMain.handle('import-generated-presentation', async (event, { title, pptxBase64 }) => {
  if (!pptxBase64 || typeof pptxBase64 !== 'string') return { success: false, error: 'Missing presentation data' }
  const label = typeof title === 'string' && title.trim() ? title.trim() : 'Quick Slides'
  const file = path.join(app.getPath('temp'), 'trilorah-' + randomUUID() + '.pptx')
  try {
    await fs.promises.writeFile(file, Buffer.from(pptxBase64, 'base64'), { flag: 'wx' })
    return await importDeck(file, label, event.sender)
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'Could not import these generated slides.' }
  } finally {
    await fs.promises.unlink(file).catch(() => {})
  }
})

ipcMain.handle('delete-presentation', async (_event, { id, slides, sourcePptx }) => {
  try {
    const root = path.join(app.getPath('userData'), 'presentations')
    // Imported .tri assets can be shared. Only remove a deck in our own library.
    if (Array.isArray(slides) && slides.length) {
      const dir = path.dirname(slides[0])
      if (path.dirname(dir) === root && slides.every(file =>
        path.dirname(file) === dir && /^slide-\d+\.png$/i.test(path.basename(file)))) {
        await fs.promises.rm(dir, { recursive: true, force: true })
      }
    }
    if (sourcePptx && path.dirname(sourcePptx) === root && /\.pptx$/i.test(sourcePptx)) {
      await fs.promises.rm(sourcePptx, { force: true })
    }
    if (!slideIndex.has(id)) mediaMatcher.removeMedia(id)
    return { success: true }
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'Could not remove this presentation.' }
  }
})

ipcMain.handle('save-presentations', async (_event, presentations) => {
  try {
    const filePath = path.join(app.getPath('userData'), 'presentations.json')
    const temp = filePath + '.tmp'
    fs.writeFileSync(temp, JSON.stringify(presentations, null, 2), 'utf-8')
    fs.renameSync(temp, filePath)
    try { indexPresentations(presentations, true) } catch (error) { console.warn('Slide indexing failed', error) }
    return { success: true }
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unknown error'
    console.error('❌ save-presentations error:', error)
    return { success: false, error: msg }
  }
})

ipcMain.handle('load-presentations', async () => {
  try {
    const filePath = path.join(app.getPath('userData'), 'presentations.json')
    if (!fs.existsSync(filePath)) return []
    const data = fs.readFileSync(filePath, 'utf-8')
    const decks = JSON.parse(data)
    if (!Array.isArray(decks)) throw new Error('Invalid slide library')
    try { indexPresentations(decks, false) } catch (error) { console.warn('Slide indexing failed', error) }
    return decks
  } catch (error) {
    console.error('❌ load-presentations error:', error)
    throw new Error('The slide library could not be read. Your saved slides have been left in place.')
  }
})

// The sandbox's FULLSCREEN button. The HTML fullscreen API is not reliable
// inside an Electron window (the request can be refused with no gesture the
// page can see), so the window itself is asked instead. Returns the new state.
ipcMain.handle('window-toggle-fullscreen', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender)
  if (!win || win.isDestroyed()) return false
  const next = !win.isFullScreen()
  win.setFullScreen(next)
  return next
})

ipcMain.handle('get-available-versions', () => installedVersions())
/* Picker names, sources and availability from the installed database and online providers. */
ipcMain.handle('get-bible-versions', () => bibleVersionRows())

let worshipTimeoutHandle: NodeJS.Timeout | null = null

ipcMain.on('set-current-song-lyrics', (_event, lyrics) => {
  if (typeof lyrics === 'string') transitionDetector?.sermonStart.setLyrics(lyrics)
  if (worshipTimeoutHandle) clearTimeout(worshipTimeoutHandle)
  worshipTimeoutHandle = setTimeout(() => {
    // Blanking every output thirty seconds into worship, unannounced, is
    // exactly the kind of surprise a pilot church reports as "the screen
    // went off by itself". Opt-in.
    if (!getSetting('autoScreenActions')) return
    if (transitionDetector?.getCurrentSegment().type === 'worship') {
      BrowserWindow.getAllWindows().forEach((win) => {
        if (!win.isDestroyed())
          win.webContents.send('on-show-clean-background')
      })
    }
  }, 30000)
})

ipcMain.on('set-service-schedule', (_event, schedule, persist = true) => {
  if (!Array.isArray(schedule)) return
  const previous = transitionDetector?.schedule ?? []
  const counts = new Map<string, number>()
  const entries: ScheduleEntry[] = schedule.map(
    (s: string | ScheduleEntry) => {
      const item = typeof s === 'string' ? { type: s } : s
      const occurrence = counts.get(item.type) ?? 0
      counts.set(item.type, occurrence + 1)
      return { ...previous.filter(p => p.type === item.type)[occurrence], ...item }
    }
  )
  if (transitionDetector) {
    transitionDetector.setSchedule(entries)
  }
  if (persist) setSetting('serviceSchedule', entries)
  console.log(`📋 Service schedule updated: ${entries.length} entries`)
})

ipcMain.handle('get-sermon-transcript', () => {
  return capitalizeScriptureNames(serviceAgent ? serviceAgent.getSermonText() : '')
})

ipcMain.handle('get-sermon-start', () => transitionDetector?.sermonStart.getState() ?? null)
ipcMain.handle('respond-sermon-start', (event, action, requestId) => {
  if (event.sender !== mainWindow?.webContents) throw new Error('Use the desktop control surface or paired remote.')
  if (!transitionDetector) throw new Error('The sermon detector is not ready yet.')
  if (!['start', 'confirm', 'not-yet', 'end'].includes(action)) throw new Error('Invalid sermon action')
  return transitionDetector.respondToSermonStart(action, requestId)
})

ipcMain.handle('get-service-log', () => {
  return serviceAgent ? serviceAgent.getServiceLog() : []
})

ipcMain.handle('save-service-summary', async () => {
  if (serviceAgent) {
    postServiceSummary.importEvents(serviceAgent.getServiceLog())
  }
  const filePath = await postServiceSummary.save()
  return { success: true, path: filePath }
})

ipcMain.handle('generate-sermon-notes', async () => {
  const transcript = serviceAgent ? serviceAgent.getSermonText() : ''
  // Honors the notesProvider setting (cloud | local); local falls back to
  // cloud until the on-device model integration graduates.
  const provider = resolveNotesProvider(getSetting('notesProvider'))
  const notes = formatNoteText(await provider.generate(transcript))
  triCurrentNotes = notes
  return notes
})

ipcMain.handle('export-sermon-notes-pdf', async (_event, notes) => {
  if (!mainWindow) return { success: false, error: 'No window' }
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Export Sermon Notes as PDF',
    defaultPath: `${notes.title || 'sermon-notes'}.pdf`,
    filters: [{ name: 'PDF', extensions: ['pdf'] }]
  })
  if (result.canceled || !result.filePath) return { success: false }
  await exportSermonNotesPdf(notes, result.filePath)
  return { success: true, path: result.filePath }
})

ipcMain.handle('export-sermon-notes-md', async (_event, notes) => {
  if (!mainWindow) return { success: false, error: 'No window' }
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Export Sermon Notes as Markdown',
    defaultPath: `${notes.title || 'sermon-notes'}.md`,
    filters: [{ name: 'Markdown', extensions: ['md'] }]
  })
  if (result.canceled || !result.filePath) return { success: false }
  exportSermonNotesMarkdown(notes, result.filePath)
  return { success: true, path: result.filePath }
})

ipcMain.handle('speech-library', () => libraryState(isListening || training.active))
ipcMain.handle('set-service-language', (_event, code) => {
  if (!availableLanguages().some(language => language.code === code)) throw Error('Choose an available service language.')
  changeServiceLanguage(code, installedVersions(), isListening || training.active)
  if (ledger) applyLanguageAndConfig()
  announceVersion()
  emitEngineEvent('on-service-language-changed', getSetting('engineLanguage'))
  return libraryState(false)
})
ipcMain.handle('speech-model-action', async (_event, action, id) => {
  const result = await speechAction(action, id, isListening || training.active)
  // The model may have changed, or just arrived: load it ahead of play.
  warmSpeech()
  return result
})
ipcMain.handle('get-settings', () => {
  const { deepgramApiKey: _secret, ...preferences } = getAllSettings()
  return preferences
})
ipcMain.handle('get-setting', (_event, key) => key === 'deepgramApiKey' ? undefined : getSetting(key))
const THEME_KEYS = new Set([
  'scriptureFontPreset',
  'defaultFontSize',
  'defaultFontFamily',
  'defaultFontWeight',
  'textShadow',
  'defaultTextColor',
  'overlayOpacity',
  'defaultBackgroundUrl',
  'backgroundBlur',
  'backgroundVideoSpeed',
  'backgroundVideoBass',
  'backgroundVideoSound',
  'backgroundFit',
  'backgroundPosition',
  'colorMode',
  // Output roles / layouts / logo repaint the same way (BUILD-MAP 2.11).
  'churchLogoUrl',
  'churchName',
  'streamLayout',
  'stageShowClock',
  'stageShowNext',
  'outputRoles',
  // Passage layout (BUILD-MAP 2.18) — the output re-derives all of these from
  // getSettings() in loadTheme, so they only needed to be on the repaint list.
  'breakOnVerse',
  'showVerseNumbers',
  'referenceMode',
  'showTranslation',
  'maxCharsPerSlide',
  'secondaryVersion',
  // Stage monitor slots repaint the same way.
  'stageShowVerseText',
  'stageShowTimer',
  'stageShowElapsed',
  'verseLayout',
  'scriptureDesign',
  'textAlign',
  'safeMargin',
  'textWidth',
  'textCase',
  'textSpacing',
  'textTransition',
  'textTransitionMs',
])

let companionSettingsTimer: ReturnType<typeof setTimeout> | null = null
let serviceCompanionSettingsPending = false
let givingSyncInFlight = false
async function syncPendingGiving(): Promise<void> {
  if (givingSyncInFlight || !getSetting('givingSettingsPending')) return
  givingSyncInFlight = true
  const methods = givingFromSettings(getAllSettings() as Record<string, unknown>)
  try {
    const queued = await syncGivingMethods(methods)
    if (queued && JSON.stringify(methods) === JSON.stringify(givingFromSettings(getAllSettings() as Record<string, unknown>))) setSetting('givingSettingsPending', false)
  } catch { /* The saved fields remain pending until the next connection. */ }
  finally { givingSyncInFlight = false }
}

ipcMain.handle('set-setting', (_event, { key, value }) => {
  if (key === 'micDeviceLabel' && typeof value !== 'string') return false
  if (['asrProvider', 'offlineSpeechModel', 'whisperModelSize', 'asrLanguage', 'engineLanguage', 'deepgramApiKey', 'deepgramModel'].includes(key) &&
      (isListening || training.active || speechBusy())) return false
  const previousDisplays = key === 'outputDisplays' ? getSetting('outputDisplays') : null
  // Every Go live writes the whole look again, about a dozen keys, and each
  // write repainted every window — an output re-read per key, mid-entrance.
  // A look that has not changed is not written and not announced.
  const sameTheme = THEME_KEYS.has(key) && JSON.stringify(getSetting(key)) === JSON.stringify(value)
  if (!sameTheme) setSetting(key, value)
  if (key === 'micDeviceLabel') {
    if (_event.sender === consoleWindow?.webContents) {
      mainWindow?.webContents.send('on-console-input', value)
      if (isListening && value !== listeningDevice) {
        stopASR()
        startASR(value || undefined)
      }
    }
    refreshConsole()
  }
  if (GIVING_SETTING_KEYS.includes(key)) setSetting('givingSettingsPending', true)
  if (key === 'streamUrl' || key === 'audienceTrainingEnabled') serviceCompanionSettingsPending = true
  // The stage-timer link follows its switch without a restart.
  if (key === 'stageLinkEnabled') {
    if (value) startStageLink(() => String(getSetting('churchName') ?? ''))
    else stopStageLink()
  }
  if (GIVING_SETTING_KEYS.includes(key) || key === 'streamUrl' || key === 'audienceTrainingEnabled') {
    if (companionSettingsTimer) clearTimeout(companionSettingsTimer)
    companionSettingsTimer = setTimeout(() => {
      void syncPendingGiving()
      const rawStream = String(getSetting('streamUrl') ?? '').trim()
      const streamUrl = publicStreamUrl(rawStream)
      // An unfinished URL is a saved draft. Only an explicitly empty field
      // clears a running service's stream; giving edits never touch it.
      if (serviceCompanionSettingsPending && (!rawStream || streamUrl)) {
        serviceCompanionSettingsPending = false
        syncServiceCompanion({ streamUrl, audienceTrainingEnabled: Boolean(getSetting('audienceTrainingEnabled')) })
      }
    }, 800)
  }
  // Language / trust-gate changes reconfigure the live engines instantly.
  if (RECONFIGURE_KEYS.has(key) && ledger) {
    applyLanguageAndConfig()
  }
  if (key === 'engineLanguage') emitEngineEvent('on-service-language-changed', getSetting('engineLanguage'))
  // Theme changes repaint every output window live.
  if (THEME_KEYS.has(key) && !sameTheme) {
    BrowserWindow.getAllWindows().forEach((win) => {
      if (!win.isDestroyed()) win.webContents.send('on-theme-changed')
    })
  }
  // Choosing a screen moves the picture NOW. Saving a setting and waiting
  // for the next launch is not what "choose screen" means to an operator
  // standing in front of a congregation.
  if (key === 'outputDisplays') {
    applyDisplaySelection(previousDisplays as Partial<Record<string, number | 'none'>>, value, {
      isOpen: (id) => !!outputWindows[id] && !outputWindows[id]!.isDestroyed(),
      open: (id) => createOutputWindow(id, ROLE_TITLES[roleFor(id, getSetting('outputRoles') as Record<string, unknown>)]),
      move: (id) => { moveOutputToItsDisplay(id) },
      close: (id) => { outputWindows[id]?.close() },
    })
  }
  if (key === 'outputDisplays' || key === 'outputRoles') notifyOutputsChanged()
  // A new default reaches LIVE at once unless this service chose its own (announceVersion compares).
  if (key === 'displayVersion') announceVersion()
  return true
})

ipcMain.handle('set-sermon-plan', (_event, jsonOrPath) => {
  try {
    const plan = loadSermonPlan(jsonOrPath)
    const refs = getExpectedVerseRefs(plan)
    transitionDetector?.sermonStart.setPlan(plan.title, refs, plan.themes)
    if (serviceAgent) {
      serviceAgent.context.sermonPlanVerses = refs
    }
    console.log(`📋 Sermon plan loaded: "${plan.title}" — ${refs.length} expected verses`)
    return { success: true, title: plan.title, verseCount: refs.length }
  } catch (e: any) {
    console.error('❌ Failed to load sermon plan:', e)
    return { success: false, error: e.message }
  }
})

ipcMain.handle('set-active-preacher', (_event, preacherId) => {
  const profile = loadProfile(preacherId)
  if (!profile) {
    return { success: false, error: `Profile not found: ${preacherId}` }
  }
  if (serviceAgent) {
    serviceAgent.context.preacherFavoriteVerses = profile.favoriteVerses.map(
      (fv: any) => fv.ref
    )
  }
  const previous = activePreacherId()
  if (previous && previous !== preacherId) ledger?.endService(previous)
  recentReview = null
  lastReviewItemId = null
  setSetting('activePreacherId', preacherId)
  if (ledger) applyLanguageAndConfig()
  console.log(`👤 Active preacher set: ${profile.name} (${profile.id})`)
  return { success: true, name: profile.name }
})

ipcMain.handle('list-preacher-profiles', () => {
  return listProfiles()
})

ipcMain.handle(
  'create-preacher-profile',
  (_event, { id, name }) => {
    const profile = createProfile(id, name)
    saveProfile(profile)
    return { success: true, id: profile.id }
  }
)

ipcMain.handle('delete-preacher-profile', (_event, id) => {
  if (training.snapshot()?.preacherId === id) training.stop()
  ledger?.remove(id)
  teachings().remove(id)
  trainingRounds().remove(id)
  if (activePreacherId() === id) { setSetting('activePreacherId', ''); applyLanguageAndConfig() }
  return { success: deleteProfile(id) }
})

ipcMain.handle(
  'end-service',
  (_event, opts) => {
    const preacherId = getSetting('activePreacherId')
    if (opts?.preacherId && opts.preacherId !== preacherId) return { success: false, error: 'The active preacher changed. Select their profile before finishing the service.' }
    /* The next service starts on the church's default Bible again, however
       this one ends — with no preacher chosen, or after listening already
       stopped, as much as on the full path below. */
    if (sessionVersion !== null) setSessionVersion(null)
    if (!serviceAgent || !preacherId) {
      return { success: false, error: 'No active service or preacher' }
    }
    if (!isListening && !ledger?.hasOpenService(preacherId)) return { success: true, profileUpdated: false }
    try {
      stopASR()
      const profile = extractAndUpdateProfile(
        serviceAgent.context,
        preacherId,
        opts?.preacherName || preacherId,
        opts?.sermonTitle
      )
      // Unreviewed examples remain unverified, saved against this service.
      if (ledger) {
        ledger.endService(preacherId)
        const pollResults = polls.results()
        const viewerRecap = viewerStats.recap()
        if (pollResults.length || viewerRecap.totalUnique) {
          console.log(`📊 Companion recap: ${pollResults.length} polls · peak ${viewerRecap.peak} viewers`)
          emitEngineEvent('on-companion-recap', { polls: pollResults, viewers: viewerRecap })
        }
        polls.reset()
        viewerStats.reset()
        console.log(
          `🎓 Trust meter: ${(ledger.stats(preacherId).trustLowerBound * 100).toFixed(1)}% (auto mode ${ledger.stats(preacherId).autoModeEligible ? 'ELIGIBLE' : 'not yet'})`
        )
      }
      console.log(`🏁 Service ended — profile updated for ${profile.name}`)
      const versesDetected = serviceAgent.context.detectedVerses.length
      serviceAgent.reset()
      recentReview = null
      lastReviewItemId = null
      return {
        success: true,
        versesDetected,
        profileUpdated: true
      }
    } catch (e: any) {
      console.error('❌ end-service error:', e)
      return { success: false, error: e.message }
    }
  }
)

/*
 * Who is signed in, and do they have a church — the slow half of
 * cloud-status. Both are network round trips to Supabase (getUser validates
 * the session with the auth server every time), and the phone remote asks
 * for cloud-status in every state poll, four times a second per phone: that
 * was two auth requests and a query each time, and a remote whose every
 * refresh waited on the internet. Identity changes only when someone signs
 * in or out, so it is cached and dropped on exactly those events; the live
 * half (service, queue) is read fresh on every call.
 */
const CLOUD_IDENTITY_TTL_MS = 60_000
let cloudIdentity: { at: number; value: Promise<{ signedIn: boolean; hasAccount: boolean; email: string | null }> } | null = null

function forgetCloudIdentity(): void {
  cloudIdentity = null
}

function readCloudIdentity() {
  if (cloudIdentity && Date.now() - cloudIdentity.at < CLOUD_IDENTITY_TTL_MS) return cloudIdentity.value
  const value = (async () => {
    const user = await getCurrentUser()
    const hasAcc = user ? await hasAccount() : false
    if (hasAcc && !getSetting('accountSlug')) {
      try {
        const account = await fetchMyAccount()
        if (account?.slug) {
          setSetting('accountSlug', account.slug)
        }
      } catch {
      }
    }
    return { signedIn: !!user, hasAccount: hasAcc, email: user?.email ?? null }
  })()
  cloudIdentity = { at: Date.now(), value }
  // A failed lookup (offline) must not be remembered for a minute.
  value.catch(() => {
    if (cloudIdentity?.value === value) cloudIdentity = null
  })
  return value
}

observeServiceNotices(notice => emitEngineEvent('on-service-notice', notice))
observeCloudHealth(() => emitEngineEvent('on-cloud-health-changed', null))
ipcMain.handle('service-notices', () => currentServiceNotices())

ipcMain.handle('cloud-status', async () => {
  if (!isCloudConfigured()) return { configured: false, signedIn: false }
  const identity = await readCloudIdentity().catch(() => ({ signedIn: false, hasAccount: false, email: null }))
  if (identity.signedIn && identity.hasAccount) void syncPendingGiving()
  return {
    configured: true,
    ...identity,
    activeServiceId: getActiveServiceId(),
    paused: publicSharingPaused,
    serviceError: getActiveServiceId() ? null : cloudServiceError,
    queue: queueHealth(),
    transcriptDelivery: await checkTranscriptDelivery()
  }
})

ipcMain.handle('retry-publishing', async () => {
  if (publicSharingPaused) throw new Error('Sharing was ended. Open Account & cloud to start sharing again.')
  if (!getActiveServiceId()) await ensureCloudService()
  if (!getActiveServiceId()) throw new Error(cloudServiceError || 'Sign in and finish church setup under Account & cloud.')
  await retryPublishing()
  return queueHealth()
})

ipcMain.handle(
  'cloud-complete-account-setup',
  async (_event, { churchName, slug }) => {
    const result = await completeAccountSetup(churchName, slug)
    forgetCloudIdentity()
    if (result.success) {
      setSetting('accountSlug', slug.toLowerCase().replace(/[^a-z0-9-]/g, '-'))
    }
    return result
  }
)

ipcMain.handle(
  'cloud-sign-in',
  async (_event, { email, password }) => {
    const result = await signIn(email, password)
    forgetCloudIdentity()
    if (result.success) {
      try {
        const account = await fetchMyAccount()
        if (account) {
          setSetting('accountSlug', account.slug)
        }
      } catch (e) {
        console.warn('Could not fetch account slug after sign-in:', e)
      }
    }
    return result
  }
)

ipcMain.handle(
  'cloud-sign-up',
  async (_event, { email, password, accountName }) => {
    forgetCloudIdentity()
    return await signUp(email, password, accountName)
  }
)

ipcMain.handle('cloud-sign-out', async () => {
  forgetCloudIdentity()
  const result = await signOut()
  forgetCloudIdentity()
  return result
})

ipcMain.handle('cloud-start-service', async (_event, opts) => {
  publicSharingPaused = false
  return serializeService(async () => getActiveServiceId() ? {success:true,serviceId:getActiveServiceId()} : startService({ ...opts, streamUrl: publicStreamUrl(getSetting('streamUrl')), audienceTrainingEnabled: opts?.audienceTrainingEnabled ?? Boolean(getSetting('audienceTrainingEnabled')) }))
})

ipcMain.handle('cloud-end-service', async () => {
  publicSharingPaused = true
  return serializeService(() => endService())
})

ipcMain.handle('cloud-mark-verse-pushed', (_event, verseId) => {
  markVersePushed(verseId)
  return { success: true }
})

ipcMain.handle('cloud-upsert-notes', (_event, notes) => {
  upsertNotes(notes)
  return { success: true }
})

ipcMain.handle('cloud-sync-giving', async (_event, methods) => {
  const success = await syncGivingMethods(methods)
  return { success }
})

ipcMain.handle('cloud-generate-link-code', async () => {
  return await generateLinkCode()
})

ipcMain.handle('cloud-redeem-link-code', async (_event, code) => {
  forgetCloudIdentity()
  return await redeemLinkCode(code)
})

ipcMain.handle('cloud-fetch-my-account', async () => {
  return await fetchMyAccount()
})

ipcMain.handle('cloud-fetch-pastors', async () => {
  return await fetchPastors()
})

ipcMain.handle('cloud-fetch-campuses', async () => {
  return await fetchCampuses()
})

ipcMain.handle('cloud-fetch-recent-services', async () => {
  return await fetchRecentServices()
})

ipcMain.handle('cloud-fetch-recent-notes', async () => {
  return await fetchRecentNotes()
})

ipcMain.handle('cloud-fetch-audience-sessions', async () => {
  return await fetchAudienceSessions()
})

ipcMain.handle('cloud-run-retention-cleanup', async () => {
  return await runRetentionCleanup()
})

ipcMain.handle('cloud-verify-password', async (_event, password) => {
  return await verifyPassword(password)
})

ipcMain.handle('cloud-sign-out-all-devices', async () => {
  return await signOutAllDevices()
})

ipcMain.handle('obs-connect', async () => {
  const cfg = {
    host: getSetting('obsHost'),
    port: getSetting('obsPort'),
    password: getSetting('obsPassword')
  }
  try {
    const client = getOBSClient(cfg)
    await client.connect()
    return { success: true }
  } catch (e: any) {
    return { success: false, error: e.message }
  }
})

ipcMain.handle('obs-disconnect', async () => {
  await disposeOBSClient()
  return { success: true }
})

ipcMain.handle('obs-status', async () => {
  if (!getSetting('obsEnabled')) return { enabled: false }
  const cfg = {
    host: getSetting('obsHost'),
    port: getSetting('obsPort'),
    password: getSetting('obsPassword')
  }
  try {
    const client = getOBSClient(cfg)
    const status = await client.getStatus()
    const scenes = await client.getSceneList()
    return { enabled: true, connected: true, ...status, scenes }
  } catch (e: any) {
    return { enabled: true, connected: false, error: e.message }
  }
})

ipcMain.handle('obs-set-scene', async (_event, sceneName) => {
  const cfg = {
    host: getSetting('obsHost'),
    port: getSetting('obsPort'),
    password: getSetting('obsPassword')
  }
  try {
    await getOBSClient(cfg).setSceneByName(sceneName)
    return { success: true }
  } catch (e: any) {
    return { success: false, error: e.message }
  }
})

ipcMain.handle(
  'obs-set-browser-source-url',
  async (_event, { sourceName, url }) => {
    const cfg = {
      host: getSetting('obsHost'),
      port: getSetting('obsPort'),
      password: getSetting('obsPassword')
    }
    try {
      await getOBSClient(cfg).setBrowserSourceUrl(sourceName, url)
      return { success: true }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
  }
)

ipcMain.handle('vmix-status', async () => {
  if (!getSetting('vmixEnabled')) return { enabled: false }
  const cfg = { host: getSetting('vmixHost'), port: getSetting('vmixPort') }
  try {
    const status = await getVMixClient(cfg).getStatus()
    return { enabled: true, ...status }
  } catch (e: any) {
    return { enabled: true, reachable: false, error: e.message }
  }
})

ipcMain.handle('vmix-set-active', async (_event, input) => {
  const cfg = { host: getSetting('vmixHost'), port: getSetting('vmixPort') }
  try {
    await getVMixClient(cfg).setActiveInput(input)
    return { success: true }
  } catch (e: any) {
    return { success: false, error: e.message }
  }
})

ipcMain.handle(
  'vmix-overlay',
  async (_event, { channel, input, action }) => {
    const cfg = { host: getSetting('vmixHost'), port: getSetting('vmixPort') }
    try {
      const client = getVMixClient(cfg)
      if (action === 'in' && input !== undefined) await client.overlayInputIn(channel, input)
      else await client.overlayInputOut(channel)
      return { success: true }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
  }
)

ipcMain.handle(
  'vmix-set-title-text',
  async (_event, { input, selectedName, value }) => {
    const cfg = { host: getSetting('vmixHost'), port: getSetting('vmixPort') }
    try {
      await getVMixClient(cfg).setTitleText(input, selectedName, value)
      return { success: true }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
  }
)

ipcMain.handle('import-schedule-image', async () => {
  const result = await dialog.showOpenDialog({
    title: 'Import Service Schedule',
    properties: ['openFile'],
    filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'tiff'] }]
  })
  if (result.canceled || result.filePaths.length === 0) {
    return { canceled: true }
  }
  try {
    const parsed = await importScheduleFromImage(result.filePaths[0])
    return {
      canceled: false,
      success: true,
      entries: parsed.entries,
      rows: parsed.rows,
      unmatchedLines: parsed.unmatchedLines,
      rawText: parsed.rawText
    }
  } catch (e: any) {
    return { canceled: false, success: false, error: e.message }
  }
})

ipcMain.handle('schedule-suggestion', () => {
  try {
    const suggestion = suggestSchedule()
    return { success: true, suggestion }
  } catch (e: any) {
    return { success: false, error: e.message }
  }
})

ipcMain.handle('apply-schedule-suggestion', () => {
  try {
    const suggestion = suggestSchedule()
    if (!suggestion) {
      return { success: false, error: 'Not enough service history yet (need at least 3 services).' }
    }
    const entries = suggestionToEntries(suggestion)
    setSetting('serviceSchedule', entries)
    return { success: true, entries }
  } catch (e: any) {
    return { success: false, error: e.message }
  }
})

ipcMain.handle('read-image-data-url', (_event, imagePath) => {
  if (!imagePath || typeof imagePath !== 'string') return null
  try {
    // Both URL forms the app stores resolve to the same file on disk — on
    // Windows too, where both used to come out as '/C:/…' and miss.
    const normalizedPath = localPathFromUrl(imagePath)
    if (!fs.existsSync(normalizedPath)) return null
    const mimeType = getMimeType(normalizedPath)
    const bytes = fs.readFileSync(normalizedPath)
    return `data:${mimeType};base64,${bytes.toString('base64')}`
  } catch (error) {
    console.error('❌ read-image-data-url error:', error)
    return null
  }
})

ipcMain.handle('ocr-process-image', async (_event, imagePath) => {
  if (!imagePath || typeof imagePath !== 'string') {
    return { success: false, error: 'Invalid image path' }
  }
  const normalizedPath = imagePath.startsWith('file://') ? decodeURI(imagePath.replace(/^file:\/+/, '/')) : imagePath
  if (!fs.existsSync(normalizedPath)) {
    console.error(`❌ OCR skipped — file not found: ${normalizedPath}`)
    return { success: false, error: 'File not found' }
  }
  try {
    const { extractTextFromImage, extractKeywords } = await import('./media/ocrProcessor')
    const text = await extractTextFromImage(normalizedPath)
    const keywords = extractKeywords(text)
    if (keywords.length > 0) {
      mediaMatcher.addMedia({
        id: `media-${Date.now()}`,
        title: path.basename(normalizedPath, path.extname(normalizedPath)),
        keywords
      })
      console.log(`🔍 OCR (media image): ${keywords.length} keywords from ${path.basename(normalizedPath)}`)
    }
    return { success: true, text, keywords }
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'OCR error'
    console.error('❌ ocr-process-image error:', error)
    return { success: false, error: msg }
  }
})

ipcMain.handle('ocr-process-images', async (_event, imagePaths) => {
  if (!Array.isArray(imagePaths) || imagePaths.length === 0) {
    return { success: false, error: 'No image paths provided' }
  }
  try {
    const validPaths = imagePaths.map((p) => p.startsWith('file://') ? decodeURI(p.replace(/^file:\/+/, '/')) : p).filter((p) => {
      if (!fs.existsSync(p)) {
        console.error(`❌ OCR skipped — file not found: ${p}`)
        return false
      }
      return true
    })
    if (validPaths.length === 0) {
      return { success: false, error: 'No valid image files found' }
    }
    const ocrResults = await processSlides(validPaths)
    const allKeywords = [...new Set(ocrResults.flatMap((r) => r.keywords))]
    if (allKeywords.length > 0) {
      mediaMatcher.addMedia({
        id: `batch-${Date.now()}`,
        title: `Media batch (${validPaths.length} images)`,
        keywords: allKeywords
      })
      console.log(`🔍 OCR batch: ${allKeywords.length} keywords from ${validPaths.length} images`)
    }
    return { success: true, results: ocrResults }
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'OCR batch error'
    console.error('❌ ocr-process-images error:', error)
    return { success: false, error: msg }
  }
})

/**
 * Nothing navigates away from the app. Ever.
 *
 * A dropped file is the reason this exists. Chromium's default handling of a
 * file dropped on a page is to NAVIGATE to it, so an operator who drags a
 * .cho off a memory stick and releases it an inch outside the Songs panel —
 * over the sidebar, the header, the Live tab — replaces the entire operator
 * UI with the raw text of that file. window.api is gone, there is no back
 * button in a frameless window, and the service is blind until somebody
 * force-quits. Mid-service that is the worst failure in the product.
 *
 * The renderer's own drop handlers cover the region they know about; this
 * covers everywhere else, including the output windows on the projector.
 * Opening a link in a real browser still works — see setWindowOpenHandler.
 */
function guardNavigation(contents: Electron.WebContents): void {
  const allowed = (url: string): boolean => {
    try {
      const u = new URL(url)
      // Dev server and packaged files only. A file:// URL is precisely the
      // dropped-file case, and is allowed only for the app's own pages,
      // which is what loadFile() itself produces.
      if (u.protocol === 'http:' || u.protocol === 'https:') return isDev && u.hostname === 'localhost'
      if (u.protocol === 'file:') return u.pathname.endsWith('.html')
      return false
    } catch {
      return false
    }
  }
  const block = (e: Electron.Event, url: string) => {
    if (!allowed(url)) e.preventDefault()
  }
  contents.on('will-navigate', block)
  contents.on('will-frame-navigate', (e) => block(e, e.url))
  // A link that genuinely wants a browser gets one; nothing opens a new
  // Electron window with our preload in it.
  contents.setWindowOpenHandler(({ url }) => {
    if (/^https?:$/.test(safeProtocol(url))) void shell.openExternal(url)
    return { action: 'deny' }
  })
}

function safeProtocol(url: string): string {
  try {
    return new URL(url).protocol
  } catch {
    return ''
  }
}

app.on('web-contents-created', (_event, contents) => guardNavigation(contents))

/**
 * Follow the hardware.
 *
 * A projector unplugged mid-service leaves its window stranded on a display
 * that no longer exists — Electron parks it somewhere arbitrary, usually
 * half off the laptop screen. Plugging one back in should equally put the
 * picture back where it belongs without the operator touching anything.
 * Debounced because macOS emits several of these while a display wakes.
 */
let displayShuffleTimer: NodeJS.Timeout | null = null
function onDisplaysChanged(): void {
  if (displayShuffleTimer) clearTimeout(displayShuffleTimer)
  displayShuffleTimer = setTimeout(() => {
    displayShuffleTimer = null
    const open = Object.keys(outputWindows).filter((id) => outputWindows[id])
    if (open.length > 0) {
      console.log(`🖥️ Displays changed — replacing ${open.length} output window(s)`)
      for (const id of open) moveOutputToItsDisplay(id)
    }
    // The dashboard and Settings list the displays too, open outputs or not.
    notifyOutputsChanged()
  }, 700)
}

let triCurrentNotes: unknown = null
registerTriPackages({
  window: () => mainWindow,
  settings: () => getAllSettings(),
  replaceSettings: values => { getStore().store = values as ReturnType<typeof getAllSettings> },
  songs: () => {
    const store = songStore()
    if (store.problem) throw new Error(store.problem)
    return store.list()
  },
  records: () => {
    const transcript = serviceAgent?.getSermonText()
    return [
      ...(transcript ? [{ id: 'current-transcript', label: 'Current sermon transcript', data: { kind: 'transcript', text: transcript } }] : []),
      ...(triCurrentNotes ? [{ id: 'current-notes', label: 'Current sermon notes', data: { kind: 'notes', value: triCurrentNotes } }] : []),
    ]
  },
  imported: snapshot => {
    if (snapshot.categories.songs?.length) songs = null
    for (const key of Object.keys(libraryFolders)) delete libraryFolders[key]
    for (const item of snapshot.categories.tools ?? []) {
      for (const definition of item.data?.timers ?? []) timers.create(definition)
    }
    if (snapshot.categories.tools?.some(item => item.data?.timers?.length)) persistTimers()
    if (snapshot.categories.service?.length) {
      const run = getSetting('operatorRunV1')
      const segments = Array.isArray(run) ? run : run?.segments ?? []
      const entries = segments.map(segment => ({ type: segment.type })) as ScheduleEntry[]
      setSetting('serviceSchedule', entries)
      transitionDetector?.setSchedule(entries)
    }
    mainWindow?.webContents.send('tri-libraries-updated')
  },
})

app.whenReady().then(() => {
  electronScreen.on('display-added', onDisplaysChanged)
  electronScreen.on('display-removed', onDisplaysChanged)
  electronScreen.on('display-metrics-changed', onDisplaysChanged)

  // Chromium asks the app before handing a renderer the microphone, and with
  // no handler installed it denies — silently, and only in production, because
  // a file:// origin is opaque where the dev server's http://localhost is not.
  // That asymmetry is why this went unnoticed: the picker still filled (device
  // enumeration needs no permission) while capture never started. The macOS
  // TCC prompt in 'request-mic-permission' is a different gate entirely and
  // granting it cannot substitute for this one.
  electronSession.defaultSession.setPermissionRequestHandler((wc, permission, callback) => {
    callback(permission === 'media' || (permission === 'display-capture' && (wc === mainWindow?.webContents || wc === senderWindow?.webContents)))
  })
  electronSession.defaultSession.setPermissionCheckHandler((_wc, permission) => permission === 'media')
  // Windows loopback captures the computer's sound. Only the operator window
  // may request it; screen video is required by Chromium but is never consumed.
  electronSession.defaultSession.setDisplayMediaRequestHandler((request, callback) => {
    const asker = request.frame === mainWindow?.webContents.mainFrame || request.frame === senderWindow?.webContents.mainFrame
    if (process.platform !== 'win32' || !asker || !request.audioRequested) {
      callback({})
      return
    }
    void desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } })
      .then((sources) => callback(sources[0] ? { video: sources[0], audio: 'loopback' } : {}))
      .catch(() => callback({}))
  })

  // Serves files under userData to every window. Registered before the
  // design-mode branch so the sandbox can show a downloaded background too.
  protocol.handle('local-media', async (request) => {
    try {
      const filePath = localPathFromUrl(request.url)
      if (!filePath || !fs.existsSync(filePath)) {
        return new Response('Not found', { status: 404 })
      }
      const mimeType = getMimeType(filePath)
      const size = fs.statSync(filePath).size
      /*
       * Streamed, and Range-aware. This used to readFileSync the whole file
       * into one Response, which is fine for a 300 KB background and hopeless
       * for a video: a 400 MB clip became 400 MB of main-process memory per
       * window, and with no Range support Chromium could neither seek nor —
       * for an .mp4 whose index sits at the END of the file — start playing
       * at all. A <video> asks for byte ranges; answer them.
       */
      const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '')
      // allow-origin: the app draws a video's first frame to a canvas for its
      // thumbnail, and a canvas fed from another origin without this is tainted.
      const common = { 'content-type': mimeType, 'accept-ranges': 'bytes', 'cache-control': 'public, max-age=31536000', 'access-control-allow-origin': '*' }
      if (range && size > 0) {
        const suffix = range[1] === '' && range[2] !== ''
        const start = suffix ? Math.max(0, size - Number(range[2])) : Number(range[1] || 0)
        const end = suffix || range[2] === '' ? size - 1 : Math.min(size - 1, Number(range[2]))
        if (start > end || start >= size) {
          return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } })
        }
        const body = Readable.toWeb(fs.createReadStream(filePath, { start, end })) as unknown as ReadableStream
        return new Response(body, {
          status: 206,
          headers: { ...common, 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': String(end - start + 1) }
        })
      }
      const body = Readable.toWeb(fs.createReadStream(filePath)) as unknown as ReadableStream
      return new Response(body, { status: 200, headers: { ...common, 'content-length': String(size) } })
    } catch (error) {
      console.error('❌ local-media protocol error:', error)
      return new Response('Bad request', { status: 400 })
    }
  })

  if (process.env.DESIGN_MODE === '1') {
    console.log('🎨 Design sandbox mode — main app and services skipped')
    const dbPath = findDatabase()
    if (dbPath) {
      try {
        setDb(new Database(dbPath))
        const count = db!.prepare('SELECT COUNT(*) as count FROM bible').get() as { count: number }
        console.log(`✅ Database connected (design mode) - ${count.count} verses`)
      } catch (e) {
        console.error('❌ Database error (design mode):', e)
      }
    }
    openOnlineBibles()
    createDesignWindow()
    return
  }
  const dbPath = findDatabase()
  if (dbPath) {
    try {
      setDb(new Database(dbPath))
      const count = db!.prepare('SELECT COUNT(*) as count FROM bible').get() as { count: number }
      console.log(`✅ Database connected - ${count.count} verses`)
    } catch (e) {
      console.error('❌ Database error:', e)
    }
  } else {
    console.error('❌ bible.db not found! Please copy bible.db to the project root or run `npm run bible:build`')
  }
  // Online translations: separate provider caches filled as chapters are needed.
  openOnlineBibles()
  console.log('🧠 Connecting to ML resolver...')
  connectML(handleMLVerseDetection, {
    verseExists,
    verseTexts(book, chapter, verse) {
      return bundledVerseLookup()?.verseTexts(book, chapter, verse) ?? []
    },
  })
  initAliasLogger()
  /* -------- agentic layer init (added post-recovery) -------- */
  setBareBookGate(() => intentEngine.allowBareBook())
  ledger = new CorrectionLedger(
    path.join(app.getPath('userData'), 'preacher-ledgers'),
    Date.now,
    {},
    {
      onAutoModeDisabled: (pid) => {
        emitEngineEvent('on-auto-mode-event', { type: 'auto-disabled', preacherId: pid })
        broadcastState()
      }
    }
  )
  commandLog = new CommandLog(app.getPath('userData'), Date.now, { userDataDir: app.getPath('userData') })
  vocabulary = new VocabularyStore(app.getPath('userData'))
  pairing = new PairingStore(app.getPath('userData'))
  restoreTimers()
  setInterval(() => polls.expireStale(), 5000)
  getQuoteMatcher().loadIndex(db)
  applyLanguageAndConfig()
  console.log('🗣️ Voice commands + intent engine + correction ledger ready')
  // Build the proper-name index alongside the Bible indexes. Doing this
  // on the first final blocks the next speech update and command.
  bibleNames()
  // Let the window bootstrap first. Both manual and spoken queries then
  // reuse the same in-memory catalogue without work in the audio callback.
  setImmediate(() => speechSearch.warm())
  void loadSemanticMatcher()
  displayTimingManager.setAutoDisplayTimeout(getSetting('autoDisplayTimeout'))
  displayTimingManager.setDismissCallback(() => {
    dismissLiveVerse()
  })
  mediaMatcher.onSuggestion((result) => {
    emitMediaSuggestion(result)
  })
  transitionDetector = new TransitionDetector(state => {
    // Private controls only: never send a preacher's question to the congregation.
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('on-sermon-start', state)
  })
  const schedule = getSetting('serviceSchedule')
  if (schedule) {
    const entries: ScheduleEntry[] = schedule.map(
      (s: string | ScheduleEntry) => typeof s === 'string' ? { type: s } : s
    )
    transitionDetector.setSchedule(entries)
  }
  transitionDetector.onSegmentChanged((segment, previous) => {
    emitSegmentChanged({
      type: segment.type,
      startedAt: segment.startedAt,
      confidence: segment.confidence,
      previous: previous?.type
    })
    pushSegment(segment.type, segment.confidence)
    if (segment.type === 'sermon') {
      const entry = transitionDetector?.getScheduleEntry('sermon')
      if (entry?.preacherId && serviceAgent) {
        const profile = loadProfile(entry.preacherId)
        if (profile) {
          serviceAgent.context.preacherFavoriteVerses = profile.favoriteVerses.map((fv: any) => fv.ref)
          setSetting('activePreacherId', entry.preacherId)
          console.log(
            `👤 Auto-loaded preacher profile for sermon: ${profile.name}`
          )
        } else {
          console.warn(
            `⚠️ Schedule references preacher "${entry.preacherId}" but no profile found`
          )
        }
      }
    }
  })
  serviceAgent = new ServiceAgent(
    transitionDetector,
    falsePositiveFilter,
    displayTimingManager,
    mediaMatcher
  )
  serviceAgent.setEnabled(getSetting('agentEnabled'))
  if (getSetting('slowPathEnabled')) {
    const toolRegistry = new ToolRegistry()
    toolRegistry.register(createTransitionDetectorTool(transitionDetector))
    toolRegistry.register(createFalsePositiveFilterTool(falsePositiveFilter))
    toolRegistry.register(createDisplayTimingTool(displayTimingManager))
    toolRegistry.register(createQuoteMatcherTool(getQuoteMatcher()))
    toolRegistry.register(createSermonPlanTool())
    toolRegistry.register(createContextQueryTool(serviceAgent.context))
    const llmProvider = new LLMFallback()
    const reasoningLoop = new ReasoningLoop({
      llmProvider,
      toolRegistry,
      context: serviceAgent.context
    })
    const notesBuilder = new IncrementalNotesBuilder((snapshot) => {
      triCurrentNotes = snapshot
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('on-notes-updated', snapshot)
      }
    })
    slowPath = new SlowPathOrchestrator(
      reasoningLoop,
      {
        onAdjustment: (adj) => {
          if (adj.target === 'displayTiming' && adj.action === 'setTimeout') {
            displayTimingManager.setAutoDisplayTimeout(adj.value)
          }
          console.log(`🧠 FastPath adjustment: ${adj.target}.${adj.action} = ${adj.value}`)
        },
        onDetection: (verse) => {
          // Contextual matches are suggestions. Validate against the installed
          // Bible and keep them out of the live/automatic delivery path.
          if (!isListening || !Number.isFinite(verse.confidence) || verse.confidence < 0.9 || verse.confidence > 1 || !db) return
          const segment = transitionDetector?.getCurrentSegment().type
          if (segment === 'prayer' || segment === 'worship' || segment === 'announcements') return
          const readable = versionForCatch(verse.ref, activeVersion())
          const preview = readVersePreview(bibleFor(readable, verse.ref)!, verse.ref, readable)
          if (!preview || !shouldEmit(`implicit:${verse.ref}`)) return
          // Reuse the same suggestion identity as local passage recognition.
          // A model's own confidence is not a measured accuracy percentage.
          if (stageRecognizedPassage({
            book: preview.book, chapter: preview.chapter, verse: preview.verse,
            endVerse: preview.endVerse, source: 'passage',
          }, '')) serviceAgent!.context.addDetection(verse)
        },
        onNotesUpdate: (update) => {
          notesBuilder.processUpdate(update)
        }
      },
      getSetting('batchIntervalMs')
    )
    slowPath.start()
    console.log('🧠 Slow-path reasoning loop initialized')
  }
  if (getSetting('senderMode')) createSenderWindow()
  else {
    createWindow({ hidden: startHidden })
    createTray()
    // A hidden start keeps the Dock clean too; opening from the tray restores it.
    if (startHidden && process.platform === 'darwin') app.dock?.hide()
  }
  // SANDBOX=1 opens the component gallery *beside* the running app, both
  // served by the same Vite instance — edit a component once and watch it
  // hot-reload in the sheet and on the real screen at the same time.
  // (DESIGN_MODE=1 above is the other mode: gallery only, engine skipped.)
  if (process.env.SANDBOX === '1') createDesignWindow()
  if (process.env.SKIN === '1') createSkinWindow()

  /*
   * The control surface: the console view and the `trilorah` CLI speak to
   * the engine through one typed dispatcher (step 1 of the app-control
   * plan). It wraps the same functions the app's own buttons call, and its
   * results say what actually happened — a take with nothing staged fails
   * instead of pretending.
   */
  {
    const toExternal = (command: string) =>
      mainWindow?.webContents.send('on-external-command', { command })
    const asVerse = (v: any): ControlVerse | null =>
      v && typeof v === 'object' && v.book
        ? {
            book: String(v.book),
            chapter: Number(v.chapter) || 0,
            verse: Number(v.verse) || 0,
            ...(v.endVerse && v.endVerse !== v.verse ? { endVerse: Number(v.endVerse) } : {}),
            version: String(v.version ?? ''),
            text: String(v.text ?? ''),
          }
        : null
    /* The last words heard, for the ♪ song search: a small rolling tail kept
       from the same transcript events the clients stream (tap below). */
    const heardFinals: string[] = []
    let heardPartial = ''
    const hearLine = (payload: unknown) => {
      const line = payload as { text?: unknown; isFinal?: unknown } | null
      const text = typeof line?.text === 'string' ? line.text : ''
      if (!text) return
      if (line?.isFinal) { heardFinals.push(text); if (heardFinals.length > 6) heardFinals.shift(); heardPartial = '' }
      else heardPartial = text
    }
    const controlHost: ControlHost = {
      listening: () => isListening,
      speech: () => speechSummary(),
      startListening: (device) => {
        if (training.active) return 'finish voice training before starting a service'
        startASR(device)
        return null
      },
      stopListening: () => stopASR(),
      // Words by text, through the same door as the microphone's. Works without listening.
      hear: (text, final) => { onHeard(text.toLowerCase(), final, text, null) },
      stageScripture: (reference, requested) => {
        // Staged like a typed reference: it shows as a catch, it does not go live.
        if (!stageVerseReference(reference, requested)) return null
        return asVerse(currentPreviewData) ?? { book: reference, chapter: 0, verse: 0, version: requested ?? '', text: '' }
      },
      take: (via) => {
        const before = verseDelivery.acts
        pushPreviewToLive(via)
        return verseDelivery.acts > before ? asVerse(verseDelivery.live) : null
      },
      clearLive: () => {
        screen.set('clear')
        toExternal('clear-screen')
      },
      next: () => { session.exitReadingMode(); session.advance() },
      previous: () => { session.exitReadingMode(); session.goBack() },
      restore: () => {
        const back = displaced
        if (!back) return 'no verse of Trilorah\'s has replaced anything yet'
        displaced = null
        if ('content' in back) { putLiveContent(back.content); return null }
        const v = back.verse
        const reference = `${v.book} ${v.chapter}:${v.verse}${v.endVerse && v.endVerse !== v.verse ? `-${v.endVerse}` : ''}`
        if (!stageOperatorPush(() => stageVerseReference(reference, v.version))) return `could not bring back ${reference}`
        pushPreviewToLive('operator')
        return null
      },
      setScreen: (state) => screen.set(state as any),
      toggleScreen: (state) => { screen.toggle(state) },
      screen: () => screen.get(),
      preview: () => (currentPreviewData?.isPreview ? asVerse(currentPreviewData) : null),
      live: () => asVerse(verseDelivery.live),
      openConsole: () => createConsoleWindow(),
      searchSongs: (words) => {
        const heard = words?.trim() || tailWords(heardFinals, heardPartial)
        if (!heard) return { heard: '', matches: [] }
        const library = songStore().list().map((song) => ({ id: song.id, title: song.title, sections: song.sections }))
        const run = getSetting('operatorRunV1')
        const segments = Array.isArray(run) ? run : run?.segments ?? []
        return { heard, matches: searchSongsLive(heard, library, segments) }
      },
      // The Songs tab stages songs on Trilorah's own wall; by command, a song lands on a taught app.
      stageSong: () => ({ error: "Trilorah's own wall stages songs from the Songs tab — point the screen at a taught app (trilorah target) to stage one by command" }),
    }
    /*
     * Whose screen the commands move: Trilorah's own wall, or an app a church
     * was taught at sound check (controller/). Listening always stays here.
     * The inspector is the platform tool beside the app; without it, taught
     * apps are listed but cannot be chosen, and the refusal says so.
     */
    const inspectorBinary = findInspectorBinary([
      ...(isDev ? [path.join(__dirname, '..', 'controller', 'bin', 'trilorah-inspect'), path.join(__dirname, '..', 'controller', 'windows', 'trilorah-inspect.ps1')] : []),
      path.join(process.resourcesPath ?? '', 'controller', process.platform === 'win32' ? 'trilorah-inspect.ps1' : 'trilorah-inspect'),
    ])
    const shippedDir = isDev ? path.join(__dirname, '..', 'controller', 'recipes', 'shipped') : path.join(process.resourcesPath ?? '', 'controller', 'shipped')
    const taughtDir = taughtRecipesDir(app.getPath('userData'))
    // ProPresenter volunteers its functions over HTTP (controller/propresenter): it is
    // listed under screen whenever its API answers on this computer, no teaching needed.
    const proPresenter = proPresenterTarget({
      own: controlHost,
      onChange: refreshConsole,
      settings: () => ({ host: getSetting('proPresenterApiHost'), port: getSetting('proPresenterApiPort') }),
      onProblem: (ability, problem) => publishServiceNotice({
        id: 'app-target', severity: 'warning', target: 'audio',
        title: `ProPresenter did not ${ability === 'show' ? 'go live' : ability === 'findSong' ? 'find the song' : ability}`,
        detail: `${problem}. Trilorah is still listening; nothing changed on that screen.`,
      }),
    })
    // OpenLP's Remote API, the same way (controller/openlp).
    const openLp = openLpTarget({
      own: controlHost,
      onChange: refreshConsole,
      settings: () => ({ host: getSetting('openLpApiHost'), port: getSetting('openLpApiPort') }),
      onProblem: (ability, problem) => publishServiceNotice({
        id: 'app-target', severity: 'warning', target: 'audio',
        title: `OpenLP did not ${ability === 'show' ? 'go live' : ability === 'findSong' ? 'find the song' : ability === 'findVerse' ? 'find the verse' : ability}`,
        detail: `${problem}. Trilorah is still listening; nothing changed on that screen.`,
      }),
    })
    // On Windows the inspector is one PowerShell kept alive for the session (its start is
    // five seconds, paid once); a request is a second or two inside a big app, so a budget
    // of thirty is a stuck app, not a slow one.
    const inspectorBudgetMs = process.platform === 'win32' ? 30_000 : 15_000
    /*
     * What the taught app was asked and how long each thing took, kept in
     * logs/controller.log: the number the room feels on a Sunday is only
     * readable afterwards from a file (owner, 29 Dec 2026: "when it's time
     * for it to put it on EasyWorship, it just delays or lags").
     */
    const controllerLogFile = path.join(app.getPath('userData'), 'logs', 'controller.log')
    const controllerLog = (line: string, echo = true) => {
      if (echo) console.log(line)
      try {
        fs.mkdirSync(path.dirname(controllerLogFile), { recursive: true })
        fs.appendFileSync(controllerLogFile, `${new Date().toISOString()} ${line}\n`)
      } catch { /* a full disk must not stop a service */ }
    }
    const sharedInspector = inspectorBinary ? spawnInspector(inspectorBinary, inspectorBudgetMs, (line) => controllerLog(line, false)) : null
    inspectorToStop = sharedInspector
    const targetHost = switchableHost({
      own: controlHost,
      onChange: refreshConsole,
      inspector: sharedInspector,
      recipes: () => loadRecipes({ shippedDir, taughtDir }),
      direct: () => [...proPresenter.list(), ...openLp.list()],
      words: canonicalReference,
      onDid: (target, ability, ms) => controllerLog(`🎛️ ${target} did ${ability} in ${(ms / 1000).toFixed(1)} s`),
      onProblem: (target, ability, problem) => {
        controllerLog(`${target} did not ${ability}: ${problem}`, false)
        console.warn(`⚠️ ${target} did not ${ability}: ${problem}`)
        // The pop-up console is the window the operator is looking at: it gets the
        // failure as a line of its own, not only the main window's notice centre.
        const app = target.replace(/^app:/, '').replace(/\.exe$/i, '')
        const doing = ability === 'show' ? 'go live' : ability === 'findVerse' ? 'find the verse' : ability === 'findSong' ? 'find the song' : ability
        broadcastToWindows('on-control-note', { text: `${app} did not ${doing}: ${problem}`, holding: null, kind: 'err' })
        publishServiceNotice({
          id: 'app-target', severity: 'warning', target: 'audio',
          title: `${target.replace(/^app:/, '')} did not ${ability === 'show' ? 'go live' : ability}`,
          detail: `${problem}. Trilorah is still listening; nothing changed on that screen.`,
        })
      },
      // The app has a window open over itself (Edit Song, Options): the press is held, not
      // made into that window. The room is told, in the main window's notices and in the
      // console, and told again when the window closes or the hold is given up.
      onHeld: (target, ability, window, waiting) => {
        const app = target.replace(/^app:/, '').replace(/\.exe$/i, '')
        const doing = ability === 'show' ? 'go live' : ability === 'findVerse' || ability === 'findSong' ? 'search' : ability
        const text = waiting ? `waiting for ${app}'s "${window}" window to close before the ${doing}` : `${app}'s "${window}" window closed`
        console.log(`⏳ ${text}`)
        publishServiceNotice({
          id: 'app-target-held', severity: 'info', target: 'audio', ...(waiting ? {} : { status: 'resolved' as const }),
          title: waiting ? `Waiting for ${app}` : `${app} is free again`,
          detail: waiting ? `${app} has its "${window}" window open. Nothing is pressed in it; the ${doing} goes in when that window closes (within 45 s).` : `The ${doing} went ahead.`,
        })
        controllerLog(text, false)
        broadcastToWindows('on-control-note', { text, holding: waiting ? text : null })
      },
      onVerified: (target, ok, broken) => publishServiceNotice({
        id: 'app-target', severity: ok ? 'info' : 'warning', target: 'audio', ...(ok ? { status: 'resolved' as const } : {}),
        title: ok ? `${target.replace(/^app:/, '')} is ready` : `${target.replace(/^app:/, '')} has changed since it was taught`,
        detail: ok ? 'Every control it was taught is where it was left.' : `${broken.join('; ')}. Teach that step again at sound check.`,
      }),
    })
    const appTargeted = () => (targetHost.target?.() ?? OWN_TARGET) !== OWN_TARGET
    const wordsFor = (v: ControlVerse) =>
      v.chapter ? `${v.book} ${v.chapter}:${v.verse}${v.endVerse && v.endVerse !== v.verse ? `-${v.endVerse}` : ''}` : v.book
    /** Trilorah's own catch, staged in the app first when the app has nothing of ours staged. */
    const stageOwnPreviewThere = () => {
      const mine = controlHost.preview()
      if (!mine) return
      const there = targetHost.preview()
      if (samePassage(there, mine)) return
      targetHost.stageScripture(wordsFor(mine), mine.version || undefined)
    }
    const commandHost: ControlHost = {
      ...targetHost,
      setTarget: id => {
        const error = targetHost.setTarget!(id)
        if (!error) refreshConsole()
        return error
      },
      // A selection made directly on the target must win over an older catch.
      take: (via) => {
        // Who asked, in the log: a verse that went up unasked (31 Dec 2026) could not be traced.
        if (appTargeted()) console.log(`🎛️ take asked by ${via} for ${targetHost.target?.()}`)
        if (appTargeted() && !targetHost.preview()) stageOwnPreviewThere()
        return targetHost.take(via)
      },
      follow: (on) => { if (on !== undefined) followTarget = on; return followTarget },
    }
    const dispatcher = new ControlDispatcher(commandHost)
    controlDispatcher = dispatcher
    mirrorToTarget = (what) => {
      if (!appTargeted()) return
      if (what === 'take') { stageOwnPreviewThere(); targetHost.take('operator') }
      else if (what === 'clear') targetHost.clearLive()
      else if (what === 'next') targetHost.next()
      else targetHost.previous()
    }

    /*
     * Teaching, for the console's guided flow: which apps are open, watch for
     * the operator's click (skippable), save and verify the recipe. Only the
     * operator and console windows may ask; the inspector does the seeing.
     */
    const inspector = sharedInspector
    const fromOurWindows = (event: Electron.IpcMainInvokeEvent) =>
      event.sender === mainWindow?.webContents || event.sender === consoleWindow?.webContents
    let teachingWatch: { cancel: () => void } | null = null
    ipcMain.handle('controller-apps', async (event) => {
      if (!fromOurWindows(event)) return { ok: false, error: 'not from a Trilorah window' }
      if (!inspector) return { ok: false, error: process.platform === 'darwin' ? 'the app inspector is not built on this computer' : 'this computer has no app inspector' }
      const r = await inspector.run(['apps'])
      const ours = new Set([app.getName().toLowerCase(), 'electron', 'trilorah'])
      const apps = ((r.apps as Array<{ name: string; bundle?: string; exe?: string; pid: number }> | undefined) ?? [])
        .filter((a) => !ours.has(String(a.name).toLowerCase()))
        .map((a) => ({ name: a.name, id: a.bundle || a.exe || String(a.pid), pid: a.pid }))
      return { ok: r.ok, apps, platform: process.platform === 'win32' ? 'windows' : 'macos', error: r.error }
    })
    ipcMain.handle('controller-check', async (event) => {
      if (!fromOurWindows(event) || !inspector) return { ok: false, trusted: false }
      // Asks macOS once, the first time; after that it just answers.
      return inspector.run(['check', '--prompt'])
    })
    ipcMain.handle('controller-watch', async (event, pid: number, clicks: number, seconds: number) => {
      if (!fromOurWindows(event) || !inspectorBinary) return { ok: false, recorded: [] }
      teachingWatch?.cancel()
      const w = watchClicks(
        inspectorBinary,
        Number(pid),
        Math.min(12, Math.max(1, Number(clicks) || 1)),
        Math.min(600, Math.max(5, Number(seconds) || 120)),
        // Each click as it lands, so the panel can show the trail growing.
        (record, count) => { try { event.sender.send('controller-watch-click', { record, count }) } catch { /* window gone */ } }
      )
      teachingWatch = w
      const outcome = await w.done
      if (teachingWatch === w) teachingWatch = null
      return { ok: outcome.recorded.length > 0, recorded: outcome.recorded, error: outcome.error, cancelled: !!outcome.cancelled }
    })
    ipcMain.on('controller-watch-cancel', (event) => {
      if (event.sender !== mainWindow?.webContents && event.sender !== consoleWindow?.webContents) return
      teachingWatch?.cancel()
      teachingWatch = null
    })
    ipcMain.handle('controller-recipes', (event) => {
      if (!fromOurWindows(event)) return { recipes: [] }
      // What the revisit panel lists: every recipe this platform can use, with
      // enough of each to re-teach one ability without re-asking the rest.
      return {
        recipes: loadRecipes({ shippedDir, taughtDir }).map((r) => ({
          id: r.id, name: r.recipe.app.name, source: r.source,
          abilities: Object.keys(r.recipe.abilities), taughtAt: r.recipe.taught.at, recipe: r.recipe,
        })),
      }
    })
    ipcMain.handle('controller-save-recipe', async (event, raw: unknown) => {
      if (!fromOurWindows(event)) return { ok: false, error: 'not from a Trilorah window' }
      const recipe = parseRecipe(raw)
      if (!recipe) return { ok: false, error: 'that is not a complete recipe' }
      fs.mkdirSync(taughtDir, { recursive: true })
      const file = path.join(taughtDir, `${recipe.app.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`)
      fs.writeFileSync(file, JSON.stringify(recipe, null, 2))
      const report = inspector ? await verifyRecipe(recipe, inspector) : { ok: false, checked: 0, broken: [] }
      return { ok: true, file, verified: report.ok, broken: report.broken.map((b) => ({ ability: b.ability, label: b.label, problem: b.problem })) }
    })
    /*
     * A detection stages in Trilorah's own preview; when the screen is pointed
     * at another app, that app must be told too, or the operator's go-live
     * finds nothing staged there (seen at the first EasyWorship rehearsal,
     * 2026-11-27). The words go to the target's own search; nothing goes live.
     * Guarded against the loop an API host would make by staging back here.
     */
    let forwardingPreview = false
    const referenceWords = (v: ControlVerse) =>
      v.chapter ? `${v.book} ${v.chapter}:${v.verse}${v.endVerse && v.endVerse !== v.verse ? `-${v.endVerse}` : ''}` : v.book
    const forwardPreviewToTarget = (verse: ControlVerse | null, heard: { source?: string; operator?: boolean; stepped?: boolean } | null) => {
      if (!verse || forwardingPreview) return
      if (!appTargeted()) return
      // The operator's own staging (typed, a card pressed) was deliberate: it goes through.
      // A spoken reference goes through while follow is on. A quote, a named passage, a
      // story, or the session stepping by itself never does ahead of the take.
      const deliberate = heard?.operator === true
      const spoken = !heard?.source && !heard?.operator && !heard?.stepped
      if (!deliberate && !(followTarget && spoken)) return
      const there = targetHost.preview()
      if (samePassage(there, verse)) return
      forwardingPreview = true
      try { targetHost.stageScripture(referenceWords(verse), verse.version || undefined) } finally { forwardingPreview = false }
    }
    // The engine's own announcements, in the control stream too.
    setEmitterTap((channel, payload) => {
      if (channel === 'on-transcript-line') { hearLine(payload); dispatcher.event('transcript', payload) }
      else if (channel === 'on-verse-preview') { const verse = asVerse(payload); forwardPreviewToTarget(verse, payload as { source?: string; operator?: boolean; stepped?: boolean } | null); dispatcher.event('preview', verse) }
      else if (channel === 'on-verse-detected') dispatcher.event('live', asVerse(payload))
      else if (channel === 'on-verse-auto-dismiss') dispatcher.event('cleared', null)
      else if (channel === 'on-asr-status') dispatcher.event('asr', payload)
    })
    ipcMain.handle('control-command', async (event, command, revision?: string) => {
      if (event.sender === mainWindow?.webContents) return dispatcher.execute(command, 'console')
      if (event.sender !== consoleWindow?.webContents) return { ok: false, op: 'op_denied', error: 'only the operator window may command', snapshot: dispatcher.snapshot() }
      // A manually selected passage, slide or song can differ from the last
      // speech-engine catch. Only share the mounted desk with its own popup.
      const localState = () => ({
        desk: appTargeted() ? undefined : consoleDesk,
        consoleInput: isListening ? listeningDevice : String(getSetting('micDeviceLabel') || ''),
        canRestore: appTargeted() || (consoleDesk?.canUndo ?? !!displaced),
      })
      const snapshot = () => ({ ...dispatcher.snapshot(), ...localState() })
      const parsed = parseControlCommand(command)
      if (parsed) {
        try {
          const request = deskRequest(parsed, appTargeted() ? undefined : consoleDesk, revision)
          if (request) {
            await mobileBridge.request(request.command, request.args)
            return { ok: true, op: 'desk', snapshot: snapshot() }
          }
        } catch (error) {
          return { ok: false, op: 'desk', error: error instanceof Error ? error.message : 'The desktop did not respond.', snapshot: snapshot() }
        }
      }
      const result = dispatcher.execute(command, 'console')
      return { ...result, snapshot: { ...result.snapshot, ...localState() } }
    })
    startControlServer({ dir: app.getPath('userData'), dispatcher, log: (line) => console.log(line) })
      .then((server) => { controlServer = server })
      .catch((e) => console.warn('control socket not started:', e?.message ?? e))
  }

  if (getSetting('remoteControlEnabled') && pairing) {
    const toRenderer = (command: string, value?: unknown) =>
      mainWindow?.webContents.send('on-external-command', value === undefined ? { command } : { command, value })
    /*
     * The paired remote (phone page, Stream Deck, Companion) speaks the same
     * dispatcher as the CLI and the console; a press that did nothing comes
     * back as a 'failed' ack with the reason instead of a polite lie. Only
     * alerts, modes and dismissPending keep their own paths — the command
     * set does not carry them yet.
     */
    const viaControl = (command: ControlCommand) => () => {
      const result = controlDispatcher!.execute(command, 'remote')
      return result.ok ? { ok: true } : { ok: false, error: result.error }
    }
    const remoteHandlers: RemoteHandlers = {
      startListening: viaControl({ kind: 'listen.start' }),
      stopListening: viaControl({ kind: 'listen.stop' }),
      clearScreen: viaControl({ kind: 'live.clear' }),
      // One-button remotes: pressing BLACK / LOGO again restores the screen.
      blackScreen: viaControl({ kind: 'screen.toggle', state: 'black' }),
      showLogo: viaControl({ kind: 'screen.toggle', state: 'logo' }),
      showAlert: (text, opts) => {
        const target = opts.target as AlertTarget | undefined
        const seconds = opts.durationSec === null ? null : opts.durationSec ?? getSetting('alertDefaultSeconds')
        // A Stream Deck button carries a template too, so fill it the same way.
        alerts.show(fillTokens(text, tokenContext()), { target, durationSec: seconds })
      },
      dismissAlert: () => alerts.dismiss(),
      pushPreview: viaControl({ kind: 'live.take' }),
      approvePending: viaControl({ kind: 'live.take' }),
      dismissPending: () => {
        dismissLiveVerse()
        intentEngine.onDisplayCleared()
        toRenderer('dismiss-pending')
      },
      nextVerse: viaControl({ kind: 'live.next' }),
      previousVerse: viaControl({ kind: 'live.previous' }),
      setAutoMode: (enabled) => {
        const pid = activePreacherId()
        if (!enabled && pid && ledger) ledger.setAutoModeEnabled(pid, false)
        broadcastState()
      },
      typeReference: (ref) => {
        const result = controlDispatcher!.execute({ kind: 'scripture.stage', reference: ref }, 'remote')
        if (result.ok) emitTranscript(ref)
        return result.ok ? { ok: true } : { ok: false, error: result.error }
      },
      setMode: (mode) => toRenderer('set-mode', mode),
      getState: () => remoteState()
    }
    startWebSocketServer(remoteHandlers, pairing, 8081)
  }

  // Named references for Trilorah Stage Timer apps on this network.
  if (getSetting('stageLinkEnabled')) startStageLink(() => String(getSetting('churchName') ?? ''))

  initCloudSync()
  console.log('🚀 AI Preacher Assistant ready')
  console.log("💡 Click 'Start' to begin voice recognition")
  console.log(`🎤 Speech: ${speechSummary()}`)
  warmSpeech()
  if (process.env.DEEPGRAM_API_KEY) {
    console.log('☁️ Deepgram cloud speech available with the local key — optional, under Settings → Audio & speech')
  } else if (gateConfigured()) {
    console.log('☁️ Deepgram cloud speech available through the service gate — optional, under Settings → Audio & speech')
  } else {
    console.log('☁️ No Deepgram access — cloud speech unavailable; offline speech is unaffected')
  }
})

app.on('window-all-closed', () => {
  if (process.env.DESIGN_MODE !== '1') {
    stopASR()
    disconnectML()
    stopWebSocketServer()
  }
  if (process.platform !== 'darwin' && !tray) {
    app.quit()
  }
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    if (process.env.DESIGN_MODE === '1') {
      createDesignWindow()
    } else if (getSetting('senderMode')) {
      createSenderWindow()
    } else {
      createWindow()
      if (process.env.SANDBOX === '1') createDesignWindow()
      if (process.env.SKIN === '1') createSkinWindow()
    }
  }
})

app.on('before-quit', () => {
  quitting = true
  // The inspector is a child PowerShell; Windows would leave it running after us.
  inspectorToStop?.stop?.()
  inspectorToStop = null
  closeNetworkSound()
  stopStageLink()
  mobileServer?.stop()
  void controlServer?.close().catch(() => undefined)
  controlServer = null
  alerts.dispose()
  timers.dispose()
  if (process.env.DESIGN_MODE === '1') return
  if (serviceAgent) {
    postServiceSummary.importEvents(serviceAgent.getServiceLog())
    postServiceSummary.save().catch(() => {
    })
  }
  stopASR()
  disconnectML()
  stopWebSocketServer()
})
