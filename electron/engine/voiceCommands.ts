/**
 * Natural voice commands spoken by the preacher — no wake word, no syntax.
 * The engine listens for phrases that already occur in real preaching:
 *
 *   "…in the King James Version"        → switch displayed translation
 *   "I said verse thirty-four"          → correct the displayed verse
 *   "not verse twenty-four, thirty-four"→ correct the displayed verse
 *   "let us pray" … "amen"              → suppress displays during prayer
 *   "take that down" / "leave it up"    → display control
 *   "next verse" / "the verse before"   → navigation
 *
 * EVERY phrase is configuration, not code: built-in defaults + the active
 * language pack + the user's voice-commands.json are unioned into the
 * CommandPhraseConfig this engine runs on (see commandConfig.ts).
 *
 * Corrections are HIGH-PRIORITY interrupts: they bypass the session's
 * command debounce and verse lockout (a correction usually arrives seconds
 * after the wrong verse went up — exactly when lockouts would eat it).
 * Every correction is also a free training sample for the correction ledger.
 */

import type { VoiceCommandEvent } from '../../shared/types'
import { longestCommandPhrase } from '../../shared/voiceCommandText'
import { normalizeWords } from './referenceResolver'
import { parseSpokenNumber } from './referenceResolver'
import { DEFAULT_COMMANDS, LIVE_NAV_WORDS, type CommandPhraseConfig } from './commandConfig'

export interface DisplayedRef {
  book: string
  chapter: number
  verse: number
  displayedAt: number
}

export type SpokenNumberParser = (
  words: string[],
  i: number
) => { value: number; consumed: number } | null

export interface VoiceCommandCallbacks {
  /** The verse currently (or very recently) on screen, if any. */
  getDisplayedRef: () => DisplayedRef | null
  hasLiveReading?: () => boolean
  /** Which translations exist in bible.db (upper-case codes). */
  getAvailableVersions: () => string[]
  onVersionSwitch: (version: string) => void
  onVerseCorrection: (verse: number) => void
  onChapterCorrection: (chapter: number) => void
  onDismiss: () => void
  onHold: () => void
  onNavigate: (direction: 'next' | 'previous') => void
  onPrayerChange: (inPrayer: boolean) => void
  /** Every recognized command, for logging/UI/ledger. */
  onCommand: (event: VoiceCommandEvent) => void
}

export interface VoiceCommandOptions {
  config?: CommandPhraseConfig
  /** Language-aware number parser (defaults to the English one). */
  numberParser?: SpokenNumberParser
  /** Chinese etc.: match phrases without word boundaries. */
  substringMode?: boolean
  now?: () => number
  /**
   * Per-preacher veto: utterances the operator marked "never treat as a
   * command" (see preachers/commandLog.ts). When it returns true the chunk
   * is left alone entirely.
   */
  isSuppressed?: (utterance: string) => boolean
}

/** How long after a verse leaves the screen its context still counts. */
const CONTEXT_WINDOW_MS = 60_000
const COMMAND_DEDUP_MS = 3000
type Direction = keyof typeof LIVE_NAV_WORDS
type RequestKind = 'navNext' | 'navPrevious' | 'hold' | 'dismiss'

// English defaults must form an instruction, not just occur in a sentence.
// Keep the church's own phrases and language packs outside this grammar.
function requestPhrases(config: CommandPhraseConfig, kind: RequestKind) {
  const phrases = config[kind]
  const defaults = DEFAULT_COMMANDS[kind]
  return {
    english: phrases.filter(p => defaults.includes(p))
      .map(p => normalizeWords(p).join(' ')).sort((a, b) => b.length - a.length),
    other: phrases.filter(p => !defaults.includes(p) && !Object.values(LIVE_NAV_WORDS).some(w => w === p))
  }
}

const COURTESY = /^(?:(?:please|kindly|okay|ok|now|and|media team|media) )+/
const REQUEST = /^(?:(?:can|could|would) (?:you|we) |let(?:s| s| us) )?(?:please )?/
const ACTION = /^(?:go to|move to|look at|show(?: me| us)?|give (?:me|us)|put up|bring up|project|read(?! on )|go back to) /
const DISPLAY = /^(?:you can )?(?:just )?/
const DISPLAY_DURATION = /^(?:(?:right )?there |on (?:the )?screen )?(?:for (?:a (?:moment|second|minute|while)|a few (?:seconds|minutes)) )?/
const END_REQUEST = /^(?:(?:please|now|sir|thank you|for me|for us|quickly) )*$/

