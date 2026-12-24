/**
 * Spoken scripture-reference resolver — in-process TypeScript rewrite of the
 * lost Python ml/ WebSocket resolver, now MULTILINGUAL.
 *
 * Responsibilities (per the original spec):
 *  - state machine that buffers spoken numbers across ASR chunks
 *    ("John ... three ... sixteen")
 *  - alias resolution ("first corinthians", "1st cor", "psalm")
 *  - normalization of ordinals, number words, and filler
 *  - book-name stripping before number extraction
 *    (prevents "1 John 3:16" from reading the "1" as a chapter)
 *
 * Language packs (electron/engine/lang/) extend every table with native
 * book names, number words, and chapter/verse keywords — English always
 * stays active underneath so bilingual preachers can code-switch.
 * Chinese uses a dedicated substring path (no word boundaries).
 *
 * It exposes the exact surface main.ts used for the Python client
 * (connectML / sendTranscript / disconnectML) so the fan-out wiring is
 * unchanged — it just no longer needs a Python runtime.
 */

import { bookIdMap } from '../data/books'
import { VerseOrder } from './verseOrder'
import type { BookCue, ChapterCue } from '../asr/bookCues'
import type { VerseNumber } from '../asr/verseNumbers'
import { CHAPTER_COUNTS } from '../../shared/chapterCounts'
import { EN_NUMBER_WORDS, parseNumberWithTable, parseSpokenNumber } from '../../shared/spokenNumbers'
export { parseSpokenNumber } from '../../shared/spokenNumbers'
import { chineseNumberValue, type LanguagePack } from './lang'

export interface ResolvedReference {
  type: 'verse'
  book: string
  chapter: number | null
  verse: number | null
  endVerse?: number | null
  rangeEnd?: number | null
  confidence: number
  source: 'resolver'
  explicitBook?: boolean
  /** Missing ordinal: the operator chooses the numbered book. */
  alternateBooks?: string[]
}

type VerseCallback = (data: ResolvedReference) => void

/** Gate consulted before emitting a bare book mention (no numbers).
 *  Lets the intent engine suppress narrative mentions ("Paul wrote to the
 *  Romans…") while still allowing explicit references through. */
export type BareBookGate = () => boolean

/* ------------------------------------------------------------------ */
/* English number tables (base layer for every language)               */
/* ------------------------------------------------------------------ */



const ORDINALS: Record<string, number> = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7,
  eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12
}

/** Language-aware parser factory (English base + pack words/connectors). */
export function makePackNumberParser(
  pack: LanguagePack | null
): (words: string[], i: number) => { value: number; consumed: number } | null {
  if (!pack) return parseSpokenNumber
  const table = { ...EN_NUMBER_WORDS, ...pack.numberWords }
  const connectors = new Set(['and', ...pack.numberConnectors])
  const compounds = [...pack.numberCompounds].sort((a, b) => b.length - a.length)
  return (words, i) => {
    // The voice-command engine hands us raw normalized words — merge the
    // pack's number compounds locally before parsing.
    const merged = mergeCompounds(words, compounds)
    // Re-locate index i after merging (compounds only ever shrink AFTER i
    // when they start at/after i; conservative approach: if lengths differ,
    // parse on the merged array at the recomputed position).
    if (merged.length === words.length) {
      return parseNumberWithTable(words, i, table, connectors)
    }
    let pos = 0
    let consumedRaw = 0
    for (const token of merged) {
      const span = token.length > 0 ? countSpan(words, consumedRaw, token, compounds) : 1
      if (consumedRaw >= i) break
      consumedRaw += span
      pos++
    }
    const result = parseNumberWithTable(merged, pos, table, connectors)
    if (!result) return null
    // Map consumed merged-tokens back to raw-word count.
    let rawCount = 0
    let scan = i
    for (let k = 0; k < result.consumed; k++) {
      const span = countSpan(words, scan, merged[pos + k], compounds)
      rawCount += span
      scan += span
    }
    return { value: result.value, consumed: rawCount }
  }
}

/** How many raw words the (possibly merged) token spans at position `at`. */
function countSpan(
  words: string[],
  at: number,
  token: string,
  compounds: string[][]
): number {
  for (const seq of compounds) {
    if (seq.join('') === token) {
      let ok = true
      for (let k = 0; k < seq.length; k++) {
        if (words[at + k] !== seq[k]) {
          ok = false
          break
        }
      }
      if (ok) return seq.length
    }
  }
  return 1
}

/** Parse a single free-standing token that might be a number ("34", "thirty"). */
export function parseNumberToken(text: string): number | null {
  const words = normalizeWords(text)
  if (words.length === 0) return null
  const parsed = parseSpokenNumber(words, 0)
  if (parsed && parsed.consumed === words.length) return parsed.value
  return null
}

/* ------------------------------------------------------------------ */
/* English book alias table (base layer)                               */
/* ------------------------------------------------------------------ */

const NUMBER_PREFIX: Record<string, string> = {
  '1': '1', '1st': '1', first: '1', one: '1', i: '1',
  '2': '2', '2nd': '2', second: '2', two: '2', ii: '2',
  '3': '3', '3rd': '3', third: '3', three: '3', iii: '3'
}

/** Extra spoken forms per canonical book (beyond the name itself). */
const EXTRA_ALIASES: Record<string, string[]> = {
  Genesis: ['gen'],
  Exodus: ['exo', 'ex'],
  Leviticus: ['lev'],
  Numbers: ['num'],
  Deuteronomy: ['deut', 'deuteronomies'],
  Joshua: ['josh'],
  Judges: ['judg'],
  '1 Samuel': ['1 sam', 'first samuel'],
  '2 Samuel': ['2 sam', 'second samuel'],
  Psalms: ['psalm', 'the psalms', 'psa'],
  Proverbs: ['prov', 'the proverbs'],
  Ecclesiastes: ['ecc', 'ecclesiastics'],
  'Song of Solomon': ['song of songs', 'songs of solomon'],
  Isaiah: ['isa'],
  Jeremiah: ['jer'],
  Lamentations: ['lam'],
  Ezekiel: ['ezek'],
  Matthew: ['matt', 'mathew'],
  John: ['the gospel of john'],
  Acts: ['the acts', 'acts of the apostles', 'the book of acts'],
  Romans: ['rom'],
  '1 Corinthians': ['1 cor', 'first corinthians'],
  '2 Corinthians': ['2 cor', 'second corinthians'],
  Galatians: ['gal'],
  Ephesians: ['eph'],
  Philippians: ['phil', 'philippians'],
  Colossians: ['col'],
  '1 Thessalonians': ['1 thess', 'first thessalonians'],
  '2 Thessalonians': ['2 thess', 'second thessalonians'],
  '1 Timothy': ['1 tim', 'first timothy'],
  '2 Timothy': ['2 tim', 'second timothy'],
  Hebrews: ['heb'],
  '1 Peter': ['1 pet', 'first peter'],
  '2 Peter': ['2 pet', 'second peter'],
  '1 John': ['first john'],
  '2 John': ['second john'],
  '3 John': ['third john'],
  Revelation: ['revelations', 'the revelation', 'rev']
}

interface BookAlias {
  /** normalized alias words, longest first at match time */
  words: string[]
  canonical: string
}

function buildAliasTable(pack: LanguagePack | null): BookAlias[] {
  const aliases: BookAlias[] = []
  const add = (alias: string, canonical: string) => {
    const words = normalizeWords(alias)
    if (words.length > 0) aliases.push({ words, canonical })
  }

  for (const canonical of Object.keys(bookIdMap)) {
    const numbered = canonical.match(/^([123]) (.+)$/)
    if (numbered) {
      const [, digit, stem] = numbered
      for (const [spoken, mapped] of Object.entries(NUMBER_PREFIX)) {
        if (mapped === digit) add(`${spoken} ${stem}`, canonical)
      }
      // "the book of second samuel" style
      add(`the book of ${digit} ${stem}`, canonical)
    } else {
      add(canonical, canonical)
      add(`the book of ${canonical}`, canonical)
    }
    for (const extra of EXTRA_ALIASES[canonical] ?? []) {
      add(extra, canonical)
    }
  }

  // A missing ordinal is a question, never an assumed first book.
  for (const stem of ['Samuel', 'Kings', 'Chronicles', 'Corinthians', 'Thessalonians', 'Timothy']) add(stem, stem)

  // Language pack aliases layer on top of English (code-switch friendly).
  if (pack && pack.matchMode === 'words') {
    for (const [canonical, list] of Object.entries(pack.bookAliases)) {
      for (const alias of list) add(alias, canonical)
    }
  }

  // Longest alias first so "1 john" wins over "john", "song of songs" over "song"
  aliases.sort((a, b) => b.words.length - a.words.length)
  return aliases
}

/* ------------------------------------------------------------------ */
/* Normalization                                                       */
/* ------------------------------------------------------------------ */

/** Fold Latin diacritics only (é→e) — leaves Devanagari/CJK untouched. */
function foldLatin(text: string): string {
  return text.replace(/[À-ÖØ-öø-ž]/g, (ch) =>
    ch.normalize('NFD').replace(/[̀-ͯ]/g, '')
  )
}

/** Lowercase, fold Latin diacritics, expand "3:16" → "3 16", strip
 *  punctuation (Unicode-aware — keeps letters, digits, AND combining
 *  marks: Devanagari vowel signs are \p{M}, stripping them would mangle
 *  Hindi; Latin accents were already folded away above). */
export function normalizeWords(text: string): string[] {
  return foldLatin(text.toLowerCase())
    .replace(/(\d+)[:：](\d+)/g, '$1 $2')
    .replace(/(\d)\s*[-–—]\s*(?=\d)/g, '$1 to ')
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 0)
}

/** Merge multi-word number compounds into joined atomic tokens
 *  (French "quatre vingt dix neuf" → "quatrevingtdixneuf"). */
