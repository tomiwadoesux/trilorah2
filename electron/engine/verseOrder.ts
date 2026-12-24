import { bookIdMap } from '../data/books'
import { CHAPTER_COUNTS } from '../../shared/chapterCounts'
import { parseSpokenNumber } from '../../shared/spokenNumbers'
import { verseToText } from '../../shared/scriptureText'

type Mention = { canonical: string; start: number; end: number }
type Fragment = { book?: string; verse: number; endVerse?: number; at: number; words: string[] }
type OrderedCall = { book: string; chapter: number; verse: number; endVerse?: number; closed: boolean }
type Texts = (book: string, chapter: number, verse: number) => string[]
const marker = (word: string) => word === 'verse' || word === 'verses'
const joins = new Set(['of', 'in', 'from'])
const pronunciation = /\b(?:pronounce|pronounces|pronounced|pronouncing|pronunciation|american english|british english)\b/
const weak = new Set('the and with his him they their for that this then unto said says saith lord god jesus christ was from shall them are you your'.split(' '))

/** An explicit number can precede its book. Do not attach it to an
 * earlier chapter, or forward an unanchored verse as a completed call. */
export class VerseOrder {
  private pending?: Fragment
  private candidates?: { book: string; verse: number; texts: string[][] }
  private draft?: OrderedCall
  waiting = false

  reset() {
    this.pending = this.candidates = this.draft = undefined
    this.waiting = false
  }

  /** Compare only the named verse in each chapter. Index its distinctive
   * five-word spans once, even if many interim revisions follow. */
  private chapterFromWords(book: string, verse: number, words: string[], lookup?: Texts) {
    if (!lookup || words.length < 5) return
    const spans = (w: string[]) => {
      const result: string[] = []
      for (let i = 0; i + 5 <= w.length; i++) {
        const run = w.slice(i, i + 5)
        if (new Set(run.filter(x => x.length >= 3 && !weak.has(x))).size >= 2) result.push(run.join(' '))
      }
      return result
    }
    const heard = spans(words)
    if (!heard.length) return
    if (this.candidates?.book !== book || this.candidates.verse !== verse) {
      const texts = Array.from({ length: CHAPTER_COUNTS[bookIdMap[book]] }, (_, i) =>
        lookup(book, i + 1, verse).flatMap(text => spans(verseToText(text).toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? [])))
      this.candidates = { book, verse, texts }
    }
    const wanted = new Set(heard)
    let result: number | undefined
    for (const [i, spans] of this.candidates.texts.entries()) {
      if (!spans.some(s => wanted.has(s))) continue
      if (result) return // two chapters fit
      result = i + 1
    }
    return result
  }

  /** Return null to hold an incomplete named address, undefined to leave
   * the ordinary chapter-first / standalone-verse parser in charge. */
  read(words: string[], books: Mention[], final: boolean, now: number, lookup?: Texts,
    agreement?: { verse: number; book: string; chapter: number }, adjacentBook?: string | null): OrderedCall | null | undefined {
    this.waiting = false
    const prior = this.pending
    if (final) this.pending = undefined
    const draft = this.draft
    this.draft = undefined
    const last = books.at(-1)
    const book = last?.canonical
    // A draft "look at verse 7, Nahum chapter 1" can become "Luke 7,
    // Nahum chapter 1 verse 11". Only hold the independently confirmed
    // address through a malformed revision of that very same utterance.
    if (draft && agreement && draft.book === agreement.book && draft.chapter === agreement.chapter &&
        draft.verse === agreement.verse && book === draft.book && last && books.length === 2 &&
        books[0].start === 1 && /^\d+$/.test(words[0]) && words[books[0].end] === String(draft.verse) &&
        last.start === books[0].end + 1 &&
        words[last.end] === 'chapter' && parseSpokenNumber(words, last.end + 1)?.value === draft.chapter) {
      if (!final) this.draft = draft
      return draft
    }
    const match = this.parse(words, books, prior, now, adjacentBook)
    if (!match) return
    const { fragment, chapter, rest } = match
    if (!fragment.book) {
      if (final) this.pending = fragment
      // "Look at verse seven [of ...]" can still introduce a new book.
      // Do not let the number listener attach the draft to an old chapter.
      if (joins.has(words[words.length - 1]) ||
          (!final && /\b(?:look|looking) at verse/.test(words.join(' ')))) {
        this.waiting = true
        return null
      }
      return
    }
    const name = fragment.book
    const count = CHAPTER_COUNTS[bookIdMap[name]]
    if (!count) return
    const reading = [...fragment.words, ...rest].slice(0, 36)
    const resolved = chapter ?? (count === 1 ? 1 : this.chapterFromWords(name, fragment.verse, reading, lookup))
    if (!resolved) {
      if (final && reading.length < 36) this.pending = { ...fragment, words: reading }
      this.waiting = true
      return null
    }
    if (resolved > count || resolved < 1 || fragment.verse < 1 || (fragment.endVerse && fragment.endVerse < fragment.verse)) return null
    const result = { book: name, chapter: resolved, verse: fragment.verse, endVerse: fragment.endVerse,
      closed: !chapter || rest.length > 0 }
    if (!final && chapter) this.draft = result
    return result
  }

