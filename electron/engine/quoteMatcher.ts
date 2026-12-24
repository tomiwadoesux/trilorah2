import * as fs from 'node:fs'
import * as path from 'node:path'
import modernBible from '../data/passages/bsb-sections.json'
import { additionalEnglish, sameEnglishForm, type QuoteDatabase } from './quoteWording'
import { bookNames } from '../data/books'
import { commonSpeechWords, separateHan, serviceLanguages } from '../../shared/serviceLanguage'

// Reporting speech identifies neither the speaker's words nor a passage.
// Ignore these introductions on their own, but keep them in the rolling
// buffer so that the rest of a quote can disambiguate parallel passages.
const LEAD_IN_WORDS = new Set('and but then so jesus christ he the lord answered answering replied said saying unto to him them her they verily truly i say thee you'.split(' '))
export function isQuoteLeadIn(text: string): boolean {
  const words = text.toLowerCase().match(/[\p{L}\p{M}\d]+/gu) ?? []
  return words.every(word => LEAD_IN_WORDS.has(word)) &&
    words.some(word => /^(answered|answering|replied|said|saying|say)$/.test(word))
}

const STOPWORDS = new Set([
  'the',
  'and',
  'but',
  'will',
  'that',
  'have',
  'come',
  'lord',
  'god',
  'shall',
  'unto',
  'said',
  'they',
  'them',
  'with',
  'from',
  'your',
  'this',
  'was',
  'were',
  'not',
  'all',
  'you',
  'are',
  'his',
  'her',
  'our',
  'for',
  'can',
  'has',
  'had',
  'been',
  'who',
  'what',
  'when',
  'there',
  'which',
  'would',
  'could',
  'should',
  'about',
  'into',
  'just',
  'also',
  'very',
  'then',
  'than',
  'here',
  'know',
  'want',
  'make',
  'like',
  'time',
  'people',
  'way',
  'day',
  'man',
  'thing',
  'see',
  'look',
  'a',
  'an',
  'in',
  'on',
  'at',
  'to',
  'of',
  'by',
  'is',
  'it',
  'be',
  'do',
  'or',
  'so',
  'if',
  'as',
  'no',
  'up',
  'he',
  'she',
  'we',
  'me',
  'him',
  'us',
  'my',
  'its'
])

/** Keep original word order: removing 'for God so' loses useful quote evidence. */
export interface BibleIndexEntry {
  ref: string
  bookId: number
  chapter: number
  verse: number
  /** Legacy substantive words, retained for older packaged indexes. */
  words: string[]
  rawWords?: string[]
}

export interface QuoteMatch {
  ref: string
  bookId: number
  chapter: number
  verse: number
  /** Word-alignment strength, not a probability that the preacher intended this verse. */
  confidence: number
  lowConfidence: boolean
  matchedWords?: number
  /** Heard wording aligned to this verse, including across finals. */
  phrase?: string
  /** BBE numbers the closing greeting of 3 John separately. */
  closingGreeting?: boolean
}

type Evidence = QuoteMatch & { score: number; start: number; end: number; errors: number }
type Alignment = {
  heard: number; verse: number; exact: number; errors: number; typo: number; forms: number
  informative: Set<string>
}

const MAX_CONTEXT_WORDS = 64
const MAX_SEARCH_WORDS = 28
const MAX_FRAGMENT_WORDS = 16
const MAX_CANDIDATES = 160
// Short English phrases can be unique in the Bible yet ordinary in a meeting
// ("a sword before the", "all things work together"). Permit tiny quotations
// only for these distinctive anchors, still verified against the actual corpus.
// All other Bible verses use the same longer-fragment evidence rules below.
const SHORT_QUOTE_ANCHORS = new Set([
  'for god so loved',
  'the lord is my shepherd',
  'i am the resurrection',
])
// These are complete verses, not a general permission to guess from two words.
const COMPLETE_SHORT_QUOTES = new Set([
  'jesus wept',
  'pray without ceasing',
  'rejoice evermore',
])