function mergeCompounds(words: string[], compounds: string[][]): string[] {
  if (compounds.length === 0) return words
  const out: string[] = []
  let i = 0
  while (i < words.length) {
    let merged = false
    for (const seq of compounds) {
      if (seq.length > 1 && i + seq.length <= words.length) {
        let ok = true
        for (let k = 0; k < seq.length; k++) {
          if (words[i + k] !== seq[k]) {
            ok = false
            break
          }
        }
        if (ok) {
          out.push(seq.join(''))
          i += seq.length
          merged = true
          break
        }
      }
    }
    if (!merged) {
      out.push(words[i])
      i++
    }
  }
  return out
}

interface BookMatch {
  canonical: string
  start: number
  end: number // exclusive
}

/* ------------------------------------------------------------------ */
/* The resolver state machine                                          */
/* ------------------------------------------------------------------ */

const PENDING_TTL_MS = 90_000
const HYPOTHESIS_TTL_MS = 8_000
// A pause can end a recognizer segment in the middle of a range. Only
// the immediately following speech can extend a single verse.
type RangeStart = { book: string; chapter: number; verse: number }
type Reading = { book: string | null; chapter: number | null; currentVerse: number | null; isRange: boolean }
const RANGE_CONTINUATION_MS = 12_000
/** How long "chapter N" may still mean the last book named — a sermon point, not a sentence. */
const LAST_BOOK_TTL_MS = 15 * 60_000
const DEDUP_WINDOW_MS = 4000
// A number may arrive while the main recognizer is still transcribing
// the previous utterance. Cover the audio queue plus a normal revision.
const BOOK_AGREEMENT_MS = 1500
const NUMBER_REVISION_MS = 12_000
// A count after a person's name is common in service announcements.
const COUNT_NOUNS = new Set(['copy', 'copies', 'tickets', 'minutes', 'hours', 'days', 'weeks',
  'months', 'years', 'children', 'sons', 'daughters', 'chairs', 'dollars', 'pounds', 'naira'])
const EN_FILLER = ['uh', 'um', 'ah', 'the', 'now', 'so', 'okay', 'well']
type SplitChapter = { book: string; unit: number; at: number }
const SPLIT_TENS_UNITS = new Set(['four', 'six', 'seven', 'eight', 'nine'])
const SPLIT_TENS_ENDINGS = new Set(['ty', 'tee', 'tea', 'chief'])
const VERSE_INTRO = new Set(['i', 'm', 'am', 'we', 're', 'are', 'reading', 'read', 'from', 'and', 'now', 'look', 'looking', 'at', 'the'])

export interface ResolverOptions {
  /** Consulted before emitting a bare book mention. Default: allow. */
  bareBookGate?: BareBookGate
  /** Injectable clock for tests. */
  now?: () => number
  /** Active language pack (English base always stays on). */
  pack?: LanguagePack | null
  /** Check possible spoken number repairs against the open Bible. */
  verseExists?: (book: string, chapter: number, verse: number) => boolean
  verseTexts?: (book: string, chapter: number, verse: number) => string[]
}

export class SpokenReferenceResolver {
  private onDetection: VerseCallback
  private bareBookGate: BareBookGate
  private now: () => number

  private aliasTable: BookAlias[]
  private numberTable: Record<string, number>
  private compounds: string[][]
  private connectors: Set<string>
  private chapterWords: Set<string>
  private verseWords: Set<string>
  private rangeWords: Set<string>
  private fillers: Set<string>
  private substringPack: LanguagePack | null
  private substringAliases: Array<{ alias: string; canonical: string }> = []

  /*
   * The book the sermon is IN, as opposed to the book a sentence is in.
   *
   * pendingBook lives 90 seconds — long enough to join "Philippians chapter
   * four … verse six". But a preacher who read Exodus 4:7 and, a minute of
   * preaching later, says "let's go to chapter nine verse two" means Exodus
   * 9:2, and by then pendingBook is long gone: the chapter was discarded and
   * a bookless ":2" went out, which the session turned into Exodus 4:2.
   *
   * Only an EXPLICIT "chapter N" may borrow it. Bare numbers never do — that
   * is what the short window and the adjacency rule are for.
   */
  private lastBook: string | null = null
  private lastBookAt = 0
  private pendingBook: string | null = null
  private pendingChapter: number | null = null
  private pendingAt = 0
  /** True while nothing but fillers/connectors/keywords has been spoken since
   *  the pending book (or the last emitted reference). A bare number only
   *  attaches as chapter/verse while this holds — "Romans about three years
   *  later" must not become Romans 3, even though Romans is still pending
   *  for an explicit "chapter three" within the TTL. */
  private pendingAdjacent = false

  private lastEmitKey = ''
  private lastEmitAt = 0

  /** The reference parsed from the utterance currently in flight.
   *
   *  Deepgram sends cumulative partials, so "romans four twenty one" arrives as
   *  four separate re-parses and the third of them genuinely reads 4:20 — the
   *  words "twenty one" had not finished arriving. Emitting each parse as it
   *  came put 4:20 on the projector before 4:21, and 4:21 before 4:21-22.
   *
   *  A refinement cannot be recognised after the fact: the dedup below keys on
   *  the whole reference, so 4:20 and 4:21 are simply two different references.
   *  Hold an open number until isFinal or until non-reference words show
   *  that reading has moved past it. That boundary lets a complete reference
   *  reach preview while the preacher continues the sentence. */
  private heldEmit: (() => void) | null = null
  private heldNumber: number | null = null
  private heldAddress: string | null = null
  private bookCue: { key: string; at: number; cue: BookCue } | null = null
  private chapterCue: (ChapterCue & { at: number }) | null = null
  private introductionFragment: { prefix: string; at: number } | null = null
  private orphanChapter: { chapter: number; at: number; verse?: number } | null = null
  private numberCue: (VerseNumber & { at: number; waitingChapter?: string }) | null = null
  private audioReading: (RangeStart & { at: number }) | null = null
  private heldAt = 0
  // Each partial can replay a whole list. Remember each position so an
  // unchanged prefix doesn't re-stage older verses ahead of the new one.
  private earlyEmits: string[] = []
  private referenceIndex = 0
  private interimOpening: string[] = []
  private openingAddress: RangeStart | null = null
  private disputedBook: string | null = null
  private spokenZero: { book: string; unit: number } | null = null
  private draftName: string | null = null
  private interimNumber: { value: number; updates: number } | null = null
  private verseCue: 'none' | 'open' | 'lost' = 'none'
  private interimRange = ''
  private interimRangeAt = 0
  private heldRecovery: string | null = null
  private replacedOpening = false
  private namedChapterDraft = false
  private interimVerse = false
  private rangeStart: (RangeStart & { at: number }) | null = null
  private nextRangeStart: typeof this.rangeStart = null
  private splitChapter: SplitChapter | null = null
  private bookIntroduction: { book: string; at: number } | null = null
  private readonly verseOrder = new VerseOrder()
  private get adjacentBook() {
    return this.pendingAdjacent && !this.pendingChapter && this.now() - this.pendingAt < 4000
      ? this.pendingBook : null
  }
  get awaitingChapter() { return this.verseOrder.waiting || !!this.adjacentBook }
  private readonly verseExists: ResolverOptions['verseExists']
  private readonly verseTexts: ResolverOptions['verseTexts']

  /** Whether the chunk being walked right now was the recogniser's final. */
  private utteranceFinal = true
  private explicitBook = false
  private committedVerse = false
  private partialContext: {
    pendingBook: string | null
    pendingChapter: number | null
    pendingAt: number
    pendingAdjacent: boolean
  } | null = null

  constructor(onDetection: VerseCallback, opts: ResolverOptions = {}) {
    this.onDetection = onDetection
    this.bareBookGate = opts.bareBookGate ?? (() => true)
    this.verseExists = opts.verseExists
    this.verseTexts = opts.verseTexts
    this.now = opts.now ?? Date.now
    const pack = opts.pack ?? null

    this.aliasTable = buildAliasTable(pack)
    this.numberTable = { ...EN_NUMBER_WORDS, ...(pack?.numberWords ?? {}) }
    this.compounds = [...(pack?.numberCompounds ?? [])].sort(
      (a, b) => b.length - a.length
    )
    this.connectors = new Set(['and', ...(pack?.numberConnectors ?? [])])
    this.chapterWords = new Set(['chapter', ...(pack?.chapterWords ?? [])])
    this.verseWords = new Set(['verse', 'verses', ...(pack?.verseWords ?? [])])
    this.rangeWords = new Set(['to', 'through', 'thru', ...(pack?.rangeWords ?? [])])
    this.fillers = new Set([...EN_FILLER, ...(pack?.fillers ?? [])])
    this.substringPack = pack?.matchMode === 'substring' ? pack : null
    if (this.substringPack) {
      this.substringAliases = Object.entries(this.substringPack.bookAliases)
        .flatMap(([canonical, list]) => list.map((alias) => ({ alias, canonical })))
        .sort((a, b) => b.alias.length - a.alias.length)
    }
  }

  reset(): void {
    this.verseOrder.reset()
    this.audioReading = this.numberCue = null
    this.bookCue = this.orphanChapter = null
    this.chapterCue = this.introductionFragment = null
    this.bookIntroduction = null
    this.splitChapter = null
    this.rangeStart = null
    this.nextRangeStart = null
    this.pendingBook = null
    this.pendingChapter = null
    this.pendingAt = 0
    this.pendingAdjacent = false
    // An abandoned utterance must not surface later behind the next one.
    this.heldEmit = null
    this.clearInterim()
  }

  private clearInterim(): void {
    this.earlyEmits = []
    this.interimOpening = []
    this.openingAddress = null
    this.disputedBook = null
    this.spokenZero = null
    this.draftName = null
    this.interimNumber = null
    this.verseCue = 'none'
    this.interimRange = ''
    this.heldRecovery = null
    this.replacedOpening = false
    this.namedChapterDraft = false
    this.interimVerse = false
  }

