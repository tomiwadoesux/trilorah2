import { BOOKS, bookIdFromName } from '../../../lib/books'
import { verseToText } from '../../../../shared/scriptureText'
import { buildVerseSlides, type VerseSlide } from '../../../../shared/verseDisplay'

export const versions = [
  { value: 'KJV', label: 'KJV', hint: 'King James Version' },
  { value: 'WEB', label: 'WEB', hint: 'World English Bible' },
  { value: 'BSB', label: 'BSB', hint: 'Berean Standard Bible' },
]
export const books = BOOKS.map(name => name === 'Psalms' ? 'Psalm' : name)
export type Bible = Record<string, string[][][]>
export type Chapter = { book: number; chapter: number; version: string }
export type Reading = Chapter & {
  first: number
  last: number
  pages: VerseSlide[]
  slide: VerseSlide
  title: string
  range: string
}
export type Result = { item: Reading; openChapter?: boolean; heard?: string }
export type Direction = -1 | 1

export const chapterTitle = ({ book, chapter }: Chapter) => books[book] + ' ' + chapter
export const sameChapter = (a: Chapter, b: Chapter) =>
  a.book === b.book && a.chapter === b.chapter && a.version === b.version

export function sameSlide(a: Reading | null, b: Reading | null) {
  return !!a && !!b && sameChapter(a, b) && a.title === b.title &&
    a.slide.lines[0].text === b.slide.lines[0].text && a.slide.index === b.slide.index &&
    a.slide.total === b.slide.total && a.first === b.first && a.last === b.last
}

function turnPage(reading: Reading, slide: VerseSlide): Reading {
  return { ...reading, slide, title: slide.reference!.split(' · ')[0].replace('-', '–') }
}

export function announcement(title: string, message: string, sub: string): Reading {
  const slide = { lines: [{ version: '', text: message }], reference: sub, verseStart: 0, verseEnd: 0, index: 1, total: 1 }
  return { book: -1, chapter: 0, version: '', first: 0, last: 0, pages: [slide], slide, title, range: title }
}

const plain = (s: string) => s.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
const simplify = (s: string) => s.toLowerCase().replace(/^first/, '1').replace(/^second/, '2').replace(/^third/, '3').replace(/[\s.]/g, '')
function possibleBooks(input: string) {
  const key = simplify(input)
  if (!key) return []
  const name = bookIdFromName(key.replace(/^([123])/, '$1 '))
  const matches = books.flatMap((book, n) => simplify(book).startsWith(key) ? [n] : [])
  if (name && (!matches.includes(name.id) || simplify(name.name) === key)) return [name.id]
  return matches
}

// The same chapter data supplies lookup, spoken matches, and both navigators.
// All book indices are zero-based. Verse and chapter numbers are one-based.
export class Library {
  data: Bible
  indexes = new Map<string, [number, number, number, string][]>()

  constructor(data: Bible) {
    this.data = data
  }

  chapter(at: Chapter) {
    return this.data[at.version][at.book]?.[at.chapter] ?? []
  }

  read(at: Chapter, first: number, last = first, page = 0): Reading | null {
    const text = this.chapter(at)
    if (!text[first] || !text[last] || first > last) return null
    const verses = text.slice(first, last + 1).flatMap((line, i) =>
      line ? [{ verse: i + first, text: verseToText(line) }] : [])
    const { version, chapter, book } = at
    const pages = buildVerseSlides({ book: books[book], chapter, version }, verses, {
      breakOnVerse: false, showVerseNumbers: first !== last, referenceMode: 'each',
      showTranslation: true, maxWordsPerSlide: 44, maxVersesPerSlide: 3,
    })
    const range = chapterTitle(at) + ':' + first + (first === last ? '' : '–' + last)
    const slide = pages[Math.min(page, pages.length - 1)]
    return turnPage({ book, chapter, version, first, last, pages, slide, range, title: '' }, slide)
  }