function directRequest(sentence: string, phrases: string[], display: boolean): boolean {
  let rest = sentence + ' '
  // "Next verse, please, next verse" is still one instruction.
  while (rest) {
    rest = rest.replace(COURTESY, '').replace(REQUEST, '').replace(display ? DISPLAY : ACTION, '')
    const match = phrases.find(p => rest.startsWith(p + ' '))
    if (!match) return false
    rest = rest.slice(match.length + 1)
    if (display) rest = rest.replace(DISPLAY_DURATION, '')
    if (END_REQUEST.test(rest)) return true
  }
  return false
}

function liveShortcut(words: string[]): Direction | undefined {
  const request = words.filter(word => word !== 'please')
  if (!request.length) return undefined
  return Object.values(LIVE_NAV_WORDS).find(direction => request.every(word => word === direction))
}

export class VoiceCommandEngine {
  private cb: VoiceCommandCallbacks
  private now: () => number
  private config: CommandPhraseConfig
  private parseNum: SpokenNumberParser
  private substringMode: boolean
  private isSuppressed: (utterance: string) => boolean
  private inPrayer = false
  private navigatedDuringPartial = false
  private lastNavigation?: { direction: Direction; at: number }
  private requests: Record<RequestKind, ReturnType<typeof requestPhrases>>
  private lastFired: Record<string, number> = {}

  constructor(cb: VoiceCommandCallbacks, opts: VoiceCommandOptions = {}) {
    this.cb = cb
    this.now = opts.now ?? Date.now
    this.config = opts.config ?? DEFAULT_COMMANDS
    this.requests = {
      navNext: requestPhrases(this.config, 'navNext'),
      navPrevious: requestPhrases(this.config, 'navPrevious'),
      hold: requestPhrases(this.config, 'hold'),
      dismiss: requestPhrases(this.config, 'dismiss')
    }
    this.parseNum = opts.numberParser ?? parseSpokenNumber
    this.substringMode = opts.substringMode ?? false
    this.isSuppressed = opts.isSuppressed ?? (() => false)
  }

  isInPrayer(): boolean {
    return this.inPrayer
  }

  /** Case/punctuation-insensitive phrase containment. */
  private hasPhrase(padded: string, raw: string, phrase: string): boolean {
    if (this.substringMode && raw.includes(phrase)) return true
    const p = ' ' + normalizeWords(phrase).join(' ') + ' '
    return padded.includes(p)
  }

  private hasAny(padded: string, raw: string, phrases: string[]): boolean {
    return phrases.some((p) => this.hasPhrase(padded, raw, p))
  }

  private requested(kind: RequestKind, padded: string, raw: string): boolean {
    const { english, other } = this.requests[kind]
    if (this.hasAny(padded, raw, other)) return true
    if (!english.some(p => padded.includes(' ' + p + ' '))) return false
    // A recogniser can deliver the end of the sermon sentence and the
    // request together, as in "Amen. Next verse please."
    const last = raw.trim().replace(/[.?!]+$/, '').split(/[.?!]\s+/).at(-1)!
    return directRequest(normalizeWords(last).join(' '), english, kind === 'hold' || kind === 'dismiss')
  }

  resetUtterance(): void {
    this.navigatedDuringPartial = false
    this.lastNavigation = undefined
    this.lastFired = {}
  }