  /** A constrained decoder can hear a plausible but entirely different
   * book. Join on the full address, including ordinals and both endpoints.
   * The two workers can arrive in either order. */
  processBookCue(cue: BookCue | ChapterCue, catchingUp = false): boolean {
    const now = this.now()
    if (!('verse' in cue)) {
      this.chapterCue = { ...cue, at: now }
      return false
    }
    const { book, chapter, verse, endVerse } = cue
    this.bookCue = null
    if (bookIdMap[book] === undefined || !this.verseExists?.(book, chapter, verse) ||
        (endVerse != null && (endVerse <= verse || !this.verseExists(book, chapter, endVerse)))) return false
    const key = `${book}|${chapter}|${verse}|${endVerse ?? ''}`
    this.bookCue = { key, at: now, cue }
    if (this.joinSplitCall(now)) return true
    if (this.replacedOpening) return false
    if (this.heldEmit && now - this.heldAt < BOOK_AGREEMENT_MS) {
      if (this.heldAddress !== key) {
        // A later draft may have reversed the range just before the
        // independent confirmation of the previous, ascending endpoint.
        if (this.heldRecovery !== key || now - this.interimRangeAt >= BOOK_AGREEMENT_MS) return false
        this.heldEmit = null
        this.commit(book, chapter, verse, endVerse ?? null, 0.95, now, true)
        return true
      }
      const finish = this.heldEmit
      this.heldEmit = null
      finish()
      return true
    }
    // Only two actual spoken calls can get ahead of a stalled transcript.
    // A high decoder score for a single call is still a closed-vocabulary
    // guess. Never promote a phonetic spelling or override an active draft.
    if (!catchingUp || cue.evidence !== 'repeat' || cue.alias || this.heldEmit ||
        this.partialContext || key === this.lastEmitKey) return false
    this.referenceIndex = 0
    this.commit(book, chapter, verse, endVerse ?? null, 0.95, now, true)
    this.rangeStart = this.nextRangeStart
    this.pendingAdjacent = false
    return true
  }

  // A clipped introduction can leave “chapter forty” attached to Mark,
  // which has no such chapter. Repair only an otherwise unresolvable call.
  // The separate recognizer must hear a book immediately before “chapter”,
  // and Moonshine must independently supply both marked numbers.
  private joinSplitCall(now: number): boolean {
    const orphan = this.orphanChapter
    const heard = this.bookCue
    if (!orphan?.verse || now - orphan.at > 5000 || !heard || now - heard.at >= BOOK_AGREEMENT_MS) return false
    const { cue } = heard
    if (!cue.crossLine || !cue.explicitChapter || !cue.explicitVerse || cue.alias || cue.endVerse ||
        cue.chapter !== orphan.chapter || cue.verse !== orphan.verse) return false
    this.orphanChapter = null
    this.heldEmit = null
    this.commit(cue.book, cue.chapter, cue.verse, null, 0.95, now, true)
    this.pendingAdjacent = false
    this.rangeStart = this.nextRangeStart
    if (this.partialContext) Object.assign(this.partialContext, {
      pendingBook: cue.book, pendingChapter: cue.chapter, pendingAt: now, pendingAdjacent: false
    })
    return true
  }

  /** The number decoder cannot name a book. A single cue can only confirm
   * a Moonshine number. A repeated cue can continue a recent reading when
   * both the session and resolver agree on the preceding verse. */
  processNumber(cue: VerseNumber, reading: Reading): boolean {
    const now = this.now()
    const { verse, evidence } = cue
    if (!Number.isInteger(verse) || verse < 1 || verse > 99) return false
    const prior = this.numberCue
    // An unfinished filler such as "oh" can momentarily break adjacency.
    // Take the confirmed context from before that replaceable draft.
    const openChapter = this.partialContext?.pendingAdjacent ?? this.pendingAdjacent
    this.numberCue = {
      ...cue, at: now,
      waitingChapter: openChapter && evidence === 'single' ? this.lastEmitKey : undefined
    }
    if (this.verseOrder.waiting) return false
    if (this.heldEmit && this.heldNumber === verse && now - this.heldAt < 1500 && !this.replacedOpening) {
      const finish = this.heldEmit
      this.heldEmit = null
      finish()
      return true
    }
    const { book, chapter, currentVerse: previous } = reading
    if (evidence === 'isolated') {
      // Moonshine may finalize a garbled fragment between the two
      // number messages. Preserve the link only if the first message
      // arrived at the open chapter and the address has not changed.
      const aligned = prior?.waitingChapter === this.lastEmitKey && prior.verse === verse &&
        now - prior.at < 1500
      if (!book || !chapter || previous || this.lastEmitKey !== `${book}|${chapter}|null|` ||
          this.pendingBook !== book || this.pendingChapter !== chapter || (!this.pendingAdjacent && !aligned) ||
          now - this.pendingAt > 2000 || !this.verseExists?.(book, chapter, verse)) return false
      this.heldEmit = null
      this.commit(book, chapter, verse, null, 0.95, now, false)
      this.pendingAdjacent = false
      this.rangeStart = this.nextRangeStart
      return true
    }
    // A partial can rewrite an opening into a numbered book before the
    // second "verse" reaches us. Only an adjacent repeated call may use
    // the context saved before that revision. A named chapter takes priority.
    const anchor = this.replacedOpening && !this.namedChapterDraft && this.partialContext &&
      previous && verse === previous + 1 ? this.partialContext : {
        pendingBook: this.pendingBook, pendingChapter: this.pendingChapter, pendingAt: this.pendingAt
      }
    if (evidence === 'single' || !book || !chapter || !previous || reading.isRange || verse <= previous ||
        this.lastEmitKey !== `${book}|${chapter}|${previous}|` ||
        anchor.pendingBook !== book || anchor.pendingChapter !== chapter ||
        now - anchor.pendingAt > PENDING_TTL_MS || !this.verseExists?.(book, chapter, verse)) return false
    // A jump over any verses requires both numbers to match. Only the
    // next verse may use a repeated cue before the second number is done.
    if (evidence !== 'pair' && verse !== previous + 1) return false
    this.audioReading = { book, chapter, verse, at: now }
    this.heldEmit = null
    this.referenceIndex = 0
    this.commit(book, chapter, verse, null, 0.95, now, false)
    this.rangeStart = this.nextRangeStart
    this.pendingAdjacent = false
    if (this.partialContext) {
      this.partialContext.pendingAt = now
      this.partialContext.pendingAdjacent = false
    }
    return true
  }

  /** Feed one ASR chunk. Partial chunks refresh state; finals detect fully. */
  process(text: string, isFinal: boolean): boolean {
    // A final may change "looking at Isaiah" to "look at that, I say".
    // Keep an introduced book only as a candidate for the very next
    // explicit chapter. Never use this to fill in a bare number.
    const introduction = isFinal && this.partialContext && !this.partialContext.pendingBook &&
      this.pendingBook && !this.pendingChapter && this.pendingAdjacent &&
      this.interimOpening.some(word => ['look', 'looking', 'turn', 'open'].includes(word))
      ? { book: this.pendingBook, at: this.pendingAt } : null
    // Each partial replaces the recognizer's previous hypothesis.
    if (this.partialContext) {
      const words = mergeCompounds(normalizeWords(text), this.compounds)
      // A provider can split "John ... chapter three" into separate chunks.
      const continuation = isFinal && !this.interimVerse && this.pendingBook && this.now() - this.pendingAt <= PENDING_TTL_MS &&
        (this.chapterWords.has(words[0]) || this.verseWords.has(words[0])) &&
        this.findBookMatches(words).length === 0
      if (!continuation) Object.assign(this, this.partialContext)
    }
    if (!isFinal && !this.partialContext) {
      this.partialContext = {
        pendingBook: this.pendingBook,
        pendingChapter: this.pendingChapter,
        pendingAt: this.pendingAt,
        pendingAdjacent: this.pendingAdjacent
      }
    }
    this.interimVerse = false
    if (text.trim()) this.heldEmit = null
    this.explicitBook = false
    this.committedVerse = false
    this.referenceIndex = 0
    this.nextRangeStart = null
    this.utteranceFinal = isFinal
    try {
      if (text.trim()) this.walkChunk(text, isFinal)
    } finally {
      // A final releases whatever the partials settled on, including when the
      // final itself parsed nothing new — Deepgram often closes an utterance
      // with a chunk that adds no words, and the reference would otherwise sit
      // held forever.
      if (isFinal && this.heldEmit) {
        const held = this.heldEmit
        this.heldEmit = null
        if (this.now() - this.heldAt <= HYPOTHESIS_TTL_MS) held()
      }
      if (isFinal) {
        this.bookIntroduction = !this.pendingBook && !this.committedVerse ? introduction : null
        if (text.trim() || this.committedVerse) this.rangeStart = this.nextRangeStart
        this.clearInterim()
        this.partialContext = null
        // Bare numbers may finish a chapter-only reference, not reopen one
        // that already has a verse in a different utterance.
        if (this.committedVerse) this.pendingAdjacent = false
      }
    }
    return this.committedVerse
  }

  /** A strong final reading can refresh the last reference for "verse N".
   * Return true only when repairing a nonexistent chapter/verse combination. */
  confirmQuotation(book: string, chapter: number, verse: number, exists: (book: string, chapter: number, verse: number) => boolean): boolean {
    const pending = this.pendingChapter
    if (this.partialContext || (this.pendingBook && this.pendingBook !== book)) return false
    const now = this.now()
    // The preacher may read the announced verse again after a long pause.
    // Keep the explicit "verse" requirement even when the chapter is fresh.
    if (this.lastBook === book && now - this.lastBookAt <= LAST_BOOK_TTL_MS &&
        this.lastEmitKey === `${book}|${chapter}|${verse}|` && (!pending || pending === chapter)) {
      this.pendingBook = book
      this.pendingChapter = chapter
      this.pendingAt = now
      this.pendingAdjacent = false
      return false
    }
    if (!pending || this.pendingBook !== book || pending === chapter ||
        now - this.pendingAt > PENDING_TTL_MS || this.lastEmitKey !== `${book}|${pending}|${verse}|` ||
        exists(book, pending, verse) || !exists(book, chapter, verse)) return false
    this.pendingChapter = chapter
    this.pendingAt = now
    this.rangeStart = null
    return true
  }

