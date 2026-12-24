import type { ScriptureScope } from '../../shared/scriptureScope'
import { isPrayerTalk, type AllusionFinder, type FoundPassage } from './allusionFinder'
import { findNamedPassage, normalizePassageText } from './namedPassages'
import { protectsReading } from './suggestionTracker'
import { address, catalog, overlap, sameChapter, type ScopeHit } from './scriptureCatalog'
import { linkOf, links, sourceRole } from './scriptureLinks'
import { broadBook, broadChapter, letter, normal, ordinary, recall, terms } from './scriptureTerms'
import type { ScriptureSearch } from './scriptureSearch'

type Anchor = Parameters<ScriptureSearch['observe']>[0]
type Reading = Parameters<typeof protectsReading>[0]
export interface DescriptionQuote {
  book: string
  chapter: number
  verse: number
  confidence: number
  matchedWords: number
  phrase?: string
}
export interface DescriptionContext {
  last: Reading
  live: boolean
  discussing: boolean
  praying: boolean
  ambiguous?: boolean
  priorDescription?: boolean
  priorQuote?: boolean
  quote?: DescriptionQuote
}

const wait = { hit: null, allowMeaning: false } as const
const quoted = { ...wait, preferQuote: true } as const
type Decision = { hit: ScopeHit | null; allowMeaning: boolean; preferQuote?: boolean; replacesDescription?: boolean; corroborated?: boolean }
type Title = NonNullable<ReturnType<typeof findNamedPassage>>

function broadRequest(text: string, hit: ScopeHit) {
  if (hit.scope === 'passage') return false
  return hit.evidence.length >= 3 || (hit.scope === 'book' ? broadBook : broadChapter).test(text)
}

// A heading may be one episode in a much wider description, or a name
// shared by parallel accounts. Keep short, deliberate title calls intact.
function titleApplies(text: string, title: Title, hit: ScopeHit | null, waiting: boolean) {
  if (hit && broadRequest(text, hit)) return false
  const [before, after = ''] = normalizePassageText(text).split(title.name)
  const more = terms(before + ' ' + after)
  if (!more.size) return true
  if (ordinary(text) && !hit) return false
  if (hit?.sourceChange && !sameChapter(title, hit) && hit.precise) return false
  if (!hit && terms(before).size >= 3 && terms(after).size >= 3 &&
      !/\b(?:read|show|turn to|bring up|put up|open)\b/.test(before)) {
    const passage = catalog().byRef.get(address(title))?.section
    const support = terms(passage?.verses.map(v => v.text).join(' ') ?? '')
    if (overlap(more, support).length < more.size / 2) return false
  }
  if (!waiting || more.size < 2) return true
  const index = catalog()
  const section = index.byRef.get(address(title))?.section
  return !section || !index.sameTitle.get(section.title)?.some(other => other.book !== title.book)
}

// A shared quotation can sit inside an unambiguous account. Demand
// supporting words from the verse itself, including something absent
// from every cross-book parallel. Matchers' heading words do not count.
function distinctive(text: string, hit: ScopeHit) {
  if (!hit.precise || !hit.verse || hit.endVerse) return false
  const index = catalog()
  const verse = index.byRef.get(address(hit))
  if (!verse) return false
  const details = overlap(terms(text), terms(verse.text))
  return details.length >= 4 && !(index.parallels.get(verse.id) ?? []).some(id => {
    const alternative = terms(index.verses[id].text)
    return details.every(t => alternative.has(t))
  })
}

function supportedQuote(text: string, quote: DescriptionQuote) {
  if (!quote.phrase || quote.confidence < .95 || quote.matchedWords < 6) return false
  const verse = catalog().byRef.get(address(quote))
  if (!verse) return false
  const actual = terms(verse.text)
  return overlap(terms(quote.phrase), actual).length >= 3 && overlap(terms(text), actual).length >= 4
}

