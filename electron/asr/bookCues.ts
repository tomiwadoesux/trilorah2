import { bookIdMap } from '../data/books'
import { CHAPTER_COUNTS } from '../../shared/chapterCounts'
import { EN_NUMBER_WORDS, parseSpokenNumber } from '../../shared/spokenNumbers'

export type ChapterCue = { book: string; chapter: number }

export type BookCue = {
  book: string
  chapter: number
  verse: number
  endVerse?: number
  explicitChapter: boolean
  explicitVerse: boolean
  final: boolean
  alias: boolean
  crossLine?: boolean
  evidence: 'explicit' | 'repeat' | 'corroborate'
}

// Vosk small US 0.15 ignores out-of-vocabulary words in a phrase. In
// particular "first thessalonians" would otherwise become just "first".
// These spellings are private to this decoder, never transcript corrections.
const alternatives: Record<string, string[]> = {
  habakkuk: ['hab a cook', 'hub back cook'],
  haggai: ['hagai', 'hag guy'],
  zechariah: ['zachariah'],
  galatians: ['ga lay shins', 'go lay shins'],
  philippians: ['philip eons', 'philippines'],
  colossians: ['ka law shins', 'kuh law shins'],
  thessalonians: ['the salon eons', 'the salon unions']
}

const ordinals = ['', 'first', 'second', 'third']
const units = Object.keys(EN_NUMBER_WORDS)
function spell(n: number): string {
  if (n >= 100) return 'one hundred' + (n > 100 ? ' and ' + spell(n - 100) : '')
  return units.find(w => EN_NUMBER_WORDS[w] === n) ?? spell(n - n % 10) + ' ' + spell(n % 10)
}

const names = Object.keys(bookIdMap).flatMap(book => {
  const count = Number(book[0]) || 0
  const base = book.toLowerCase().replace(/^\d /, '')
  const forms = alternatives[base] ?? (base === 'psalms' ? ['psalm', 'psalms']
    : base === 'song of solomon' ? ['song of solomon', 'song of songs']
    : base === 'revelation' ? ['revelation', 'revelations'] : [base])
  const prefixes = count ? [ordinals[count] + ' ', spell(count) + ' '] : ['']
  return forms.flatMap(form => prefixes.map(prefix => ({
    book, spoken: prefix + form, alias: !!alternatives[base], chapters: CHAPTER_COUNTS[bookIdMap[book]],
    cardinal: prefix !== '' && prefix === spell(count) + ' '
  })))
})

/** A separate recognizer, to keep the existing verse-only grammar intact. */
export function bookGrammar(): string[] {
  const phrases = new Set(['[unk]', 'from verse', 'from verses', 'to verse', 'through verse', 'and verse'])
  for (const { spoken, chapters } of names) {
    phrases.add(spoken + ' chapter')
    if (chapters === 1) phrases.add(spoken + ' verse')
    for (let n = 1; n <= chapters; n++) phrases.add(spoken + ' ' + spell(n))
  }
  for (let n = 1; n <= 176; n++) {
    const number = spell(n)
    if (n <= 150) phrases.add('chapter ' + number + ' verse')
    phrases.add('verse ' + number)
    phrases.add('verses ' + number)
    phrases.add('to ' + number)
    phrases.add('through ' + number)
  }
  return [...phrases]
}

type Mention = Omit<BookCue, 'evidence' | 'final'> & {
  start: number
  end: number
  cardinal: boolean
}
const byFirstWord = new Map<string, (typeof names[number] & { words: string[] })[]>()
for (const name of names) {
  const words = name.spoken.split(' ')
  const key = words[0]
  const bucket = byFirstWord.get(key) ?? []
  bucket.push({ ...name, words })
  byFirstWord.set(key, bucket)
}

function nameAt(words: string[], i: number) {
  return byFirstWord.get(words[i])?.find(name => name.words.every((word, j) => words[i + j] === word))
}

function trailingName(words: string[]) {
  for (let i = 0; i < words.length; i++) {
    const name = nameAt(words, i)
    if (name && i + name.words.length === words.length) return name
  }
}