  discardPartial(jump?: RangeStart): void {
    this.verseOrder.reset()
    this.audioReading = this.numberCue = null
    this.bookCue = this.orphanChapter = null
    this.chapterCue = this.introductionFragment = null
    this.bookIntroduction = null
    this.splitChapter = null
    // A numbered command can finish "Ezekiel chapter 34" in its own
    // chunk. It still starts a range if the next words are "to verse 26".
    this.rangeStart = jump ? { ...jump, at: this.now() } : null
    if (this.partialContext) Object.assign(this, this.partialContext)
    this.partialContext = null
    this.heldEmit = null
    this.clearInterim()
  }

  private walkChunk(text: string, isFinal: boolean): void {
    const now = this.now()
    if (this.pendingBook && now - this.pendingAt > PENDING_TTL_MS) {
      const delivered = this.earlyEmits
      this.reset()
      this.earlyEmits = delivered
    }

    // Chinese path first (no word boundaries); the word path still runs
    // afterward so English code-switching keeps working.
    if (this.substringPack) {
      this.processSubstring(text, now)
    }

    const rawWords = mergeCompounds(normalizeWords(text), this.compounds)
    if (rawWords.length === 0) return
    const start = this.rangeStart
    if (start && now - start.at <= RANGE_CONTINUATION_MS && this.rangeWords.has(rawWords[0])) {
      // Only a leading "to/through [verse] N" continues a reading. "Go
      // to verse N", a new book, and a standalone "verse N" stay separate.
      const offset = this.verseWords.has(rawWords[1]) ? 2 : 1
      const end = this.parseNum(rawWords, offset)
      if (end) {
        const rest = rawWords.slice(offset + end.consumed)
        const closed = rest.length > 0 && !this.parseNum(rest, 0)
        if (end.value > start.verse) this.emit(start.book, start.chapter, start.verse, end.value, 0.95, now, closed)
        if (!isFinal && !closed) return
        rawWords.splice(0, offset + end.consumed)
        if (!rawWords.length) return
      }
    }
    // Accept split syllables only beside a marked reference. A comment
    // about the pronunciation of a name is not a request to change books.
    const books = this.findBookMatches(rawWords)
    if (!books.length && (rawWords.includes('verse') || rawWords.includes('chapter'))) {
      for (let i = 0; i < rawWords.length - 2; i++) {
        if (['na', 'nah', 'nay'].includes(rawWords[i]) && ['hum', 'hoom', 'whom'].includes(rawWords[i + 1]) &&
            ['chapter', 'verse', 'verses'].includes(rawWords[i + 2]) && this.parseNum(rawWords, i + 3)) {
          books.push({ canonical: 'Nahum', start: i, end: i + 2 })
          break
        }
      }
    }
    const agreement = this.numberCue && this.chapterCue && now - this.numberCue.at < 3500 &&
      now - this.chapterCue.at < BOOK_AGREEMENT_MS ? { ...this.chapterCue, verse: this.numberCue.verse } : undefined
    const ordered = this.verseOrder.read(rawWords, books, isFinal, now, this.verseTexts, agreement, this.adjacentBook)
    if (ordered !== undefined) {
      if (!ordered) {
        if (this.verseOrder.waiting && books.length) {
          this.pendingBook = books[books.length - 1].canonical
          this.pendingChapter = null
          this.pendingAt = now
          this.pendingAdjacent = false
        }
        return
      }
      const { book, chapter, verse, endVerse } = ordered
      if (this.verseExists && (!this.verseExists(book, chapter, verse) ||
          (endVerse && !this.verseExists(book, chapter, endVerse)))) return
      this.explicitBook = true
      // A leading verse number cannot confirm an unfinished "chapter
      // twenty ... three". Only the complete address can close it early.
      this.emit(book, chapter, verse, endVerse ?? null, 0.95, now, ordered.closed, !ordered.closed)
      return
    }
    if (books.length && !rawWords.some(w => this.chapterWords.has(w) || this.verseWords.has(w)) &&
        /\b(?:pronounce|pronounced|pronunciation|american english|british english)\b/.test(rawWords.join(' '))) return
    // The final can change a correctly recognised name's vowels. Recover
    // the earlier spelling only when the independent decoder heard the same
    // book and chapter, and both numbers are explicitly marked in this line.
    if (!isFinal && books.length) this.draftName = books.length === 1 ? books[0].canonical : null
    const named = this.chapterCue
    if (isFinal && !books.length && named && this.draftName === named.book &&
        now - named.at < BOOK_AGREEMENT_MS && rawWords[1] === 'chapter' &&
        /^[a-z]{5,}$/.test(rawWords[0]) && /^[a-z]{5,}$/i.test(named.book) &&
        rawWords[0].replace(/[aeiou]/g, '') === named.book.toLowerCase().replace(/[aeiou]/g, '')) {
      const n = this.parseNum(rawWords, 2)
      if (n?.value === named.chapter && this.verseWords.has(rawWords[2 + n.consumed])) {
        const verse = this.parseNum(rawWords, 3 + n.consumed)
        if (verse && this.verseExists?.(named.book, named.chapter, verse.value)) {
          books.push({ canonical: named.book, start: 0, end: 1 })
        }
      }
    }
    // “We're looking at ...” may end with a phonetic transcription of
    // the name. Require the next line to confirm the exact chapter, a
    // matching name prefix and an explicit chapter from the audio decoder.
    const fragment = this.introductionFragment
    if (isFinal) {
      const intro = !books.length && /(?:^| )(?:looking at|look at|open to|turn to) (?:the book of )?([a-z]{3,})(?: [a-z]+)?$/.exec(rawWords.join(' '))
      this.introductionFragment = intro ? { prefix: intro[1].slice(0, 3), at: now } : null
    }
    if (books.length) this.orphanChapter = null
    if (isFinal && !books.length && rawWords[0] === 'chapter') {
      const n = this.parseNum(rawWords, 1)
      const heard = this.chapterCue
      if (n && n.consumed + 1 === rawWords.length && fragment && now - fragment.at < 5000 &&
          heard && now - heard.at < BOOK_AGREEMENT_MS && heard.chapter === n.value &&
          heard.book.toLowerCase().startsWith(fragment.prefix) && this.verseExists?.(heard.book, n.value, 1)) {
        this.pendingBook = heard.book
        this.pendingAt = now
      }
      const limit = this.pendingBook && CHAPTER_COUNTS[bookIdMap[this.pendingBook]]
      this.orphanChapter = n && n.consumed + 1 === rawWords.length && (!limit || n.value > limit)
        ? { chapter: n.value, at: now } : null
    } else if (this.orphanChapter) {
      const marker = rawWords.findIndex(w => this.verseWords.has(w))
      const n = marker >= 0 && rawWords.slice(0, marker).every(w => VERSE_INTRO.has(w))
        ? this.parseNum(rawWords, marker + 1) : null
      this.orphanChapter.verse = n && marker + 1 + n.consumed === rawWords.length ? n.value : undefined
      if (this.joinSplitCall(now)) return
      if (isFinal && !this.orphanChapter.verse) this.orphanChapter = null
    }
    // Sometimes the chapter and verse are in separate lines and the
    // second starts "was five". Require a fresh chapter-only address,
    // agreement on the actual number and a valid verse in that chapter.
    if (!books.length && this.pendingBook && this.pendingChapter && this.pendingAdjacent &&
        now - this.pendingAt < 3000 && this.numberCue && now - this.numberCue.at < 1500 &&
        this.lastEmitKey === `${this.pendingBook}|${this.pendingChapter}|null|` &&
        ['was', 'worse', 'versus'].includes(rawWords[0])) {
      const n = this.parseNum(rawWords, 1)
      if (n && n.value === this.numberCue.verse && n.consumed + 1 === rawWords.length &&
          this.verseExists?.(this.pendingBook, this.pendingChapter, n.value)) {
        this.emit(this.pendingBook, this.pendingChapter, n.value, null, 0.95, now, true)
        return
      }
    }
    // Do not let a trailing, conflicting "in verse ..." fragment undo
    // the audio-confirmed call. A new book or explicit navigation wins.
    const recent = this.audioReading
    if (recent && now - recent.at < 5500 && !books.length && !rawWords.includes('chapter') &&
        !rawWords.some(word => ['back', 'return', 'go', 'turn', 'sorry'].includes(word))) {
      const marker = rawWords.indexOf('verse')
      const n = this.parseNum(rawWords, marker + 1)
      if (marker > 0 && rawWords[marker - 1] === 'in' && n && n.value < recent.verse - 1) return
    }
    const introduced = this.bookIntroduction
    if (introduced && !books.length && !this.pendingBook && rawWords[0] === 'chapter' &&
        now - introduced.at <= HYPOTHESIS_TTL_MS) {
      const number = this.parseNum(rawWords, 1)
      if (number && number.value > 0 && number.value <= (CHAPTER_COUNTS[bookIdMap[introduced.book]] ?? 0)) {
        this.pendingBook = introduced.book
        this.pendingAt = now
      }
    }
    if (!isFinal) {
      // A recognizer can rewrite a whole phrase as a different book
      // before settling on "verse 29". Wait out that unstable opening.
      const first = books[0]
      this.namedChapterDraft = !!first && rawWords.includes('chapter')
      if (first && this.interimOpening[first.start] && rawWords[first.start] !== this.interimOpening[first.start] &&
          this.pendingBook && first.canonical !== this.pendingBook) this.replacedOpening = true
      if (rawWords.length >= 3) this.interimOpening = rawWords.slice(0, 3)
      // A recognizer can lose an otherwise stable number when finalizing.
      // Keep only the most recent explicit "in verse N" in this utterance.
      const marker = rawWords.lastIndexOf('verse')
      if (marker === rawWords.length - 1) this.verseCue = 'open'
      else if (marker < 0 && this.verseCue === 'open') this.verseCue = 'lost'
      if (marker > 0 && rawWords[marker - 1] === 'in') {
        const number = this.parseNum(rawWords, marker + 1)
        if (number && !this.parseNum(rawWords, marker + 1 + number.consumed)) {
          const updates = this.interimNumber?.value === number.value ? this.interimNumber.updates + 1 : 1
          this.interimNumber = { value: number.value, updates }
        }
      }
    } else if (this.pendingBook && this.pendingChapter && !books.length) {
      const marker = rawWords.lastIndexOf('verse')
      if (marker > 0 && rawWords[marker - 1] === 'in') {
        const value = this.parseNum(rawWords, marker + 1)
        const [book, chapter, previous] = this.lastEmitKey.split('|')
        if (value && book === this.pendingBook && Number(chapter) === this.pendingChapter &&
            value.value < Number(previous) - 1) {
          // Avoid an abrupt backwards jump when the cue disappeared or a
          // garbled repeat changes its number only in the final transcript.
          const end = marker + 1 + value.consumed
          if (marker === 1 && this.verseCue === 'lost' && !this.interimNumber && end === rawWords.length) return
          if (marker === 3 && this.interimNumber && this.interimNumber.value !== value.value &&
              this.parseNum(rawWords, 1)?.value === value.value &&
              (end === rawWords.length || (end === rawWords.length - 1 && rawWords[end] === 'but'))) return
        }
      }
    }
    if (this.replacedOpening && books.length === 1 && this.confirmContinuation(rawWords, books[0], now)) return
    this.explicitBook ||= books.length > 0

    // Strip book-name words BEFORE number extraction, so "1 John 3 16"
    // never reads the leading "1" as a number.
    const stripped: { word: string; bookBoundary: BookMatch | null }[] = []
    let wi = 0
    let bi = 0
    while (wi < rawWords.length) {
      const b = books[bi]
      if (b && wi === b.start) {
        stripped.push({ word: ' BOOK', bookBoundary: b })
        wi = b.end
        bi++
      } else {
        stripped.push({ word: rawWords[wi], bookBoundary: null })
        wi++
      }
    }

    this.resolveSplitChapter(stripped, isFinal, now)
    this.walk(stripped, isFinal, now)
  }