/** One letter inserted, removed, replaced, or transposed; never fuzzy-match short words. */
function oneLetterApart(a: string, b: string): boolean {
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  if (a.length === b.length) {
    return a.slice(i + 1) === b.slice(i + 1) ||
      (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
  }
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1)
}

export class QuoteMatcher {
  verses: BibleIndexEntry[] = []
  wordIndex: Record<string, number[]> = Object.create(null)
  /** Compatibility/debug view: finalized and current interim words, without stopwords. */
  rollingWords: string[] = []
  lastQuoteRef: string | null = null
  lastQuoteTime = 0
  isLoaded = false
  private finalizedWords: string[] = []
  private interimWords: string[] = []
  private currentChunkLength = 0
  private indexedVerses: BibleIndexEntry[] | null = null
  private phraseCache = new Map<string, number[]>()
  private revision = 0
  private searchedRevision = -1
  private cachedMatches: QuoteMatch[] = []
  private lastPublishedRevision = -1
  private lastSpeechAt: number | null = null
  private englishEntries: BibleIndexEntry[] = []
  private serviceBible: string | null = null
  private localStopwords = new Set<string>()

  private ambiguousRevision = -1
  private votes = new Float64Array(0)

  /** A shared quotation should not escape through a looser story lookup. */
  get waitingForContext() { return this.ambiguousRevision === this.revision }

  loadIndex(db: QuoteDatabase | null = null): boolean {
    try {
      const candidates = [path.join(process.cwd(), 'electron', 'data', 'bible_index.json')]
      if (process.resourcesPath) candidates.unshift(path.join(process.resourcesPath, 'bible_index.json'))
      const file = candidates.find((candidate) => fs.existsSync(candidate))
      if (!file) throw new Error('bible_index.json not found. Run npm run bible:index first.')
      const kjv = JSON.parse(fs.readFileSync(file, 'utf8')) as BibleIndexEntry[]
      const bookIds = new Map(kjv.map(verse => [verse.ref.replace(/ \d+:\d+$/, ''), verse.bookId]))
      const modern = modernBible.sections.flatMap(section => section.verses.map(verse => {
        const rawWords = this.normalizeText(verse.text)
        return {
          ref: `${section.book} ${section.chapter}:${verse.verse}`,
          bookId: bookIds.get(section.book) ?? -1,
          chapter: section.chapter,
          verse: verse.verse,
          words: rawWords.filter(word => !STOPWORDS.has(word)),
          rawWords,
        }
      })).filter(verse => verse.bookId >= 0)
      this.englishEntries = [...kjv, ...modern]
      if (db) {
        // Share token strings across millions of occurrences. Keep the two
        // packaged wordings usable even if an older database fails mid-read.
        const vocabulary = new Map<string, string>()
        const tokenize = (text: string) => {
          const words = this.normalizeText(text)
          for (let i = 0; i < words.length; i++) {
            const token = vocabulary.get(words[i])
            if (token) words[i] = token
            else vocabulary.set(words[i], words[i])
          }
          return words
        }
        const baseCount = this.englishEntries.length
        try {
          for (const entry of additionalEnglish(db, tokenize)) this.englishEntries.push(entry)
        } catch (error) {
          this.englishEntries.length = baseCount
          console.warn('Could not read additional English quote wordings', error)
        }
      }
      this.serviceBible = null
      this.localStopwords.clear()
      this.reset()
      this.loadEntries(this.englishEntries)
      console.log(`✅ QuoteMatcher loaded: ${new Set(this.verses.map(verse => verse.ref)).size} references, ${this.verses.length} English wordings`)
      return true
    } catch (error) {
      console.error('❌ Failed to load quote index:', error)
      return false
    }
  }

