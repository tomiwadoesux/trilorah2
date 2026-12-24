import { bookIdMap, bookNames } from '../data/books'
import type { BibleIndexEntry, QuoteMatch } from './quoteMatcher'

/** Use the already-open local Bible. Never read the provider chapter cache. */
export interface QuoteDatabase {
  prepare(sql: string): { iterate(): Iterable<unknown> }
}

type Row = { bookId: number; chapter: number; verse: number; text: string; version: string }

/** Align the numbering used in the bundled editions before checking ambiguity.
 * BBE counts a heading in Psalm 76 and splits the end of 3 John. WEB places
 * the closing doxology of Romans two chapters earlier. */
export function* additionalEnglish(db: QuoteDatabase, tokenize: (text: string) => string[]): Generator<BibleIndexEntry> {
  const rows = db.prepare(`SELECT Book AS bookId, Chapter AS chapter, Versecount AS verse,
    verse AS text, Version AS version FROM bible WHERE Version IN ('NKJV','NLT','WEB','ASV','BBE')`).iterate()
  for (const row of rows as Iterable<Row>) {
    const { bookId, text, version } = row
    const book = bookNames[bookId]
    if (!book || !text) continue
    let { chapter, verse } = row
    if (version === 'BBE' && bookId === bookIdMap.Psalms && chapter === 76) {
      if (verse === 1) continue
      verse--
    }
    if (version === 'WEB' && bookId === bookIdMap.Romans && chapter === 14 && verse >= 24) {
      chapter = 16
      verse++
    }
    if (version === 'BBE' && bookId === bookIdMap['3 John'] && verse === 15) verse = 14
    const words = tokenize(text)
    if (words.length) yield { ref: book + ' ' + chapter + ':' + verse, bookId, chapter, verse, words, rawWords: words }
  }
}

/** Spoken chapter/verse numbers never pass through this conversion. */
export function quoteForVersion(match: QuoteMatch, version: string): QuoteMatch {
  const { bookId } = match
  let { chapter, verse } = match
  if (version === 'WEB' && bookId === bookIdMap.Romans && chapter === 16 && verse >= 25) {
    chapter = 14
    verse--
  } else if (version === 'BBE' && bookId === bookIdMap.Psalms && chapter === 76) verse++
  else if (version === 'BBE' && match.closingGreeting) verse = 15
  else return match
  return { ...match, chapter, verse, ref: bookNames[bookId] + ' ' + chapter + ':' + verse }
}

// Allow a small number of changes in a well-supported quotation. In
// particular, never erase negation, subjects, connecting words or word order.
const families = [
  'give gives given gave giving giveth', 'say says said saying saith', 'speak speaks spoke spoken spake speaketh',
  'hear hears heard hearing heareth', 'see sees seen seeth', 'know knows knew known knoweth',
  'believe believes believed believeth', 'love loves loved loveth', 'come comes came cometh',
  'go goes went gone goeth', 'take takes took taken taketh', 'keep keeps kept keepeth',
  'seek seeks sought seeketh', 'find finds found findeth', 'teach teaches taught teacheth',
  'forgive forgives forgave forgiven forgiveth', 'do does did done doth', 'have has had hath',
  'make makes made maketh', 'lead leads led leadeth', 'restore restores restored restoreth',
  'walk walks walked walketh', 'turn turns turned turneth', 'answer answers answered answereth',
  'bring brings brought bringeth', 'follow follows followed followeth', 'live lives lived liveth',
  'you thee thou ye', 'your thy thine', 'to unto', 'whoever whosoever', 'always evermore',
]
const forms = new Map<string, number>()
families.forEach((family, id) => {
  for (const word of family.split(' ')) forms.set(word, id)
})
export function sameEnglishForm(left: string, right: string): boolean {
  const id = forms.get(left)
  return id !== undefined && id === forms.get(right)
}
