import { DatabaseSync } from 'node:sqlite'
import { afterAll, describe, expect, it } from 'vitest'
import { bookIdMap } from '../data/books'
import { createVerseLookup } from '../data/verseLookup'
import { SpokenReferenceResolver, type ResolvedReference } from './referenceResolver'

const prayer = 'The LORD is good, a strong hold in the day of trouble; and he knoweth them that trust in him.'
const reading = { book: null, chapter: null, currentVerse: null, isRange: false }
const db = new DatabaseSync('bible.db', { readOnly: true })
afterAll(() => db.close())
const bible = createVerseLookup(db, ['KJV', 'BSB', 'NKJV'])
function listen(texts: (book: string, chapter: number, verse: number) => string[] =
  (book, ch, v) => book === 'Nahum' && ch === 1 && v === 7 ? [prayer] : []) {
  const out: ResolvedReference[] = []
  let time = 10000
  const r = new SpokenReferenceResolver(d => out.push(d), {
    now: () => time, bareBookGate: () => false,
    verseExists: bible.verseExists,
    verseTexts: texts
  })
  return { r, out, say: (s: string, final = true) => r.process(s, final), wait: (ms: number) => { time += ms } }
}

const nahum = { book: 'Nahum', chapter: 1, verse: 7 }
describe('verse before chapter', () => {
  it.each(Object.keys(bookIdMap))('recognizes an explicit call in %s', book => {
    const { out, say } = listen()
    say('Look at verse two of ' + book + ' chapter one')
    expect(out).toMatchObject([{ book, chapter: 1, verse: 2, explicitBook: true }])
  })

  it.each(['verse 7 Nahum 1', 'look at verse 7 Nahum chapter one', 'verse seven from Na hum chapter 1',
    'look at verse number 7 in the book of Nahum chapter number one',
    'In American English they say Nahum and in British English Nahum look at verse seven Nahum chapter one',
    'verse 7 Nay hoom chapter 1', 'Nahum verse 7 chapter one', 'Luke at verse seven Nahum chapter 1'])(
    'does not borrow the previous book for %s', text => {
      const { out, say } = listen()
      say('John chapter three verse sixteen')
      say(text)
      expect(out).toMatchObject([{ book: 'John', chapter: 3, verse: 16 }, nahum])
    })

  it('keeps a spoken range and does not fill in verse one', () => {
    const { out, say } = listen()
    say('verses twenty three through verse twenty six in Ezekiel chapter thirty four')
    expect(out).toMatchObject([{ book: 'Ezekiel', chapter: 34, verse: 23, endVerse: 26 }])
  })

  it('treats the verse number before John separately from a book ordinal', () => {
    const { out, say } = listen()
    say('verse one John chapter three')
    say('verse one of First John chapter two')
    expect(out).toMatchObject([{ book: 'John', chapter: 3, verse: 1 }, { book: '1 John', chapter: 2, verse: 1 }])
  })

  it('keeps an unfinished chapter open despite an independently heard verse', () => {
    const { r, out, say } = listen()
    r.processNumber({ verse: 4, evidence: 'single' }, reading)
    say('verse four of Psalm chapter twenty', false)
    expect(out).toEqual([])
    say('verse four of Psalm chapter twenty three')
    expect(out).toMatchObject([{ book: 'Psalms', chapter: 23, verse: 4 }])
  })

  it('does not fire against John while the new title is still coming', () => {
    const { r, say, out } = listen()
    say('John chapter three verse sixteen')
    r.processNumber({ verse: 7, evidence: 'single' }, { book: 'John', chapter: 3, currentVerse: 16, isRange: false })
    say('look at verse seven', false)
    say('look at verse seven of', false)
    say('look at verse seven of Nahum', false)
    expect(out).toHaveLength(1)
    say('look at verse seven of Nahum chapter one')
    expect(out).toMatchObject([{ book: 'John', verse: 16 }, nahum])
  })

  it('keeps a verified address through a garbled revision in the same utterance only', () => {
    const { r, out, say } = listen()
    r.processNumber({ verse: 7, evidence: 'single' }, reading)
    say('Look at verse 7. Nahum 1', false)
    r.processBookCue({ book: 'Nahum', chapter: 1 })
    say('Luke at verse 7, Nahum chapter 1, verse', false)
    say('1 Luke 7, Nahum chapter 1, verse 11.')
    expect(out).toMatchObject([nahum])
    say('sorry Nahum chapter 1 verse 11')
    expect(out).toMatchObject([nahum, { book: 'Nahum', chapter: 1, verse: 11 }])
  })

  it('lets a clear revision replace a draft even with matching numbers', () => {
    const { r, out, say } = listen()
    r.processNumber({ verse: 7, evidence: 'single' }, reading)
    r.processBookCue({ book: 'Nahum', chapter: 1 })
    say('look at verse 7 Nahum chapter 1', false)
    say('no Nahum chapter 1 verse 11')
    expect(out).toMatchObject([{ book: 'Nahum', chapter: 1, verse: 11 }])
  })

  it('does not generate a reference for an impossible chapter or verse', () => {
    const { out, say } = listen()
    say('verse seven of Nahum chapter 4')
    say('verse 101 of Nahum chapter 2')
    expect(out).toEqual([])
  })
})