  /** Keep English available for code-switching, plus exactly one local
   * translation. Never fetch an online Bible to build a speech index. */
  setServiceBible(code: string | null, read: () => Iterable<{ bookId: number; chapter: number; verse: number; text: string }>) {
    if (code === this.serviceBible) return
    const entries = [...this.englishEntries]
    if (code) {
      for (const { bookId, chapter, verse, text } of read()) {
        const book = bookNames[bookId]
        if (!book || !text) continue
        const rawWords = this.normalizeText(text)
        entries.push({ bookId, chapter, verse, ref: `${book} ${chapter}:${verse}`, words: rawWords, rawWords })
      }
    }
    this.reset()
    // The service edition is always the tail of each posting list.
    // Remove only that tail, keeping the large English index in place.
    const base = this.englishEntries.length
    if (this.verses.length > base) {
      for (const word of Object.keys(this.wordIndex)) {
        const ids = this.wordIndex[word]
        while (ids.length && ids[ids.length - 1] >= base) ids.pop()
        if (!ids.length) delete this.wordIndex[word]
      }
    }
    this.indexEntries(entries, base)
    this.serviceBible = code
    const language = serviceLanguages.find(l => l.bible === code)?.code
    this.localStopwords = language && code ? commonSpeechWords(language) : new Set()
  }

  /** Also accepts legacy indexes; raw phrases require the rebuilt index. */
  loadEntries(entries: BibleIndexEntry[]) {
    this.wordIndex = Object.create(null)
    this.indexEntries(entries, 0)
  }

  private indexEntries(entries: BibleIndexEntry[], offset: number) {
    this.verses = entries
    for (let index = offset; index < entries.length; index++) {
      const verse = entries[index]
      for (const word of verse.rawWords ?? verse.words) {
        const ids = this.wordIndex[word] ??= []
        if (ids[ids.length - 1] !== index) ids.push(index)
      }
    }
    this.votes = new Float64Array(entries.length)
    this.ambiguousRevision = -1
    this.indexedVerses = entries
    this.phraseCache.clear()
    this.isLoaded = true
    this.searchedRevision = -1
  }