  /** An interim "looking at" can turn into "Luke 18". Resolve an unstable
   * book only with a spoken number and a reading unique to one candidate. */
  private confirmContinuation(words: string[], other: BookMatch, now: number): boolean {
    const { pendingBook: book, pendingChapter: chapter, verseTexts } = this
    if (!verseTexts || !book || !chapter ||
        book === other.canonical || other.start > 2 || words.includes('chapter')) return false
    const alternate = this.parseNum(words, other.end)
    if (!alternate) return false
    let marker = other.end + alternate.consumed
    if (words[marker] === 'at') marker++
    if (words[marker] !== 'verse') return false
    const v = this.parseNum(words, marker + 1)
    if (!v) return false
    let start = marker + 1 + v.consumed
    if (words[start] === 'in' && words[start + 1] === 'verse') {
      // A repeated next verse can belong to the passage already being
      // read. Require the number twice and check the ensuing reading.
      const repeat = this.parseNum(words, start + 2)
      const alreadyConfirmed = this.earlyEmits[0] === `${book}|${chapter}|${v.value}|` ||
        this.confirmedNumber(book, chapter, v.value, now)
      if (!repeat || repeat.value !== v.value ||
          (!alreadyConfirmed && this.lastEmitKey !== `${book}|${chapter}|${v.value - 1}|`)) return false
      start += 2 + repeat.consumed
    } else {
      if (!this.pendingAdjacent || now - this.pendingAt > 15_000 || words.lastIndexOf('verse') !== marker) return false
      if (['he', 'it', 'she'].includes(words[start])) start++
      if (!['says', 'said', 'reads', 'saith'].includes(words[start])) return false
      start++
    }
    const first = words.slice(start, start + 3)
    if (!this.matchesOpening(book, chapter, v.value, first) ||
        this.matchesOpening(other.canonical, alternate.value, v.value, first)) return false
    this.commit(book, chapter, v.value, null, 0.95, now, false)
    return true
  }

  private confirmedNumber(book: string, chapter: number | null, verse: number | null, now: number): boolean {
    const r = this.audioReading
    return !!r && now - r.at < NUMBER_REVISION_MS && r.book === book && r.chapter === chapter && r.verse === verse
  }

  private matchesOpening(book: string, chapter: number, verse: number, words: string[]): boolean {
    if (!this.verseTexts || words.length < 3 || !words.some(word => word.length >= 4)) return false
    return this.verseTexts(book, chapter, verse).some(text => {
      const opening = normalizeWords(text)
      return words.every((word, i) => word === opening[i])
    })
  }

  /** The recognizer can split the last syllable of a spoken multiple of
   * ten ("chapter four, chief"). Hold the fragment through one segment.
   * Only an explicit verse that rules out the literal chapter can select
   * the larger number. Never replace words in the operator's transcript. */
  private resolveSplitChapter(
    tokens: { word: string; bookBoundary: BookMatch | null }[], isFinal: boolean, now: number
  ): void {
    if (!this.verseExists) return
    const carried = this.splitChapter
    if (isFinal) this.splitChapter = null
    const index = tokens.findIndex(t => t.word === 'chapter')
    let fragment: SplitChapter
    let after: number
    if (index !== -1) {
      if (!SPLIT_TENS_UNITS.has(tokens[index + 1]?.word) || !SPLIT_TENS_ENDINGS.has(tokens[index + 2]?.word)) return
      const unit = EN_NUMBER_WORDS[tokens[index + 1].word]
      const book = tokens[index - 1]?.bookBoundary?.canonical ?? (index === 0 ? this.pendingBook : null)
      if (!book || unit * 10 > (CHAPTER_COUNTS[bookIdMap[book]] ?? 0)) return
      fragment = { book, unit, at: now }
      after = index + 3
      if (after === tokens.length) {
        // Drop the ambiguous chapter as well as its book token. Otherwise
        // the chapter timer could offer verse one before we hear the verse.
        tokens.splice(Math.max(0, index - 1))
        if (isFinal) {
          this.splitChapter = fragment
          this.pendingBook = book
          this.pendingAt = now
          this.pendingAdjacent = false
          this.pendingChapter = null
        }
        return
      }
    } else {
      if (!carried || this.pendingBook !== carried.book || now - carried.at > HYPOTHESIS_TTL_MS) return
      fragment = carried
      after = 0
    }
    while (after < tokens.length && VERSE_INTRO.has(tokens[after].word)) after++
    if (!['verse', 'verses'].includes(tokens[after]?.word)) return
    const verse = this.parseNum(tokens.map(t => t.word), after + 1)
    if (!verse) return
    const { book, unit } = fragment
    let chapter = unit
    if (!this.verseExists(book, chapter, verse.value)) {
      chapter *= 10
      if (!this.verseExists(book, chapter, verse.value)) return
      const range = this.readRange(tokens, after + 1 + verse.consumed) ??
        this.readAndPair(tokens, after + 1 + verse.consumed, verse.value)
      if (range && (range.end < verse.value || !this.verseExists(book, chapter, range.end))) return
    }
    if (index === -1) {
      this.pendingBook = book
      this.pendingChapter = chapter
      this.pendingAt = now
    } else {
      tokens.splice(index + 1, after - index - 1, { word: String(chapter), bookBoundary: null })
    }
  }

  /** Find book-name matches in the word stream (longest alias wins, no overlap). */
  private findBookMatches(words: string[]): BookMatch[] {
    const matches: BookMatch[] = []
    const taken = new Array<boolean>(words.length).fill(false)
    for (const alias of this.aliasTable) {
      const n = alias.words.length
      for (let i = 0; i + n <= words.length; i++) {
        let ok = true
        for (let k = 0; k < n; k++) {
          if (taken[i + k] || words[i + k] !== alias.words[k]) {
            ok = false
            break
          }
        }
        if (ok) {
          for (let k = 0; k < n; k++) taken[i + k] = true
          matches.push({ canonical: alias.canonical, start: i, end: i + n })
        }
      }
    }
    matches.sort((a, b) => a.start - b.start)
    return matches
  }

  private parseNum(
    words: string[],
    i: number
  ): { value: number; consumed: number } | null {
    return parseNumberWithTable(words, i, this.numberTable, this.connectors)
  }

  /* ------------- Chinese substring path ("约翰福音3章16节") ------------- */

  private processSubstring(text: string, now: number): void {
    const NUM = '[0-9〇零一二三四五六七八九十百]+'
    for (const { alias, canonical } of this.substringAliases) {
      let from = 0
      while (true) {
        const idx = text.indexOf(alias, from)
        if (idx === -1) break
        from = idx + alias.length
        const rest = text.slice(idx + alias.length)
        // "3章16节" | "三章十六节" | "23篇" (Psalms) | "3:16" | "一到五节"
        // (the verse-start 节 is only optional when a 到/至 range follows,
        // so a chapter followed by unrelated numerals is still chapter-only)
        let m = rest.match(
          new RegExp(
            `^\\s*第?(${NUM})[章篇][\\s,，]*(?:第?(${NUM})(?:[节節]|(?=[到至])))?(?:[到至](${NUM})[节節]?)?`
          )
        )
        if (!m) {
          m = rest.match(/^\s*([0-9]+)[:：]([0-9]+)(?:[-到至]([0-9]+))?/)
        }
        if (m) {
          const chapter = chineseNumberValue(m[1])
          const verse = m[2] !== undefined ? chineseNumberValue(m[2]) : null
          const rangeEnd = m[3] !== undefined ? chineseNumberValue(m[3]) : null
          if (chapter !== null) {
            this.explicitBook = true
            this.emit(canonical, chapter, verse, rangeEnd, verse !== null ? 0.95 : 0.9, now)
          }
        } else if (this.bareBookGate()) {
          this.emit(canonical, null, null, null, 0.9, now)
        }
      }
    }
  }