// A verbatim fragment can occur in one translation while the same account
// is told differently elsewhere. Check the actual details, not just the
// winning wording. The precomputed neighbours keep this off the hot path
// for an unshared verse.
function sharedFragment(text: string, quote: DescriptionQuote) {
  if (!quote.phrase) return false
  const index = catalog()
  const verse = index.byRef.get(address(quote))
  if (!verse) return false
  const others = index.parallels.get(verse.id)
  const link = linkOf(verse)
  if (!link && !others?.length) return false
  const details = terms(text)
  const wording = terms(quote.phrase)
  const original = terms(verse.text)
  const phrase = [...wording].filter(t => original.has(t))
  if (phrase.length < 2) return false
  // A source and a later retelling need not share seven consecutive
  // words. Check linked subjects as well as the verbatim neighbours.
  if (link && phrase.every(t => link.signal.includes(t)) &&
      ![...details].some(t => original.has(t) && !link.signal.includes(t))) return true
  return !!others?.some(id => {
    const alt = terms(index.verses[id].text)
    if (!phrase.every(t => alt.has(t))) return false
    return ![...details].some(t => original.has(t) && !alt.has(t))
  })
}

// Several distinct details spread across a reading can resolve a short
// ambiguous fragment inside it. Counting a repeated noun only once is not
// enough: require details belonging to different verses in this range.
function spansVerses(text: string, hit: ScopeHit) {
  if (!hit.precise || !hit.verse || !hit.endVerse || hit.evidence.length < 4) return false
  const words = terms(text)
  const owners = new Map<string, number | null>()
  const index = catalog()
  for (let verse = hit.verse; verse <= hit.endVerse; verse++) {
    const row = index.byRef.get(address({ ...hit, verse }))
    if (!row) return false
    for (const word of terms(row.text)) {
      if (words.has(word)) owners.set(word, owners.has(word) ? null : verse)
    }
  }
  return owners.size >= 4 && new Set([...owners.values()].filter(Boolean)).size >= 2
}

// Require the new details to be in the passage itself. A previous suggestion
// gets less protection than an explicit call, a live reading or an operator cue.
function independentScene(text: string, hit: ScopeHit, previous: NonNullable<Reading>) {
  if (!hit.precise || !hit.verse || !hit.chapter || hit.book===previous.book ||
      ordinary(text) || hit.evidence.length<4) return false
  const index=catalog()
  const details=terms(text)
  const words=new Set<string>()
  for (let verse=hit.verse;verse<=Math.min(hit.verse+3,hit.endVerse??hit.verse);verse++) {
    const line=index.byRef.get(address({...hit,verse}))
    if (line) for (const t of overlap(details,terms(line.text))) words.add(t)
  }
  const clearLead=/\b(?:another|remember|think of|listen|now|back|different|compare|consider|instead|other)\b/i.test(text)
  return words.size>=(clearLead?4:5) && ([...words].filter(w=>index.weight(w)>=1.65).length>=2 ||
    clearLead && words.size>=6 && index.mass(words)>=8)
}

// Short fragments of retellings can be exact too. Require at least two
// distinguishing terms in an independently supported, different passage.
function clearerSource(text: string, quote: DescriptionQuote, hit: ScopeHit) {
  if (quote.matchedWords>=7 || hit.book===quote.book || !hit.precise || !hit.verse ||
      !spansVerses(text,hit) || hit.evidence.length<4) return false
  const index=catalog()
  const line=index.byRef.get(address(quote))
  if (!line) return false
  const words=terms(line.text)
  return hit.evidence.filter(t=>!words.has(t) && index.weight(t)>=1.5).length>=2
}

/** The speech path owns its history. Manual requests have a separate instance. */
export class DescriptionFlow {
  private pending: Reading = null
  private anchor: (Anchor & { at: number }) | null = null
  private fragments: string[] = []
  private lastFinal = 0
  private readings: { phrase: string; at: number; ref: DescriptionQuote; evidence: string[] }[] = []
  private readonly search: Pick<ScriptureSearch, 'suggest' | 'reset' | 'observe' | 'waitingForContext'> &
    Partial<Pick<ScriptureSearch, 'unresolved' | 'find'>>

  constructor(search: DescriptionFlow['search']) { this.search = search }

  /** Check a possible title without advancing the speaker's history. */
  named(text: string) {
    const title = findNamedPassage(text)
    if (!title || !this.search.find) return title
    const hit = this.search.find(text)
    return titleApplies(text, title, hit, this.search.waitingForContext) ? title : null
  }