function mentions(words: string[]): Mention[] {
  const found: Mention[] = []
  for (let start = 0; start < words.length; start++) {
    const name = nameAt(words, start)
    if (!name) continue
    // Consume the prefix too, even on a failed parse. "First John six"
    // must not fall through to the Gospel of John.
    const afterName = start + name.words.length
    const begin = start
    start = afterName - 1
    let i = afterName
    const explicitChapter = words[i] === 'chapter'
    if (explicitChapter) i++
    // "Jude verse four" and "Jude four" are both complete references.
    const first = parseSpokenNumber(words, i)
    const single = name.chapters === 1 && !explicitChapter && first?.value !== 1
    // "Second John three verse four" has an impossible chapter. Do not
    // silently reinterpret that chapter as the verse of a shorter call.
    if (single && first && /^verses?$/.test(words[i + first.consumed])) continue
    const chapter = single ? { value: 1, consumed: 0 } : first
    if (!chapter || chapter.value < 1 || chapter.value > name.chapters) continue
    i += chapter.consumed
    if (words[i] === 'from' || (words[i] === 'and' && /^verses?$/.test(words[i + 1]))) i++
    const explicitVerse = /^verses?$/.test(words[i])
    if (explicitVerse) i++
    const verse = parseSpokenNumber(words, i)
    // Psalm 119 is the only chapter beyond verse 89 across the bundled
    // versions. "Psalm thirty hundred and ..." is a common decoder error.
    const limit = name.book === 'Psalms' && chapter.value === 119 ? 176 : 89
    if (!verse || verse.value < 1 || verse.value > limit) continue
    i += verse.consumed
    let endVerse: number | undefined
    // Never turn the homophone "two" into a range without a verse noun.
    if (words[i] === 'through' || words[i] === 'to' || (words[i] === 'two' && words[i + 1] === 'verse')) {
      let end = i + 1
      if (/^verses?$/.test(words[end])) end++
      const last = parseSpokenNumber(words, end)
      if (last) {
        if (last.value <= verse.value || last.value > limit) continue
        endVerse = last.value
        i = end + last.consumed
      }
    }
    // Adjacent incompatible digits are often a draft in the middle of a revision.
    if (parseSpokenNumber(words, i) && !nameAt(words, i)) continue
    found.push({
      book: name.book, chapter: chapter.value, verse: verse.value, ...(endVerse ? { endVerse } : {}),
      explicitChapter, explicitVerse, alias: name.alias, cardinal: name.cardinal, start: begin, end: i
    })
    start = i - 1
  }
  return found
}

/** A pause can close the book name before "chapter" arrives. Only join
 * adjacent lines with both markers. Never bridge another number or book. */
function acrossPause(name: NonNullable<ReturnType<typeof nameAt>>, words: string[]): Mention | undefined {
  if (words[0] !== 'chapter' || name.cardinal) return
  const chapter = parseSpokenNumber(words, 1)
  if (!chapter || chapter.value < 1 || chapter.value > name.chapters) return
  const after = 1 + chapter.consumed
  let marker = after
  // The restricted decoder sometimes inserts "forty hundred and from".
  // This is impossible chapter arithmetic. Never discard a real hundred
  // after "one", or a unit that could change the chapter number.
  if (chapter.value >= 10 && words[marker] === 'hundred' && words[marker + 1] === 'and') marker += 2
  while (marker - after < 3 && ['[unk]', 'from', 'and', 'in', 'the', 'at'].includes(words[marker])) marker++
  if (!/^verses?$/.test(words[marker])) return
  const [hit] = mentions([...name.words, ...words.slice(0, after), ...words.slice(marker)])
  if (hit?.start === 0 && hit.explicitVerse) return { ...hit, crossLine: true }
}

function same(a: Mention, b: Mention) {
  return a.book === b.book && a.chapter === b.chapter && a.verse === b.verse && a.endVerse === b.endVerse
}