  /** Partials and finals share one navigation latch and one debounce. */
  process(text: string, isFinal = true): boolean {
    const words = normalizeWords(text)
    const padded = ' ' + words.join(' ') + ' '
    const raw = text.toLowerCase()
    const now = this.now()
    const c = this.config

    const alreadyMoved = this.navigatedDuringPartial
    if (isFinal) this.navigatedDuringPartial = false
    if (alreadyMoved && !isFinal) return true
    if (alreadyMoved && (liveShortcut(words) || this.requested('navNext', padded, raw) || this.requested('navPrevious', padded, raw))) {
      // Moonshine may commit the command seconds after its first draft.
      // Cover a second utterance immediately after that delayed commit.
      // A new reference or hold following it still gets processed below.
      if (this.lastNavigation) this.lastNavigation.at = now
      return true
    }
    if (!isFinal) {
      // A partial such as "what is the next" can grow into ordinary
      // preaching. Only act early on a direct, complete verse instruction.
      if (!/^(?:(?:now|okay|please) )*(?:(?:go to|read) (?:the )?)?(next|previous) verse(?: (?:please )?\1 verse)*(?: please)?$/.test(words.join(' '))) return false
      if (this.isSuppressed(text)) return false
      const ref = this.cb.getDisplayedRef()
      if (!(ref && now - ref.displayedAt < CONTEXT_WINDOW_MS) && !this.cb.hasLiveReading?.()) return false
      this.navigatedDuringPartial = this.navigate(text, padded, raw, now)
      return this.navigatedDuringPartial
    }

    if (this.isSuppressed(text)) return false
    // ---- prayer mode ----
    if (!this.inPrayer && this.hasAny(padded, raw, c.prayerStart)) {
      this.inPrayer = true
      this.fire({ kind: 'prayer-start', utterance: text, ts: now })
      this.cb.onPrayerChange(true)
      return true
    }
    if (this.inPrayer && this.hasAny(padded, raw, c.prayerEnd)) {
      this.inPrayer = false
      this.fire({ kind: 'prayer-end', utterance: text, ts: now })
      this.cb.onPrayerChange(false)
      return true
    }

    // ---- version switch ("…in the King James Version") ----
    // Context guard: only while a verse is (or was recently) displayed —
    // "King James" in a history anecdote with nothing on screen does nothing.
    const displayed = this.cb.getDisplayedRef()
    const live = !!this.cb.hasLiveReading?.()
    const hasContext = displayed !== null && (now - displayed.displayedAt < CONTEXT_WINDOW_MS || live)
    if (hasContext) {
      for (const { phrases, code } of c.versionPhrases) {
        if (this.hasAny(padded, raw, phrases)) {
          if (this.dedup('version:' + code, now)) return true
          const available = this.cb.getAvailableVersions()
          if (!available.includes(code)) {
            console.log(`🗣️ Version "${code}" requested but not installed (have: ${available.join(', ')})`)
            this.fire({ kind: 'version-switch', utterance: text, value: `${code} (not installed)`, ts: now })
            return false
          }
          console.log(`🗣️ Voice command: switch translation → ${code}`)
          this.fire({ kind: 'version-switch', utterance: text, value: code, ts: now })
          this.cb.onVersionSwitch(code)
          return true
        }
      }
    }

    // ---- corrections (bypass lockouts downstream) ----
    if (hasContext) {
      const verseWordSet = new Set(c.verseWords)
      const chapterWordSet = new Set(c.chapterWords)

      // "<trigger> [verse] N" — token-parsed, language-aware numbers.
      const trig = this.findTrigger(words, c.iSaidTriggers)
      if (trig !== null) {
        let i = trig.end
        // "i said chapter five"
        if (chapterWordSet.has(words[i])) {
          const n = this.parseNum(words, i + 1)
          if (n && n.value !== displayed!.chapter) {
            if (this.dedup('correct-ch:' + n.value, now)) return true
            this.fire({ kind: 'correction-chapter', utterance: text, phrase: words.slice(trig.start, i + 1 + n.consumed).join(' '), value: n.value, ts: now })
            this.cb.onChapterCorrection(n.value)
            return true
          }
        }
        if (verseWordSet.has(words[i])) i++
        const n = this.parseNum(words, i)
        if (n && n.value !== displayed!.verse) {
          if (this.dedup('correct:' + n.value, now)) return true
          console.log(`🗣️ Correction: "${text.trim()}" → verse ${n.value}`)
          this.fire({ kind: 'correction-verse', utterance: text, phrase: words.slice(trig.start, i + n.consumed).join(' '), value: n.value, ts: now })
          this.cb.onVerseCorrection(n.value)
          return true
        }
      }

      // "not verse twenty four, verse thirty four" / "not twenty four, thirty four"
      // Token-parsed (not regex) — number words contain spaces, and a lazy
      // regex splits "twenty four verse thirty four" at the wrong seam.
      {
        const notIdx = words.indexOf('not')
        if (notIdx >= 0) {
          let i = notIdx + 1
          if (verseWordSet.has(words[i])) i++
          const first = this.parseNum(words, i)
          if (first) {
            let j = i + first.consumed
            if (words[j] === 'but') j++
            if (verseWordSet.has(words[j])) j++
            const second = this.parseNum(words, j)
            if (
              second &&
              j + second.consumed >= words.length && // correction ends the utterance
              second.value !== displayed!.verse
            ) {
              if (this.dedup('correct:' + second.value, now)) return true
              console.log(`🗣️ Correction: not ${first.value}, ${second.value}`)
              this.fire({ kind: 'correction-verse', utterance: text, phrase: words.slice(notIdx, j + second.consumed).join(' '), value: second.value, ts: now })
              this.cb.onVerseCorrection(second.value)
              return true
            }
          }
        }
      }
    }

    // A manual reading can be live before the first recognised reference.
    if (hasContext || live) {
      if (this.requested('dismiss', padded, raw)) {
        if (this.dedup('dismiss', now)) return true
        this.fire({ kind: 'display-dismiss', utterance: text, ts: now })
        this.cb.onDismiss()
        return true
      }
      if (this.requested('hold', padded, raw)) {
        if (this.dedup('hold', now)) return true
        this.fire({ kind: 'display-hold', utterance: text, ts: now })
        this.cb.onHold()
        return true
      }
    }
    return (hasContext || live) && this.navigate(text, padded, raw, now, live ? liveShortcut(words) : undefined)
  }