  reset() {
    this.pending = null
    this.anchor = null
    this.fragments = []
    this.readings = []
    this.lastFinal = 0
    this.search.reset()
  }

  observe(ref: Anchor, now = Date.now(), reading = false) {
    if (!ref.book) return
    if (!reading) this.fragments = []
    this.anchor = { ...ref, at: now }
    this.pending = ref.chapter && !ref.verse ? { book: ref.book, chapter: ref.chapter, displayedAt: now } : null
    this.search.observe(ref, now)
  }

  /** Only a confirmed, accepted quotation can establish a longer-lived
   * reading. Keep a five-word ending that the local verse supports.
   * The speaker may have paused several times inside the phrase. */
  confirmQuote(quote: DescriptionQuote, now = Date.now()) {
    const { book, chapter, verse, confidence, matchedWords } = quote
    this.observe({ book, chapter, verse }, now, true)
    const tail = this.fragments.join(' ').split(' ').slice(-5)
    if (matchedWords < 7 || confidence < .85 || tail.length < 5 || now - this.lastFinal > 1000) return
    const phrase = tail.join(' ')
    const c = catalog()
    const line = c.byRef.get(address(quote))
    if (!line) return
    const evidence = overlap(terms(phrase), terms(line.text))
    const ref = { book, chapter, verse, confidence, matchedWords, phrase }
    if (evidence.length < 2 || c.mass(evidence) < 3 || sharedFragment(phrase, ref)) return
    this.readings = [{ phrase, at: now, ref, evidence }, ...this.readings].slice(0, 12)
  }

  private repeatedEnding(now: number) {
    if (!this.anchor?.chapter || !this.readings.length) return null
    const phrase = this.fragments.join(' ').split(' ').slice(-5).join(' ')
    const matches = this.readings.filter(r => r.phrase === phrase)
    const prior = matches[0]
    if (!prior || prior.at >= this.anchor.at || sameChapter(prior.ref, this.anchor) ||
        matches.some(m => address(m.ref) !== address(prior.ref))) return null
    const hit = catalog().hit(prior.ref, prior.evidence, .87)
    if (!hit) return null
    this.observe(hit, now)
    return { ...hit, sourceChange: true }
  }

  // A pause can separate the object of a sentence into a one-word final.
  // Require a new clue, a rare term and a unique verse covering every
  // substantive word. Never stitch across a gap or an independent reading.
  private completedSentence(word?: string) {
    if (this.fragments.length < 2 || (word && terms(this.fragments.slice(0,-1).join(' ')).has(word))) return null
    const words = terms(this.fragments.join(' '))
    if (words.size < (word ? 3 : 4) || words.size > 6) return null
    const c = catalog()
    if (c.mass(words) < 5 || (word && ![...words].some(t => c.weight(t) > 2))) return null
    const [rare, ...others] = [...words].map(t => c.postings.get(t) ?? []).sort((a,b) => a.length-b.length)
    const ids = rare.filter(id => others.every(list => list.includes(id)))
    if (ids.length !== 1) return null
    const verse = c.verses[ids[0]]
    const evidence = overlap(words, terms(verse.text))
    if (evidence.length !== words.size || linkOf(verse)) return null
    return c.hit(verse, evidence, .85)
  }

  /** A short quote may close a longer reading split across final lines.
   * Require independent agreement from all the words in the local text. */
  corroboratesQuote(quote: DescriptionQuote) {
    if (quote.matchedWords < 6 || quote.confidence < .85) return false
    const hit = this.completedSentence()
    return !!hit && address(hit) === address(quote)
  }

  private anchored(quote: DescriptionQuote, now: number) {
    return !!this.anchor && now >= this.anchor.at && now - this.anchor.at < 30_000 &&
      this.anchor.book === quote.book && (!this.anchor.chapter || sameChapter(this.anchor, quote))
  }

  /** Interim words are replaceable. Never put them in the speech history. */
  allowDraft(text: string, quote: DescriptionQuote, now = Date.now()) {
    if (ordinary(text)) return false
    if (this.anchored(quote, now)) return true
    if (sharedFragment(text, quote)) return false
    const words = normal(text).split(' ').length
    return quote.matchedWords >= 10 || quote.matchedWords * 2 >= words
  }