describe('book and verse with missing chapter', () => {
  it.each([
    [1, 'a stronghold in the day of distress'],
    [2, 'her maidservants moan like doves and beat upon their breasts'],
    [3, 'Nineveh is laid waste who will bemoan her']
  ] as const)('finds chapter %i from installed wording without defaulting to one', (chapter, words) => {
    const { say, out } = listen(bible.verseTexts)
    say('Nahum verse seven')
    expect(out).toHaveLength(0)
    say(words)
    expect(out).toMatchObject([{ ...nahum, chapter }])
  })
  it('waits through a common phrase and resolves on a distinctive continuation', () => {
    const { r, out, say } = listen()
    say('John 3:16')
    say('Nahum verse 7')
    expect(r.awaitingChapter).toBe(true)
    say('The Lord is good')
    expect(out).toHaveLength(1)
    say('a stronghold in the day of trouble', false)
    say('a stronghold in the day of trouble')
    expect(out).toMatchObject([{ book: 'John', verse: 16 }, nahum])
    expect(r.awaitingChapter).toBe(false)
  })

  it('protects the next line from jumping to an old book and survives a partial revision', () => {
    const { r, out, say } = listen()
    say('John chapter 3 verse 16')
    say('Nahum')
    expect(r.awaitingChapter).toBe(true)
    say('verse 8', false)
    say('verse 7')
    expect(out).toHaveLength(1)
    say('chapter one')
    expect(out).toMatchObject([{ book: 'John', verse: 16 }, nahum])
  })

  it('ignores a pronunciation digression, then resolves a fresh verse-first request', () => {
    const { out, say, wait } = listen()
    say('Nahum verse 7 the Lord is good')
    say('how do you pronounce Nahum in American English')
    wait(18000)
    say('in British English they say Nahum')
    expect(out).toEqual([])
    say('look at verse seven Nahum chapter one')
    expect(out).toMatchObject([nahum])
  })

  it('does not choose between two chapters containing the same quotation', () => {
    const { out, say } = listen((_, ch) => ch < 3 ? [prayer] : [])
    say('Nahum verse seven ' + prayer)
    expect(out).toEqual([])
    say('chapter two')
    expect(out).toMatchObject([{ book: 'Nahum', chapter: 2, verse: 7 }])
  })

  it.each([['Nahum', 'verse seven', 'chapter 1'], ['Nahum verse seven', 'chapter 1'],
    ['look at verse 7', 'Nahum', 'chapter 1'], ['look at verse seven', 'Nahum chapter one']])(
    'joins adjacent lines starting with %s', (...lines) => {
      const { out, say } = listen()
      lines.forEach(line => say(line))
      expect(out.filter(v => v.book && v.chapter)).toMatchObject([nahum])
    })

  it('cancels stale, replaced or discarded fragments', () => {
    const { out, r, say, wait } = listen()
    say('Nahum verse 7')
    wait(15000)
    say(prayer)
    say('Nahum verse 7')
    r.discardPartial()
    say(prayer)
    say('Nahum verse 7')
    say('John 3:16')
    say(prayer)
    expect(out).toMatchObject([{ book: 'John', verse: 16 }])
  })
})