  private navigate(text: string, padded: string, raw: string, now: number, shortcut?: Direction): boolean {
    if (this.inPrayer) return false
    const next = shortcut === 'next' || this.requested('navNext', padded, raw)
    const previous = shortcut === 'previous' || this.requested('navPrevious', padded, raw)
    if (next === previous) return false
    const direction = next ? 'next' : 'previous'
    // A burst counts once even when it straddles the three-second boundary.
    // An intentional reversal still works immediately.
    const last = this.lastNavigation
    this.lastNavigation = { direction, at: now }
    if (last?.direction === direction && now - last.at < COMMAND_DEDUP_MS) return true
    delete this.lastFired.hold
    this.fire({ kind: next ? 'navigate-next' : 'navigate-previous', utterance: text, ts: now,
      phrase: shortcut })
    this.cb.onNavigate(direction)
    return true
  }

  /** Token span of the first matching correction trigger. */
  private findTrigger(words: string[], triggers: string[]): { start: number; end: number } | null {
    for (const trigger of triggers) {
      const tw = normalizeWords(trigger)
      if (tw.length === 0) continue
      outer: for (let i = 0; i + tw.length <= words.length; i++) {
        for (let k = 0; k < tw.length; k++) {
          if (words[i + k] !== tw[k]) continue outer
        }
        return { start: i, end: i + tw.length }
      }
    }
    return null
  }

  private dedup(key: string, now: number): boolean {
    const last = this.lastFired[key]
    if (last !== undefined && now - last < COMMAND_DEDUP_MS) return true
    this.lastFired[key] = now
    return false
  }

  private fire(event: VoiceCommandEvent): void {
    if (!event.phrase) {
      const c = this.config
      const phrases = event.kind === 'version-switch'
        ? c.versionPhrases.find((version) => version.code === String(event.value).split(' ')[0])?.phrases
        : ({ 'prayer-start': c.prayerStart, 'prayer-end': c.prayerEnd,
            'display-dismiss': c.dismiss, 'display-hold': c.hold,
            'navigate-next': c.navNext, 'navigate-previous': c.navPrevious } as Partial<Record<VoiceCommandEvent['kind'], string[]>>)[event.kind]
      if (phrases) event.phrase = longestCommandPhrase(event.utterance, phrases, this.substringMode)
    }
    this.cb.onCommand(event)
  }
}