  /** Called once per final after explicit and named readings. */
  finish(text: string, context: DescriptionContext, now = Date.now()): Decision {
    const { quote } = context
    if (context.praying || (!quote && isPrayerTalk(text))) {
      this.reset()
      return wait
    }
    const gap = now - this.lastFinal
    this.lastFinal = now
    const mundane = ordinary(text)
    if (gap < 0 || gap > 30_000 || mundane) this.readings = []
    else this.readings = this.readings.filter(r => now - r.at <= 240_000)
    if (gap < 0 || gap > 5000) this.fragments = []
    const fragment = normal(text)
    this.fragments = mundane || fragment.split(' ').length > 10 ? [] : [...this.fragments.slice(-2), fragment]
    const hit = this.search.suggest(text, now)
    const pending = this.pending && now >= this.pending.displayedAt && now - this.pending.displayedAt < 3000
    const switching = context.priorDescription && !context.live && !context.discussing && !pending &&
      (recall.test(text) || /\b(?:back (?:in|inside|with|at)|other (?:account|letter|writer)|quote[sd]?|quoting|cites?|citing)\b/i.test(text))
    // Retain evidence from shared quotations for the next clarification.
    // A weaker story or asynchronous meaning match must not settle them.
    if (context.ambiguous && !(hit && broadRequest(text, hit))) {
      if (!hit?.precise || this.search.waitingForContext) return wait
      const identifiesSource = sourceRole(text) || recall.test(text) || letter.test(text)
      const refining = context.priorDescription && context.last && sameChapter(hit, context.last)
      if (!(identifiesSource && (hit.sourceChange || refining)) && !spansVerses(text, hit) && !distinctive(text, hit)) return wait
    }
    if (quote) {
      const anchored = this.anchored(quote, now)
      const words = normal(text).split(' ').length
      const fragment = quote.matchedWords * 2 < words
      const shared = !anchored && sharedFragment(text, quote)
      // One line in an argument or a reading is supporting evidence for
      // its scope. Do not collapse the entire request to that line.
      const partOfReading = hit && sameChapter(hit, quote) && hit.verse && hit.endVerse &&
        hit.verse <= quote.verse && hit.endVerse >= quote.verse && hit.precise
      const moving = hit && !sameChapter(hit, quote) && (hit.sourceChange &&
        (recall.test(text) || sourceRole(text) || letter.test(text)) || clearerSource(text,quote,hit))
      const includesMore = (hit && broadRequest(text, hit) || partOfReading) && words - quote.matchedWords >= 6
      // A return cue and a substantial quotation can correct our own
      // recent description. Explicit previews and live readings still own
      // their protection period, as do genuine shared fragments.
      if (switching && context.last && !sameChapter(context.last, quote) && !includesMore &&
          !shared && !ordinary(text) && quote.matchedWords >= 7 && quote.confidence >= .9 &&
          (!hit ? !this.search.waitingForContext : sameChapter(hit, quote) || hit.evidence.length < 3)) {
        return { ...quoted, replacesDescription: true }
      }
      if (!anchored && !includesMore && !shared && !moving) {
        if (context.discussing && !context.live && !context.ambiguous && this.corroboratesQuote(quote))
          return { ...quoted, corroborated: true }
        // Well-supported verbatim readings outrank story descriptions.
        // A compact phrase inside unrelated speech can score 1.0 too.
        if (quote.matchedWords >= 10 && !fragment) return quoted
        if (!this.search.waitingForContext && (!fragment || !hit && quote.matchedWords >= 7 || supportedQuote(text, quote))) return quoted
        if (this.search.unresolved && quote.matchedWords >= 7 && quote.confidence >= .9 && !ordinary(text)) return quoted
      }
      if (anchored && !(moving && fragment)) return quoted
      if (!hit || shared && !hit.sourceChange && !includesMore && !distinctive(text, hit)) return wait
    }
    if (context.live || context.discussing) return wait
    const protectedReading = protectsReading(context.last, undefined, now)
    if (!hit) {
      // A lexical tie between weak candidates is a job for the existing
      // local meaning judge. Never let it break a shared quotation or a
      // parallel title tie, and never narrow a whole-book question.
      if (findNamedPassage(text)) return wait
      const words = terms(text)
      const detail = words.size
      if (!protectedReading && !pending && !quote && !context.ambiguous && detail) {
        const repeated = this.repeatedEnding(now)
        if (repeated) return { hit: repeated, allowMeaning: false }
      }
      if (detail === 1 && !this.search.waitingForContext && !pending && !protectedReading && !context.ambiguous) {
        const completed = this.completedSentence([...words][0])
        if (completed) return { hit: completed, allowMeaning: false }
      }
      // A pair of clues shared by an event and its later retelling
      // should not be disambiguated by the meaning model on a fragment.
      if (detail === 2 && !sourceRole(text)) {
        const joined = terms(this.fragments.join(' '))
        if (links.some(link => overlap(link.signal, words).length && overlap(link.signal, joined).length >= 2)) return wait
      }
      const retry = this.search.unresolved && !ordinary(text) &&
        !broadBook.test(text) && !broadChapter.test(text) && detail >= 4
      return { hit: null, allowMeaning: detail >= 2 && (!this.search.waitingForContext || !!retry) && !pending && !protectedReading }
    }
    if (pending) return wait
    if (protectedReading && !hit.sourceChange) {
      const continuing = context.priorDescription && hit.scope === 'passage' &&
        context.last?.book === hit.book && (context.last.chapter === hit.chapter || spansVerses(text, hit))
      const afterQuote = context.priorQuote && context.last && sameChapter(hit, context.last) && spansVerses(text, hit)
      const changedBook = this.anchor && !this.anchor.chapter && this.anchor.book === hit.book &&
        context.last && this.anchor.at > context.last.displayedAt && hit.book !== context.last.book
      const changeScope = context.last && sameChapter(hit, context.last) && hit.scope === 'chapter' && broadChapter.test(text)
      const changedSource = switching && hit.precise && hit.evidence.length >= 3 ||
        context.priorDescription && context.last && independentScene(text,hit,context.last)
      if (!continuing && !afterQuote && !changedBook && !changeScope && !changedSource) return wait
    }
    if (hit.sourceChange && this.anchor && !sameChapter(this.anchor, hit)) this.anchor = null
    return { hit, allowMeaning: false }
  }
}