  private parse(words: string[], books: Mention[], prior: Fragment | undefined, now: number, adjacentBook?: string | null):
    { fragment: Fragment; chapter?: number; rest: string[] } | undefined {
    const last = books.at(-1)
    const repeatedName = last && books.length > 1 && !words.slice(0, last.start).includes('chapter') &&
      books.slice(0, -1).every(b => b.canonical === last.canonical && !parseSpokenNumber(words, b.end))
    // One continuous line can contain both the aside and a fresh call.
    const at = repeatedName ? words.findIndex((w, i) => i >= books[books.length - 2].end && marker(w)) : words.findIndex(marker)
    const after = (fragment: Fragment, start: number) => {
      const offset = words[start] === 'chapter' ? start + 1 + Number(words[start + 1] === 'number') : start
      const n = parseSpokenNumber(words, offset)
      const end = n ? offset + n.consumed : start
      if (n && parseSpokenNumber(words, end + Number(marker(words[end])))) return
      return { fragment, chapter: n?.value, rest: words.slice(end) }
    }
    if (at < 0) {
      if (!prior || now - prior.at > (prior.book ? 12000 : 4000)) return
      if (last) {
        if (books.length !== 1 || (last.start !== 0 && !(last.start === 1 && joins.has(words[0]))) ||
            (prior.book && prior.book !== last.canonical) ||
            (words[last.end] !== 'chapter' && last.end !== words.length)) return
        return after({ ...prior, book: last.canonical }, last.end)
      }
      if (!prior.book) return
      if (words[0] === 'chapter') return after(prior, 0)
      if (pronunciation.test(words.join(' '))) return
      return { fragment: prior, rest: words }
    }
    const numberAt = at + 1 + Number(words[at + 1] === 'number')
    const n = parseSpokenNumber(words, numberAt)
    if (!n || !n.value) return
    let pos = numberAt + n.consumed
    const fragment: Fragment = { verse: n.value, at: now, words: [] }
    if (['to','through','thru','and'].includes(words[pos])) {
      const next = pos + 1 + Number(marker(words[pos + 1]))
      const end = parseSpokenNumber(words, next)
      if (end && (words[pos] !== 'and' || end.value === n.value + 1)) {
        fragment.endVerse = end.value
        pos = next + end.consumed
      }
    }
    if (last?.start !== pos && parseSpokenNumber(words, pos)) return
    if (!last) {
      if (at === 0 && adjacentBook) {
        fragment.book = adjacentBook
        if (words[pos] === 'chapter') return after(fragment, pos)
        return { fragment, rest: words.slice(pos) }
      }
      // Remember only an adjacent, standalone call across a segment break.
      if ((pos === words.length || (pos + 1 === words.length && joins.has(words[pos]))) &&
          /^(?:(?:please|now|look at|looking at|read|in|from|the)(?: |$))*$/.test(words.slice(0, at).join(' '))) {
        return { fragment, rest: [] }
      }
      return
    }
    if (last.end === at && books.length === 1 && CHAPTER_COUNTS[bookIdMap[last.canonical]] > 1) {
      fragment.book = last.canonical
      if (words[pos] === 'chapter') return after(fragment, pos)
      return { fragment, rest: words.slice(pos) }
    }
    if (joins.has(words[pos])) pos++
    if (last.start === pos + 3 && words.slice(pos, pos + 3).join(' ') === 'the book of') pos += 3
    // "verse one John chapter three" uses "one" as the verse number.
    // "verse one of First John" has its own ordinal.
    if (last.start + 1 === pos && /^[123] John$/.test(last.canonical) && words[last.end] === 'chapter') {
      return after({ ...fragment, book: 'John' }, last.end)
    }
    if (last.start !== pos || words.slice(0, at).includes('chapter')) return
    if (books.length > 1 && !repeatedName && !(books.length === 2 && books[0].canonical === 'Luke' && words[books[0].end] === 'at')) return
    return after({ ...fragment, book: last.canonical }, last.end)
  }
}