  /** A three-digit chapter can be spoken digit by digit. Do not treat
   * "one of N" on its own as a request for either chapter 1 or 10N.
   * A dropped middle zero needs evidence in this very utterance and an
   * explicit verse which rules out the shorter chapters in the local Bible. */
  private hundredsChapter(
    tokens: { word: string; bookBoundary: BookMatch | null }[], start: number, book: string
  ): 'hold' | void {
    if (CHAPTER_COUNTS[bookIdMap[book]] < 100) return
    const at = this.chapterWords.has(tokens[start]?.word) ? start + 1 : start
    if (!/^(?:one|1)$/.test(tokens[at]?.word)) return
    const middle = tokens[at + 1]?.word
    const pronounced = /^(?:oh|o|zero|0)$/.test(middle)
    const spaced = pronounced || middle === 'of'
    if (!spaced && this.spokenZero?.book !== book) return
    const words = tokens.map(t => t.word)
    const end = at + (spaced ? 3 : 2)
    const unit = this.parseNum(words, end - 1)
    if (!unit || unit.consumed !== 1 || unit.value < 0 || unit.value > 9) return
    const chapter = 100 + unit.value
    if (spaced && !this.utteranceFinal) this.spokenZero = { book, unit: unit.value }
    if (!pronounced) {
      const verse = this.verseWords.has(words[end]) && this.parseNum(words, end + 1)
      if (!spaced && (this.spokenZero?.unit !== unit.value || !verse)) return
      const exists = this.verseExists
      if (!verse || !exists || exists(book, 1, verse.value) || exists(book, 10 + unit.value, verse.value) ||
          !exists(book, chapter, verse.value)) return 'hold'
    }
    tokens.splice(at, end - at, { word: String(chapter), bookBoundary: null })
  }

  /* ---------------------- word-mode walk ---------------------- */

  private walk(
    tokens: { word: string; bookBoundary: BookMatch | null }[],
    isFinal: boolean,
    now: number
  ): void {
    let i = 0
    const firstBook = !isFinal && !this.earlyEmits.length ? tokens.findIndex(t => t.bookBoundary) : -1
    let range: { book: string; chapter: number; verse: number; end: number; after: number; repeats: number } | null = null

    while (i < tokens.length) {
      const t = tokens[i]

      if (t.bookBoundary) {
        const book = t.bookBoundary.canonical
        if (this.hundredsChapter(tokens, i + 1, book) === 'hold') {
          // Leave subsequent named books available to the ordinary parser.
          do { i++ } while (i < tokens.length && !tokens[i].bookBoundary)
          continue
        }
        const after = this.readReferenceNumbers(tokens, i + 1, book)
        // A recognizer can rewrite an ordinary number as several plausible
        // calls in succession. If BOTH coordinates of the first named call
        // changed, even a repeated range can be an unstable intermediate.
        // Later books in a spoken list are separate calls, not revisions.
        if (i === firstBook && after?.explicit && after.verse) {
          const prev = this.openingAddress
          if (prev?.book === book && prev.chapter !== after.chapter && prev.verse !== after.verse) {
            this.disputedBook = book
          }
          this.openingAddress = { book, chapter: after.chapter, verse: after.verse }
        }
        // Don't let an impossible correction replace the context for "verse N".
        if (this.disputedBook === book && after?.verse && this.verseExists &&
            !this.verseExists(book, after.chapter, after.verse)) {
          i += 1 + after.consumed
          continue
        }
        // “Give James two copies” must never start the chapter timer.
        if (after && !after.explicit && COUNT_NOUNS.has(tokens[i + 1 + after.consumed]?.word)) {
          i += 1 + after.consumed
          continue
        }
        // Repeating a range can yield a different number while the ASR
        // settles, or a truncated last digit. Keep the complete range.
        if (after?.verse && after.rangeEnd) {
          const next = i + 1 + after.consumed
          if (range && range.book === book && (range.after === i || (range.after + 1 === i &&
              (this.connectors.has(tokens[i - 1].word) || tokens[i - 1].word === 'in')))) {
            const sameChapter = range.chapter === after.chapter
            const sameStart = range.verse === after.verse
            const sameEnd = range.end === after.rangeEnd
            const repeat = sameChapter && sameStart && sameEnd
            const truncated = sameChapter && sameStart && after.rangeEnd < after.verse
            const revisedStart = !isFinal && !after.explicit && sameChapter && sameEnd
            const revisedChapter = !after.explicit && range.repeats >= 2 && sameStart && sameEnd
            if (repeat || truncated || revisedStart || revisedChapter) {
              if (repeat) range.repeats++
              range.after = next
              i = next
              continue
            }
          }
          range = { book, chapter: after.chapter, verse: after.verse, end: after.rangeEnd, after: next, repeats: 1 }
        } else range = null
        this.pendingBook = book
        this.pendingChapter = null
        this.pendingAt = now
        this.pendingAdjacent = true

        if (after) {
          const { chapter, verse, rangeEnd, consumed, explicit } = after
          i += 1 + consumed
          // Just before “Jesus said”, a draft can echo the preceding
          // chapter or invent a second book with the very same number.
          // Neither is a reliable boundary. Hold an unfinished echo and
          // let the final distinguish a real cross-reference from a rewrite.
          const adjacent = tokens[i]?.bookBoundary
          if (!isFinal && verse && !rangeEnd && adjacent) {
            const second = this.readReferenceNumbers(tokens, i + 1, adjacent.canonical)
            if (book === adjacent.canonical && (!second || (second.chapter === chapter && !second.verse))) {
              this.emit(book, chapter, verse, null, explicit ? 0.95 : 0.88, now, false)
              return
            }
            if (book !== adjacent.canonical && second?.verse === verse && !second.rangeEnd) {
              this.emit(book, chapter, verse, null, explicit ? 0.95 : 0.88, now, true)
              return
            }
          }
          this.emit(book, chapter, verse, rangeEnd, explicit ? 0.95 : 0.88, now, this.hasReferenceBoundary(tokens, i))
          continue
        }
        // Bare book mention — emit only if the gate allows (session then
        // waits for chapter/verse), otherwise keep it as silent pending state.
        if (this.bareBookGate()) {
          this.emit(book, null, null, null, 0.9, now)
        }
        i++
        continue
      }

      if (this.chapterWords.has(t.word)) {
        const num = this.parseNum(tokens.map((x) => x.word), i + 1)
        if (num && !this.pendingBook && this.lastBook && now - this.lastBookAt < LAST_BOOK_TTL_MS) {
          this.pendingBook = this.lastBook
        }
        if (num && this.pendingBook) {
          this.pendingChapter = num.value
          this.pendingAt = now
          i += 1 + num.consumed
          // "chapter three verse sixteen" | "chapter three and verse sixteen"
          let j = i
          while (
            j < tokens.length &&
            (this.connectors.has(tokens[j].word) || this.fillers.has(tokens[j].word))
          )
            j++
          if (tokens[j] && this.verseWords.has(tokens[j].word)) {
            const v = this.parseNum(tokens.map((x) => x.word), j + 1)
            if (v) {
              const range =
                this.readRange(tokens, j + 1 + v.consumed) ??
                this.readAndPair(tokens, j + 1 + v.consumed, v.value)
              i = j + 1 + v.consumed + (range?.consumed ?? 0)
              this.emit(this.pendingBook, num.value, v.value, range?.end ?? null, 0.95, now, this.hasReferenceBoundary(tokens, i))
              continue
            }
          }
          // Chapter without verse (yet): emit chapter-only so the session
          // can start its "default to verse 1" timer.
          this.emit(this.pendingBook, num.value, null, null, 0.9, now)
          continue
        }
        // "the third chapter of John"
        const prev = tokens[i - 1]?.word
        if (prev && ORDINALS[prev] !== undefined) {
          let j = i + 1
          while (j < tokens.length && (tokens[j].word === 'of' || this.fillers.has(tokens[j].word))) j++
          if (tokens[j]?.bookBoundary) {
            const book = tokens[j].bookBoundary!.canonical
            this.pendingBook = book
            this.pendingChapter = ORDINALS[prev]
            this.pendingAt = now
            this.emit(book, ORDINALS[prev], null, null, 0.9, now)
            i = j + 1
            continue
          }
        }
        i++
        continue
      }

      if (this.verseWords.has(t.word)) {
        const words = tokens.map(x => x.word)
        const num = this.parseNum(words, i + 1)
        if (num) {
          // "Verse one ten nine" is one broken number, not three requests
          // to move. A valid compound, range or "and" pair is handled
          // separately. Never guess from the broken digits themselves.
          const next = i + 1 + num.consumed
          if (t.word === 'verse' && this.parseNum(words, next)) {
            let end = next
            let extra
            while ((extra = this.parseNum(words, end))) end += extra.consumed
            const prior = this.interimNumber
            if (isFinal && !this.explicitBook && prior && prior.updates >= 2 &&
                this.pendingBook && this.pendingChapter &&
                this.matchesOpening(this.pendingBook, this.pendingChapter, prior.value, words.slice(end, end + 3))) {
              this.emit(this.pendingBook, this.pendingChapter, prior.value, null, 0.95, now)
            }
            this.pendingAdjacent = false
            i = end
            continue
          }
          const range =
            this.readRange(tokens, i + 1 + num.consumed) ??
            this.readAndPair(tokens, i + 1 + num.consumed, num.value)
          const rangeEnd = range?.end ?? null
          // A preacher can correct the chapter immediately after quoting
          // its opening. Require the spoken chapter and the actual text
          // before changing a valid existing number.
          if (isFinal && !this.explicitBook && this.pendingBook && this.pendingChapter &&
              i >= 7 && next === words.length && !rangeEnd) {
            const proposed = this.parseNum(words, i - 1)
            const opening = words.slice(0, i - 1)
            if (proposed?.consumed === 1 && proposed.value !== this.pendingChapter &&
                this.matchesOpening(this.pendingBook, proposed.value, num.value, opening) &&
                !this.matchesOpening(this.pendingBook, this.pendingChapter, num.value, opening)) {
              this.pendingChapter = proposed.value
            }
          }
          if (this.pendingBook && this.pendingChapter) {
            this.emit(this.pendingBook, this.pendingChapter, num.value, rangeEnd, 0.95, now, this.hasReferenceBoundary(tokens, i + 1 + num.consumed + (range?.consumed ?? 0)))
          } else {
            // Bare "verse N" — session attaches it to current context.
            this.emit('', null, num.value, rangeEnd, 0.86, now)
          }
          i += 1 + num.consumed + (range?.consumed ?? 0)
          continue
        }
        i++
        continue
      }

      // Number continuation after a pending book: "John ... three ... sixteen".
      // Only while adjacent — a number spoken after intervening narrative
      // words ("Romans about three years later") is not a chapter.
      if (this.pendingBook && this.pendingAdjacent) {
        const num = this.parseNum(tokens.map((x) => x.word), i)
        if (num) {
          if (this.pendingChapter === null) {
            const continuation = this.readReferenceNumbers(tokens, i, this.pendingBook)
            if (continuation?.verse !== null && continuation?.verse !== undefined) {
              i += continuation.consumed
              this.emit(this.pendingBook, continuation.chapter, continuation.verse, continuation.rangeEnd, 0.95, now, this.hasReferenceBoundary(tokens, i))
              continue
            }
            // Two consecutive numbers = chapter + verse ("three sixteen")
            const second = this.parseNum(tokens.map((x) => x.word), i + num.consumed)
            if (second) {
              i += num.consumed + second.consumed
              this.emit(this.pendingBook, num.value, second.value, null, 0.88, now, this.hasReferenceBoundary(tokens, i))
              continue
            }
            this.pendingChapter = num.value
            this.pendingAt = now
            if (isFinal) {
              this.emit(this.pendingBook, num.value, null, null, 0.86, now)
            }
            i += num.consumed
            continue
          } else {
            this.emit(this.pendingBook, this.pendingChapter, num.value, null, 0.86, now, this.hasReferenceBoundary(tokens, i + num.consumed))
            i += num.consumed
            continue
          }
        }
      }

      // Any other word (not a filler/connector/keyword) breaks adjacency:
      // later bare numbers no longer attach to the pending book.
      if (!this.fillers.has(t.word) && !this.connectors.has(t.word)) {
        this.pendingAdjacent = false
      }
      i++
    }
  }