export function broadScope(hit: ScopeHit): ScriptureScope | null {
  const { book, title, evidence } = hit
  if (hit.scope === 'book') return { scope: 'book', book, title, evidence }
  if (hit.scope === 'chapter' && hit.chapter) return { scope: 'chapter', book, chapter: hit.chapter, title, evidence }
  return null
}

export function asStory(hit: ScopeHit | null): FoundPassage | null {
  if (!hit || hit.scope !== 'passage' || !hit.chapter || !hit.verse) return null
  return { book: hit.book, chapter: hit.chapter, verse: hit.verse, endVerse: hit.endVerse ?? hit.verse,
    title: hit.title, evidence: hit.evidence, kind: 'story' }
}

/**
 * A whole book or chapter is a complete answer. Do not put an unrelated
 * verse next to it simply because a semantic search can always rank one.
 */
export async function findDescription(
  search: Pick<ScriptureSearch, 'find' | 'waitingForContext'>,
  finder: Pick<AllusionFinder, 'find'>,
  words: string[], spoken: boolean, now = Date.now()
): Promise<{ passages: FoundPassage[]; scope?: ScriptureScope }> {
  const text = words.join(' ')
  if (!text || (spoken && isPrayerTalk(text))) return { passages: [] }
  const hit = search.find(text)
  const title = findNamedPassage(text)
  const named = title && titleApplies(text, title, hit, search.waitingForContext)
  if (hit && !named) {
    const scope = broadScope(hit)
    if (scope) return { scope, passages: [] }
  }
  const story = asStory(hit)
  if (title && !named) return { passages: story ? [story] : [] }
  if (!named && !hit && search.waitingForContext) return { passages: [] }
  const alternatives = await finder.find(words, now, { spoken, isolated: !spoken, checkedStory: !named })
  if (!story || named) return { passages: alternatives }
  return { passages: [story, ...alternatives.filter(a => a.book !== story.book || a.chapter !== story.chapter ||
    a.verse > story.endVerse || a.endVerse < story.verse)].slice(0, 4) }
}