  translate(reading: Reading, version: string) {
    if (reading.book < 0 || reading.version === version) return reading
    const result = this.read({ ...reading, version }, reading.first, reading.last)
    if (!result) return null
    // A new translation may wrap the reading onto different pages.
    const page = result.pages.find(s => s.verseEnd >= reading.slide.verseStart)
    if (page?.verseStart === reading.slide.verseStart && page.verseEnd === reading.slide.verseEnd) {
      return turnPage(result, page)
    }
    return this.read({ ...reading, version }, reading.slide.verseStart, reading.slide.verseEnd)
  }

  nextChapter(at: Chapter, step: Direction): Chapter | null {
    const all = this.data[at.version]
    let book = at.book
    let chapter = at.chapter + step
    if (chapter < 1) {
      book--
      if (!all[book]) return null
      chapter = all[book].length - 1
    } else if (chapter >= all[book].length) {
      book++
      if (!all[book]) return null
      chapter = 1
    }
    return { book, chapter, version: at.version }
  }

  adjacent(at: Reading, step: Direction, order: Reading[]) {
    if (at.book < 0) {
      const index = order.findIndex(item => sameSlide(item, at))
      return index < 0 ? null : order[index + step] ?? null
    }
    const page = at.pages[at.slide.index - 1 + step]
    if (page) return turnPage(at, page)
    const chapter = this.chapter(at)
    let n = (step < 0 ? at.slide.verseStart : at.slide.verseEnd) + step
    while (n > 0 && n < chapter.length) {
      if (chapter[n]) return this.read(at, n)
      n += step
    }
    const next = this.nextChapter(at, step)
    if (!next) return null
    const numbers = this.chapter(next).flatMap((s, i) => s ? [i] : [])
    return this.read(next, step === 1 ? numbers[0] : numbers[numbers.length - 1])
  }

  search(input: string, at: Chapter): Result[] {
    const q = input.trim().toLowerCase().replace(/[–—]/g, '-').replace(/\s+chapter\s+/, ' ')
      .replace(/\s+(?:verses?|vs?)\.?\s*/g, ':').replace(/\s+(?:through|to)\s+/g, '-')
    if (!q) return []
    const match = q.match(/^((?:[123]\s*)?[a-z.\s]+?)\s*(\d+)(?:\s*[:. ]\s*(\d*))?(?:\s*-\s*(\d*))?$/)
    const local = q.match(/^(?:(\d+)\s*[:.]\s*)?(\d+)(?:\s*-\s*(\d+))?$/)
    const ids = local ? [at.book] : possibleBooks(match?.[1] ?? q)
    const { version } = at
    if (ids.length) return ids.flatMap(book => {
      let chapter = Number(match?.[2] ?? local?.[1] ?? (local ? at.chapter : 1))
      let number = match?.[3] ?? local?.[2]
      if (match && number == null && this.data[version][book].length === 2) {
        number = String(chapter)
        chapter = 1
      }
      const position = { book, chapter, version }
      const first = number ? Number(number) : this.chapter(position).findIndex(Boolean)
      const last = Number(match?.[4] || local?.[3] || first)
      const item = this.read(position, first, last)
      return item ? [{ item, openChapter: !number }] : []
    })
    const phrase = plain(q)
    if (phrase.length < 2) return []
    let index = this.indexes.get(version)
    if (!index) {
      const entries: [number, number, number, string][] = []
      this.data[version].forEach((chapters, b) => chapters.forEach((verses, c) =>
        verses?.forEach((text, v) => { if (text) entries.push([b, c, v, plain(verseToText(text))]) })))
      index = entries
      this.indexes.set(version, entries)
    }
    const found = []
    for (const [book, chapter, n, text] of index) {
      if (text.includes(phrase)) found.push({ item: this.read({ book, chapter, version }, n)! })
      if (found.length === 100) break
    }
    return found
  }
}