  /** After a book token: read "3 16", "3 verse 16", "chapter 3 verse 16". */
  private readReferenceNumbers(
    tokens: { word: string; bookBoundary: BookMatch | null }[],
    start: number,
    book?: string
  ): { chapter: number; verse: number | null; rangeEnd: number | null; consumed: number; explicit: boolean } | null {
    const words = tokens.map((x) => x.word)
    let i = start
    let explicit = false
    let namedChapter = false
    const singleChapter = book !== undefined && CHAPTER_COUNTS[bookIdMap[book]] === 1
    while (i < tokens.length && this.fillers.has(words[i])) i++
    if (this.chapterWords.has(words[i])) {
      explicit = true
      namedChapter = true
      i++
    }
    if (singleChapter && !explicit && this.verseWords.has(words[i])) { explicit = true; i++ }
    // "Exodus 165": the transcriber ran "sixteen five" together into one
    // number. No book has that many chapters, so it is a chapter and a verse
    // written as one — the longest chapter the book has, then the rest.
    const chapters = book === undefined ? undefined : CHAPTER_COUNTS[bookIdMap[book]]
    if (chapters !== undefined && /^\d{3,4}$/.test(words[i] ?? '') && Number(words[i]) > chapters) {
      const digits = words[i]
      for (const split of [2, 1]) {
        const chapter = Number(digits.slice(0, split))
        const verse = Number(digits.slice(split))
        if (chapter >= 1 && chapter <= chapters && verse >= 1) {
          return { chapter, verse, rangeEnd: null, consumed: i + 1 - start, explicit }
        }
      }
    }
    const chap = this.parseNum(words, i)
    if (!chap) return null
    i += chap.consumed
    if (singleChapter && !namedChapter && !this.verseWords.has(words[i]) && !this.parseNum(words, i)) {
      const range = this.readRange(tokens, i) ?? this.readAndPair(tokens, i, chap.value)
      return { chapter: 1, verse: chap.value, rangeEnd: range?.end ?? null, consumed: i - start + (range?.consumed ?? 0), explicit }
    }
    let j = i
    while (
      j < tokens.length &&
      (this.connectors.has(words[j]) || this.fillers.has(words[j]))
    )
      j++
    if (words[j] === 'from' && this.verseWords.has(words[j + 1])) j++
    if (this.verseWords.has(words[j])) {
      explicit = true
      const v = this.parseNum(words, j + 1)
      if (v) {
        const range =
          this.readRange(tokens, j + 1 + v.consumed) ??
          this.readAndPair(tokens, j + 1 + v.consumed, v.value)
        return {
          chapter: chap.value,
          verse: v.value,
          rangeEnd: range?.end ?? null,
          consumed: j + 1 + v.consumed - start + (range?.consumed ?? 0),
          explicit
        }
      }
    }
    const v2 = this.parseNum(words, i)
    if (v2) {
      const range = this.readRange(tokens, i + v2.consumed)
      return {
        chapter: chap.value,
        verse: v2.value,
        rangeEnd: range?.end ?? null,
        consumed: i + v2.consumed - start + (range?.consumed ?? 0),
        explicit
      }
    }
    return { chapter: chap.value, verse: null, rangeEnd: null, consumed: i - start, explicit }
  }

  /** "to five" / "through five" / "al cinco" immediately after a verse number.
   *  Returns the range end AND the number of tokens used (range word + the
   *  number's tokens) so multi-word ends like "through thirty two" are fully
   *  consumed — callers used to assume exactly 2, leaking "two" as a verse. */
  private readRange(
    tokens: { word: string; bookBoundary: BookMatch | null }[],
    at: number
  ): { end: number; consumed: number } | null {
    const words = tokens.map((x) => x.word)
    if (this.rangeWords.has(words[at])) {
      let next = at + 1
      if (this.verseWords.has(words[next])) next++
      const n = this.parseNum(words, next)
      if (n) return { end: n.value, consumed: next - at + n.consumed }
    }
    return null
  }

  /**
   * "verse four and five" — two consecutive verses named together are one
   * passage, not two detections that replace each other on the screen.
   * Consecutive only: "verse four and nine" really is two places, and
   * "verse four and the Lord said" must not read "and" as a range at all.
   */
  private readAndPair(
    tokens: { word: string; bookBoundary: BookMatch | null }[],
    at: number,
    start: number
  ): { end: number; consumed: number } | null {
    const words = tokens.map((x) => x.word)
    if (words[at] !== 'and') return null
    let j = at + 1
    if (this.verseWords.has(words[j])) j++
    const n = this.parseNum(words, j)
    if (n && n.value === start + 1) return { end: n.value, consumed: j - at + n.consumed }
    return null
  }

  /** Reading has moved beyond the reference, so an interim number cannot
   * still grow from twenty to twenty one or acquire a range endpoint. */
  private hasReferenceBoundary(tokens: { word: string; bookBoundary: BookMatch | null }[], at: number): boolean {
    // "Verse three and" might grow into "and four". Once the speaker
    // continues with "and we're reading", the number is closed. The range
    // parser above has already consumed any complete pair or endpoint.
    while (tokens[at] && (this.connectors.has(tokens[at].word) ||
      this.rangeWords.has(tokens[at].word) || ['uh', 'um', 'ah'].includes(tokens[at].word))) at++
    const token = tokens[at]
    if (!token) return false
    if (token.bookBoundary) return true
    if (this.verseWords.has(token.word) || this.chapterWords.has(token.word)) return false
    return !this.parseNum(tokens.map((item) => item.word), at)
  }