  normalizeText(text: string): string[] {
    return separateHan(text.toLowerCase().normalize('NFC')).replace(/['’]/g, '')
      .replace(/[^\p{L}\p{M}\s]/gu, ' ').split(/\s+/).filter(Boolean)
  }

  /** Deepgram revises its interim sentence. Replace it; only finals are appended. */
  updateTranscript(text: string, isFinal: boolean) {
    const now = Date.now()
    if (this.lastSpeechAt !== null && now - this.lastSpeechAt > 30_000) this.reset()
    this.lastSpeechAt = now
    const words = this.normalizeText(text)
    this.currentChunkLength = words.length
    if (isFinal) {
      this.finalizedWords = [...this.finalizedWords, ...words].slice(-MAX_CONTEXT_WORDS)
      this.interimWords = []
    } else {
      this.interimWords = words.slice(-MAX_CONTEXT_WORDS)
    }
    this.rollingWords = [...this.finalizedWords, ...this.interimWords].filter((word) => !STOPWORDS.has(word))
    this.revision++
  }

  /** Existing callers can append a finalized chunk through this API. */
  updateRollingWords(text: string) { this.updateTranscript(text, true) }

  clearBuffer() {
    this.finalizedWords = []
    this.interimWords = []
    this.currentChunkLength = 0
    this.rollingWords = []
    this.revision++
  }

  /** A new listening session (or replay) must not inherit the previous one's dedup. */
  reset() {
    this.clearBuffer()
    this.lastQuoteRef = null
    this.lastQuoteTime = 0
    this.lastPublishedRevision = -1
    this.lastSpeechAt = null
  }

  private wordsFor(index: number): string[] {
    const verse = this.verses[index]
    return verse.rawWords ?? verse.words
  }

  /** One row per canonical reference, capped at two. Search the rarest
   * word's postings across the entire Bible, before the fuzzy shortlist. */
  private phraseSources(words: string[]): number[] {
    const key = words.join(' ')
    const cached = this.phraseCache.get(key)
    if (cached) return cached
    const sources: number[] = []
    const anchor = words.reduce((best, word) =>
      (this.wordIndex[word]?.length ?? 0) < (this.wordIndex[best]?.length ?? 0) ? word : best)
    const offset = words.indexOf(anchor)
    for (const index of this.wordIndex[anchor] ?? []) {
      if (sources.length && this.verses[sources[0]].ref === this.verses[index].ref) continue
      const verse = this.wordsFor(index)
      for (let i = verse.indexOf(anchor, offset); i >= 0; i = verse.indexOf(anchor, i + 1)) {
        if (words.every((word, j) => word === verse[i - offset + j])) {
          sources.push(index)
          break
        }
      }
      if (sources.length === 2) break
    }
    if (this.phraseCache.size >= 512) this.phraseCache.clear()
    this.phraseCache.set(key, sources)
    return sources
  }

  private candidates(words: string[]): number[] {
    const unique = [...new Set(words.slice(-18))]
    const anchors = unique.filter((word) => !STOPWORDS.has(word) && this.wordIndex[word]?.length)
      .sort((a, b) => this.wordIndex[a].length - this.wordIndex[b].length).slice(0, 8)
    // Keep a dense reusable accumulator. Sorting every single occurrence
    // of a common word used to dominate the cost of a live partial.
    const votes = this.votes
    const touched: number[] = []
    for (const word of anchors) {
      const weight = Math.log1p(this.verses.length / this.wordIndex[word].length)
      for (const index of this.wordIndex[word]) {
        if (!votes[index]) touched.push(index)
        votes[index] += weight
      }
    }
    const ranked = touched.sort((a, b) => votes[b] - votes[a]).slice(0, MAX_CANDIDATES)
    for (const index of touched) votes[index] = 0
    return ranked
  }

  private align(words: string[], index: number, freshStart: number, similar: (a: string, b: string) => boolean): Evidence | null {
    const verse = this.verses[index]
    const target = this.wordsFor(index)
    const translated = this.serviceBible !== null && index >= this.englishEntries.length
    const stopwords = translated ? this.localStopwords : STOPWORDS
    let best: Evidence | null = null
    const rareLimit = Math.max(2, this.verses.length * 0.015)
    const inspect = (start: number, origin: number, state: Alignment) => {
      const heardLength = state.heard - start
      const targetLength = state.verse - origin
      const length = Math.max(heardLength, targetLength)
      const matched = state.exact + state.typo + state.forms
      // A missing word in a short translated phrase can make common
      // liturgical wording look unique. Require six actual matched words
      // before accepting an approximate translation fragment.
      if (translated && state.errors && matched < 6) return
      // A final ASR chunk may include commentary after a quotation. Search
      // anywhere in this chunk, but never resurrect a quote entirely in an old one.
      if (length < 2 || matched < 2 || state.heard <= freshStart) return
      // A shared "he" at the start of a new sentence must not give an
      // older verse a higher score than the new sentence's own wording.
      if (start < freshStart && words.length - freshStart >= 5 &&
          state.heard === freshStart + 1 && stopwords.has(words[freshStart])) return
      const phrase = words.slice(start, state.heard).join(' ')
      const completeShortVerse = state.errors === 0 && origin === 0 && state.verse === target.length && COMPLETE_SHORT_QUOTES.has(phrase)
      if (!completeShortVerse && (length < 4 || matched < 4)) return
      const content = [...state.informative]
      if (!content.length) return
      const information = content.reduce((sum, word) => sum + Math.log1p(this.verses.length / (this.wordIndex[word]?.length ?? this.verses.length)), 0)
      // A five-word match buried in ordinary conversation is different
      // from hearing the whole utterance. Preserve short distinctive quotes
      // and well-supported errors without promoting filler from longer talk.
      // "He gave us his only Son" adds a recipient to "he gave his only
      // Son". Check the remaining ordered phrase against every edition.
      // Never treat another insertion (especially "not") as equivalent.
      const recipient = !translated && state.exact >= 5 && state.errors === 1 &&
        heardLength === targetLength + 1 && phrase.includes('gave us his ') &&
        this.phraseSources(phrase.replace('gave us his ', 'gave his ').split(' ')).length === 1
      const anchor = completeShortVerse || SHORT_QUOTE_ANCHORS.has(phrase) || recipient
      if (!translated && !anchor && matched < 7) {
        const embedded = words.length - freshStart > heardLength + 2
        if (embedded && (state.errors || content.length < 3 || information < 16)) return
        if (matched < 6 && state.errors && !state.typo && information < 12) return
      }
      if (state.forms && (state.exact < 6 || content.length < 3 || information < 12)) return
      if (state.errors === 0 && length < 6) {
        if (!anchor && (length < 5 || content.length < 3 || information < 8)) return
        if (!content.some((word) => this.wordIndex[word]?.length <= rareLimit)) return
        if (this.phraseSources(words.slice(start, state.heard)).length !== 1) return
      } else {
        // Error tolerance requires more independent evidence than a tiny fragment.
        if (length < 6 || state.exact < 4 || content.length < 2) return
        if (this.verses.length > 100 && information < 5) return
      }
      const confidence = Math.min(1, (state.exact + state.typo * 0.8 + state.forms * 0.85) / length)
      if (confidence < 0.72) return
      const score = matched * 1.2 + information * 0.45 - state.errors * 1.5 + state.heard / words.length * 0.25
      if (best && best.score >= score) return
      // The ranking window may stop a word before the end of a line. Keep
      // the rest of the exact wording available to the operator's card.
      let end = state.heard
      while (end < words.length && words[end] === target[state.verse + end - state.heard]) end++
      best = {
        ref: verse.ref, bookId: verse.bookId, chapter: verse.chapter, verse: verse.verse,
        ...(verse.ref === '3 John 1:14' && target.includes('peace') && state.verse > target.indexOf('peace')
          ? { closingGreeting: true } : {}),
        confidence, lowConfidence: confidence < 0.85, matchedWords: matched,
        phrase: words.slice(end - start > MAX_FRAGMENT_WORDS && end - freshStart >= 5 ? Math.max(start, freshStart) : start, end).join(' '),
        score, start, end: state.heard, errors: state.errors
      }
    }
    const extend = (start: number, origin: number, state: Alignment) => {
      while (state.heard < words.length && state.verse < target.length && state.heard - start < MAX_FRAGMENT_WORDS) {
        const heard = words[state.heard]
        const expected = target[state.verse]
        if (heard === expected) {
          state = { ...state, heard: state.heard + 1, verse: state.verse + 1, exact: state.exact + 1,
            informative: stopwords.has(expected) ? state.informative : new Set([...state.informative, expected]) }
          inspect(start, origin, state)
          continue
        }
        // Variants can reinforce an ordered phrase with strong exact
        // evidence. No model download or second, stripped-down index.
        if (!translated && state.forms === state.errors && state.forms < 2 && sameEnglishForm(heard, expected)) {
          extend(start, origin, { ...state, heard: state.heard + 1, verse: state.verse + 1,
            errors: state.errors + 1, forms: state.forms + 1 })
        }
        if (state.errors) return
        if (similar(heard, expected)) {
          extend(start, origin, { ...state, heard: state.heard + 1, verse: state.verse + 1, errors: 1, typo: 1,
            informative: stopwords.has(expected) ? state.informative : new Set([...state.informative, expected]) })
        }
        // One wrong, omitted, or extra ASR word. Further errors stop the alignment.
        extend(start, origin, { ...state, heard: state.heard + 1, verse: state.verse + 1, errors: 1 })
        extend(start, origin, { ...state, heard: state.heard + 1, errors: 1 })
        extend(start, origin, { ...state, verse: state.verse + 1, errors: 1 })
        return
      }
    }
    for (let start = 0; start <= words.length - 2; start++) {
      for (let origin = 0; origin <= target.length - 2; origin++) {
        if (words[start] !== target[origin]) continue
        extend(start, origin, { heard: start, verse: origin, exact: 0, errors: 0, typo: 0, forms: 0, informative: new Set() })
      }
    }
    return best
  }

  findAllQuotedVerses(): QuoteMatch[] {
    if (!this.isLoaded) return []
    if (this.indexedVerses !== this.verses) this.loadEntries(this.verses)
    if (this.searchedRevision === this.revision) return this.cachedMatches.map((match) => ({ ...match }))
    const words = [...this.finalizedWords, ...this.interimWords].slice(-MAX_SEARCH_WORDS)
    const freshStart = Math.max(0, words.length - this.currentChunkLength)
    const spellings = new Map<string, boolean>()
    const similar = (a: string, b: string) => {
      const key = `${a}:${b}`
      if (!spellings.has(key)) spellings.set(key, oneLetterApart(a, b))
      return spellings.get(key)!
    }
    // A shorter, approximate fragment cannot disambiguate a shared exact
    // quote or outrank its sole source. A unique source must still pass
    // the normal checks for meaningful wording. Never infer from a lead-in.
    const latest = words.slice(freshStart)
    const quiet = words.length < 2 || isQuoteLeadIn(latest.join(' '))
    const exact = !quiet && words.length >= 6 ? this.phraseSources(words) : []
    // Older commentary can precede a new quotation. If the latest words
    // alone are shared, only a longer exact match across the break can
    // settle it. Never let a single fuzzy substitution choose a parallel.
    const current = !quiet && !exact.length && freshStart > 0 && latest.length >= 6 ? this.phraseSources(latest) : []
    let candidates: number[] = []
    if (!quiet && exact.length < 2) {
      if (exact.length) candidates = exact
      else if (current.length === 1) candidates = current
      else candidates = this.candidates(words)
      // A long previous quotation can fill the fuzzy shortlist with its
      // own editions. Reserve a place for a unique, fresh recipient variant.
      const spoken = latest.join(' ')
      if (!exact.length && !current.length && spoken.includes('gave us his ')) {
        const source = this.phraseSources(spoken.replace('gave us his ', 'gave his ').split(' '))
        if (source.length === 1 && !candidates.includes(source[0])) candidates.push(source[0])
      }
    }
    const aligned = candidates
      .map((index) => this.align(words, index, freshStart, similar))
      .filter((match): match is Evidence => match !== null)
    const byReference = new Map<string, Evidence>()
    for (const match of aligned) {
      if ((byReference.get(match.ref)?.score ?? -Infinity) < match.score) byReference.set(match.ref, match)
    }
    const ranked = [...byReference.values()].sort((a, b) => b.score - a.score)
    // Do not break a tie by Bible order. Even an exact phrase can occur
    // in several passages. A later word often resolves that ambiguity.
    const [best, second] = ranked
    const ambiguous = best && ((current.length > 1 && (best.errors > 0 || best.start >= freshStart || best.end < words.length))
      || (best.errors > 0 && second && best.score - second.score < 1.25)
      || this.phraseSources(words.slice(best.start, best.end)).length > 1)
    if (exact.length > 1 || ambiguous || (current.length > 1 && !best)) this.ambiguousRevision = this.revision
    this.cachedMatches = ambiguous ? [] : ranked.slice(0, 6).map(({ score: _score, start: _start, end: _end, errors: _errors, ...match }) => match)
    this.searchedRevision = this.revision
    return this.cachedMatches.map((match) => ({ ...match }))
  }

  findQuotedVerse(): QuoteMatch | null { return this.findAllQuotedVerses()[0] ?? null }

  tryDetectQuotes(): QuoteMatch[] {
    if (this.lastPublishedRevision === this.revision) return []
    const results = this.findAllQuotedVerses()
    if (!results.length) return []
    const now = Date.now()
    if (results[0].ref === this.lastQuoteRef && now - this.lastQuoteTime < 15_000) return []
    this.lastQuoteRef = results[0].ref
    this.lastQuoteTime = now
    this.lastPublishedRevision = this.revision
    // Keep context while the current interim sentence is being revised/finalized.
    return results
  }

  tryDetectQuote(): QuoteMatch | null { return this.tryDetectQuotes()[0] ?? null }
  getBufferState(): string[] { return [...this.rollingWords] }
}

let instance: QuoteMatcher | null = null
export function getQuoteMatcher(): QuoteMatcher {
  if (!instance) instance = new QuoteMatcher()
  return instance
}