/**
 * Distinguish a strong explicit final from two actual spoken references.
 * Revisions of a single utterance do not count as a repetition. The caller
 * checks the active Bible and determines when Moonshine must corroborate.
 */
export class BookCueTracker {
  private pending?: Mention
  private since = 0
  private sent?: BookCue
  private previous?: { mention: Mention; ms: number }
  private trailing?: { name: NonNullable<ReturnType<typeof nameAt>>; ms: number }
  private chapterDraft?: ChapterCue & { since: number }
  private chapterReady?: ChapterCue
  private chapterSent = false

  /** A separate corroboration hint. It must never start a reading itself. */
  takeChapter(): ChapterCue | undefined {
    const chapter = this.chapterReady
    this.chapterReady = undefined
    return chapter
  }

  private noteChapter(words: string[], final: boolean, ms: number) {
    this.chapterReady = undefined
    if (this.chapterSent) return
    const marker = words.indexOf('chapter')
    const name = marker > 0 && marker === words.lastIndexOf('chapter') && trailingName(words.slice(0, marker))
    const number = name && parseSpokenNumber(words, marker + 1)
    if (!name || name.alias || name.cardinal || !number || number.value < 1 || number.value > name.chapters) {
      this.chapterDraft = undefined
      return
    }
    const chapter = number.value
    if (this.chapterDraft?.book !== name.book || this.chapterDraft.chapter !== chapter) {
      this.chapterDraft = { book: name.book, chapter, since: ms }
      return
    }
    if (ms - this.chapterDraft.since < 256) return
    // A long pause on "thirty" can still become "thirty three". Psalms
    // can also continue from "one" to "one hundred and nineteen".
    const canGrow = (chapter === 1 && name.chapters >= 100) ||
      (chapter >= 20 && chapter % 10 === 0 && chapter < name.chapters)
    const following = words[marker + 1 + number.consumed]
    if (canGrow && !final && !/^verses?$/.test(following)) return
    this.chapterReady = { book: name.book, chapter }
    this.chapterSent = true
  }

  update(text: string, final: boolean, ms: number, result?: { conf: number }[]): BookCue | undefined {
    const words = text.trim().toLowerCase().split(/\s+/)
    this.noteChapter(words, final, ms)
    const all = mentions(words)
    const hit = all.at(-1) ?? (this.trailing && ms - this.trailing.ms < 8000
      ? acrossPause(this.trailing.name, words) : undefined)
    const prior = all.at(-2) ?? (this.previous && ms - this.previous.ms < 5000 ? this.previous.mention : undefined)
    if (!hit || !this.pending || !same(hit, this.pending)) {
      this.pending = hit
      this.since = ms
      this.sent = undefined
    }
    let cue: BookCue | undefined
    if (hit) {
      const { cardinal, start, end, ...reference } = hit
      const last = hit.endVerse ?? hit.verse
      const stable = ms - this.since >= (last % 10 === 0 ? 768 : 256)
      const repeated = !!prior && same(hit, prior) && !prior.alias && !prior.cardinal && !prior.crossLine
      const strong = final && hit.explicitChapter && hit.explicitVerse && result?.length === words.length &&
        result.slice(start, end).every(w => w.conf >= 0.95)
      // "In John" can be decoded as "one John". Phonetic aliases are
      // similarly unsafe without corroboration by the main recognizer.
      const corroborate = hit.alias || cardinal || hit.crossLine
      const evidence = !corroborate && repeated && (stable || final) ? 'repeat'
        : !corroborate && strong ? 'explicit' : 'corroborate'
      if ((stable || final) && (!this.sent || this.sent.evidence !== evidence)) {
        this.sent = cue = { ...reference, evidence, final }
      }
    }
    if (final) {
      this.chapterDraft = undefined
      this.chapterSent = false
      const name = trailingName(words)
      this.trailing = name ? { name, ms } : undefined
      this.previous = hit ? { mention: hit, ms } : undefined
      this.pending = this.sent = undefined
    }
    return cue
  }
}