  private emit(
    book: string,
    chapter: number | null,
    verse: number | null,
    rangeEnd: number | null,
    confidence: number,
    now: number,
    closed = false,
    chapterLast = false
  ): void {
    const cue = this.numberCue
    // Preserve a possible “thirty” through a revision to “thirteen”
    // only if the new endpoint is impossible. Never choose it without
    // an independent match for the complete, recently spoken range.
    const recovery = this.explicitBook && chapter && verse && rangeEnd && rangeEnd < verse &&
      rangeEnd >= 13 && rangeEnd <= 19 && now - this.interimRangeAt < BOOK_AGREEMENT_MS &&
      this.interimRange === `${book}|${chapter}|${verse}|${(rangeEnd - 10) * 10}`
      ? this.interimRange : null
    if (recovery && this.bookCue?.key === recovery && now - this.bookCue.at < BOOK_AGREEMENT_MS) {
      rangeEnd = this.bookCue.cue.endVerse ?? rangeEnd
    }
    // Both listeners must agree on the chapter and starting verse.
    // Resolve a descending "thirteen" against a separately heard
    // "thirty" only when the latter is a valid, ascending endpoint.
    if (chapter && verse && rangeEnd && rangeEnd < verse && rangeEnd >= 13 && rangeEnd <= 19 &&
        cue?.chapter === chapter && cue.verse === verse && now - cue.at < 4500 &&
        cue.endVerse === (rangeEnd - 10) * 10 && cue.endVerse > verse &&
        this.verseExists?.(book, chapter, cue.endVerse)) rangeEnd = cue.endVerse
    if (chapter && verse && rangeEnd && rangeEnd < verse) {
      // Later drafts can repeat the impossible endpoint long after the
      // helper's cue expires. Preserve an already delivered range in this
      // utterance only. A valid revised endpoint always goes through.
      const prior = this.earlyEmits[this.referenceIndex]
      if (prior?.startsWith(`${book}|${chapter}|${verse}|`)) {
        const delivered = Number(prior.split('|')[3])
        if (delivered > verse) rangeEnd = delivered
      }
    }
    if (cue && this.explicitBook && book && chapter && now - cue.at < 1500 &&
        this.verseExists?.(book, chapter, cue.verse)) {
      if (this.utteranceFinal && !verse && cue.evidence === 'isolated') {
        // The independent "verse N" line can finish just before Moonshine
        // closes the immediately preceding named chapter.
        verse = cue.verse
        confidence = 0.95
      } else if (cue.chapter === chapter && verse === chapter && verse !== cue.verse) {
        // A recognizer may echo the chapter as a verse, including a false
        // range. Keep the chapter while waiting for the separate verse line.
        verse = null
        rangeEnd = null
      }
    }
    // Mid-utterance: park the newest reading and let a later partial overwrite
    // it. Each partial re-parses the whole sentence, so the last one standing
    // when isFinal arrives is the complete reading — 4:21, never the 4:20 that
    // the truncated "romans four twenty" parsed to a moment earlier.
    if (!this.utteranceFinal && verse !== null) this.interimVerse = true
    const audio = this.audioReading
    if (!this.utteranceFinal && audio && verse === audio.verse && book !== audio.book &&
        now - audio.at < NUMBER_REVISION_MS && this.lastEmitKey === `${audio.book}|${audio.chapter}|${audio.verse}|`) {
      // A delayed draft can attach a different book to the very number
      // just heard twice. Only a final may replace that confirmed call.
      this.heldEmit = null
      return
    }
    let stableRange = false
    if (!this.utteranceFinal && rangeEnd !== null) {
      // Moonshine can briefly append narration after "to thirty" before
      // revising it to "to thirty four". Confirm the round endpoint once.
      const key = `${book}|${chapter}|${verse}|${rangeEnd}`
      if (rangeEnd >= 20 && rangeEnd % 10 === 0) {
        if (key !== this.interimRange) closed = false
      } else if (key === this.interimRange && chapter && verse && rangeEnd > verse &&
          this.explicitBook && this.verseExists?.(book, chapter, verse) && this.verseExists(book, chapter, rangeEnd)) {
        stableRange = this.namedChapterDraft
        closed = true
      }
      if (verse && rangeEnd > verse) {
        this.interimRange = key
        this.interimRangeAt = now
      }
    }
    const supported = !chapterLast && !this.utteranceFinal && verse !== null && chapter !== null && !rangeEnd && !!book &&
      (this.explicitBook || confidence >= 0.95) && !!this.verseExists?.(book, chapter, verse)
    const agrees = supported && this.numberCue?.verse === verse && now - this.numberCue.at < 1500
    // A backwards jump in a partial can disappear entirely in the final.
    if (closed && !this.explicitBook && verse && !agrees) {
      const [priorBook, priorChapter, priorVerse] = this.lastEmitKey.split('|')
      if (book === priorBook && chapter === Number(priorChapter) && verse < Number(priorVerse) - 1) closed = false
    }
    const address = this.explicitBook && book && chapter && verse
      ? `${book}|${chapter}|${verse}|${rangeEnd ?? ''}` : null
    const agreedAddress = address && this.bookCue?.key === address && now - this.bookCue.at < BOOK_AGREEMENT_MS
    const disputed = this.disputedBook === book && !agreedAddress
    const settled = !disputed && (stableRange || (!this.replacedOpening && (closed || agrees || agreedAddress))) && book && chapter !== null && verse !== null &&
      (this.explicitBook || confidence >= 0.95)
    if (!this.utteranceFinal && !settled) {
      const explicitBook = this.explicitBook
      this.heldAt = now
      this.heldRecovery = recovery
      this.heldAddress = address
      this.heldNumber = supported && !disputed ? verse : null
      this.heldEmit = () => this.commit(book, chapter, verse, rangeEnd, confidence, this.now(), explicitBook)
      return
    }

    this.heldEmit = null
    this.commit(book, chapter, verse, rangeEnd, confidence, now, this.explicitBook)
  }

  /** The emit proper, once the utterance that produced it has settled. */
  private commit(
    book: string,
    chapter: number | null,
    verse: number | null,
    rangeEnd: number | null,
    confidence: number,
    now: number,
    explicitBook: boolean
  ): void {
    const key = `${book}|${chapter}|${verse}|${rangeEnd ?? ''}`
    // A speaker often echoes the chapter after the opening verse:
    // “Psalm 30, verse 4. Psalm 30 ... to 5.” Keep the verse available
    // for a leading range continuation across the ASR line break.
    if (verse === null && chapter && this.committedVerse &&
        this.lastEmitKey.startsWith(`${book}|${chapter}|`)) {
      this.pendingChapter = chapter
      return
    }
    this.nextRangeStart = book && chapter && verse && !rangeEnd ? { book, chapter, verse, at: now } : null
    const index = this.referenceIndex++
    const duplicate = key === this.earlyEmits[index] || (key === this.lastEmitKey &&
      (now - this.lastEmitAt < DEDUP_WINDOW_MS || this.confirmedNumber(book, chapter, verse, now)))
    if (!this.utteranceFinal) this.earlyEmits[index] = key
    this.committedVerse = verse !== null
    if (chapter !== null) {
      this.pendingBook = book
      this.pendingChapter = chapter
      this.pendingAt = now
      this.pendingAdjacent = true
    }
    if (book) {
      this.lastBook = book
      this.lastBookAt = now
    }
    if (duplicate) return
    this.lastEmitKey = key
    this.lastEmitAt = now
    this.onDetection({
      type: 'verse',
      book,
      chapter,
      verse,
      rangeEnd,
      endVerse: rangeEnd,
      confidence,
      source: 'resolver',
      explicitBook,
      ...(book && bookIdMap[book] === undefined ? { alternateBooks: Object.keys(bookIdMap).filter(name => /^[123] /.test(name) && name.slice(2) === book) } : {})
    })
  }
}

/* ------------------------------------------------------------------ */
/* mlClient-compatible surface (drop-in for the lost Python resolver)  */
/* ------------------------------------------------------------------ */

let resolver: SpokenReferenceResolver | null = null
let onVerseCb: ((data: any) => void) | null = null
type BibleChecks = Pick<ResolverOptions, 'verseExists' | 'verseTexts'>
let bibleChecks: BibleChecks = {}
let gate: BareBookGate = () => true
let activePack: LanguagePack | null = null

/** Lets main.ts wire the intent engine in after construction. */
export function setBareBookGate(g: BareBookGate): void {
  gate = g
}

/** Switch the resolver's language pack live (null = English only). */
export function setResolverLanguage(pack: LanguagePack | null): void {
  activePack = pack
  if (onVerseCb) {
    resolver = new SpokenReferenceResolver(onVerseCb, {
      bareBookGate: () => gate(),
      ...bibleChecks,
      pack: activePack
    })
    console.log(`🌍 Resolver language: ${pack ? `${pack.label} (${pack.code}) + English` : 'English'}`)
  }
}

export function connectML(onVerse: (data: any) => void, checks: BibleChecks = {}): void {
  onVerseCb = onVerse
  bibleChecks = checks
  resolver = new SpokenReferenceResolver(onVerse, {
    bareBookGate: () => gate(),
    ...bibleChecks,
    pack: activePack
  })
  console.log('🧠 In-process reference resolver ready (Python ML replaced)')
}

/** A translation request can name its own passage. Parse it without
 * borrowing the previous book or changing the current resolver. */
export function namedVersionRequest(text: string, exists: NonNullable<ResolverOptions['verseExists']>) {
  const refs: ResolvedReference[] = []
  const isolated = new SpokenReferenceResolver(ref => {
    if (ref.explicitBook && ref.book && ref.chapter && ref.verse && exists(ref.book, ref.chapter, ref.verse) &&
        (!ref.endVerse || (ref.endVerse >= ref.verse && exists(ref.book, ref.chapter, ref.endVerse)))) refs.push(ref)
  }, { pack: activePack, bareBookGate: () => false })
  isolated.process(text, true)
  return refs.at(-1)
}

export function sendTranscript(text: string, isFinal = false): boolean {
  return resolver?.process(text, isFinal) ?? false
}

export function awaitingSpokenChapter(): boolean {
  return resolver?.awaitingChapter ?? false
}

export function sendBookCue(cue: BookCue | ChapterCue, catchingUp: boolean): boolean {
  return resolver?.processBookCue(cue, catchingUp) ?? false
}

export function sendVerseNumber(cue: VerseNumber, reading: Reading): boolean {
  return resolver?.processNumber(cue, reading) ?? false
}

export function confirmSpokenQuote(book: string, chapter: number, verse: number, exists: (book: string, chapter: number, verse: number) => boolean) {
  resolver?.confirmQuotation(book, chapter, verse, exists)
}

export function discardPartialReference(jump?: RangeStart): void {
  resolver?.discardPartial(jump)
}

export function disconnectML(): void {
  resolver = null
  onVerseCb = null
  bibleChecks = {}
}
