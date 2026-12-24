import { describe, expect, it } from 'vitest'
import type { BookCue } from '../asr/bookCues'
import { bookIdMap } from '../data/books'
import { CHAPTER_COUNTS } from '../../shared/chapterCounts'
import { namedVersionRequest, SpokenReferenceResolver, type ResolvedReference } from './referenceResolver'

function listen() {
  let now = 1_000_000
  const seen: ResolvedReference[] = []
  const r = new SpokenReferenceResolver(hit => seen.push(hit), {
    now: () => now,
    verseExists: (book, chapter, verse) => chapter > 0 && chapter <= CHAPTER_COUNTS[bookIdMap[book]] && verse >= 1 && verse <= 60,
  })
  return { r, seen, tick: (ms: number) => { now += ms } }
}
const call: BookCue = {
  book: 'Mark', chapter: 5, verse: 25, endVerse: 34, alias: false,
  explicitChapter: true, explicitVerse: true, final: false, evidence: 'corroborate'
}
const words = 'mark chapter five verse twenty five to thirty four'

describe('offline book listener', () => {
  it.each([true, false])('releases a matching draft once, audio first = %s', first => {
    const { r, seen } = listen()
    if (first) r.processBookCue(call)
    r.process(words, false)
    if (!first) r.processBookCue(call)
    expect(seen).toMatchObject([{ book: 'Mark', chapter: 5, verse: 25, endVerse: 34 }])
    r.process(words, true)
    expect(seen).toHaveLength(1)
  })

  it('does not authorize a conflicting book, chapter, verse, range or a stale result', () => {
    const { r, seen, tick } = listen()
    r.process(words, false)
    for (const change of [{ book: 'Amos' }, { chapter: 4 }, { verse: 24 }, { endVerse: 35 }, { endVerse: undefined }]) {
      expect(r.processBookCue({ ...call, ...change, evidence: 'repeat' }, true)).toBe(false)
    }
    tick(1600)
    r.processBookCue(call)
    r.discardPartial()
    r.process(words, false)
    expect(seen).toHaveLength(0)
  })

  it('can catch up from a repeated complete call but never from a single, an alias or invalid verse', () => {
    const { r, seen } = listen()
    const repeat = { ...call, evidence: 'repeat' as const }
    expect(r.processBookCue({ ...call, evidence: 'explicit', final: true }, true)).toBe(false)
    expect(r.processBookCue({ ...repeat, alias: true }, true)).toBe(false)
    expect(r.processBookCue({ ...repeat, endVerse: 99 }, true)).toBe(false)
    expect(r.processBookCue(repeat)).toBe(false)
    expect(r.processBookCue(repeat, true)).toBe(true)
    r.process(words, true)
    expect(seen).toHaveLength(1)
  })

  it.each([true, false])('recovers a missing introduction only with both explicit numbers, audio first = %s', first => {
    const { r, seen } = listen()
    const split: BookCue = { ...call, book: 'Isaiah', chapter: 40, verse: 28, endVerse: undefined, crossLine: true }
    r.process(words, true)
    r.process('Lukin as I say', true)
    r.process('chapter forty', true)
    if (first) r.processBookCue(split)
    r.process("I'm reading from verse 28", false)
    if (!first) r.processBookCue(split)
    expect(seen.at(-1)).toMatchObject({ book: 'Isaiah', chapter: 40, verse: 28 })
    r.process("I'm reading from verse twenty eight", true)
    expect(r.processNumber({ verse: 29, evidence: 'pair' }, {
      book: 'Isaiah', chapter: 40, currentVerse: 28, isRange: false
    })).toBe(true)
    expect(seen.at(-1)).toMatchObject({ book: 'Isaiah', chapter: 40, verse: 29 })
  })

  it('keeps a valid chapter even if the background recognizer heard a different name', () => {
    const { r, seen } = listen()
    r.process('Genesis chapter 39 verse 7', true)
    r.process('chapter forty', true)
    r.processBookCue({ ...call, book: 'Isaiah', chapter: 40, verse: 20, endVerse: undefined, crossLine: true })
    r.process('verse 20', true)
    expect(seen.at(-1)).toMatchObject({ book: 'Genesis', chapter: 40, verse: 20 })
  })

  it('keeps a range opener through an echo of the chapter', () => {
    const { r, seen } = listen()
    r.process('Psalm 30 I am reading from verse 4 Psalm 30', true)
    r.process('to five', false)
    r.process('to five Psalm thirty', true)
    expect(seen.at(-1)).toMatchObject({ book: 'Psalms', chapter: 30, verse: 4, endVerse: 5 })
  })
})


describe('reference precision during a reading', () => {
  it('uses both an introduction and a matching spoken chapter to recover a phonetic name', () => {
    const { r, seen } = listen()
    r.process('Isaiah chapter 40 verse 31', true)
    r.process("we're looking at Jerry Meyer", true)
    r.processBookCue({ book: 'Jeremiah', chapter: 33 })
    expect(seen).toHaveLength(1)
    r.process('chapter 33', true)
    r.process("and I'm looking at verse 3", true)
    expect(seen.at(-1)).toMatchObject({ book: 'Jeremiah', chapter: 33, verse: 3 })
  })

  it.each(['unrelated', 'book', 'chapter', 'stale', 'reset'])('rejects a weak chapter hint after %s', reason => {
    const { r, seen, tick } = listen()
    r.process('Isaiah chapter 40 verse 31', true)
    r.process(reason === 'unrelated' ? 'my friend Jerry Meyer' : "we're looking at Jerry Meyer", true)
    r.processBookCue({ book: reason === 'book' ? 'Genesis' : 'Jeremiah', chapter: reason === 'chapter' ? 32 : 33 })
    if (reason === 'stale') tick(6000)
    if (reason === 'reset') r.discardPartial()
    r.process('chapter 33', true)
    r.process('verse 3', true)
    expect(seen.at(-1)).toMatchObject({ book: 'Isaiah', chapter: 33, verse: 3 })
  })

  it('respects a quoted opening followed by an explicit chapter correction', () => {
    const seen: ResolvedReference[] = []
    const r = new SpokenReferenceResolver(d => seen.push(d), {
      verseTexts: (_, chapter) => [chapter === 34 ? 'I will bless the Lord at all times' : 'The transgression of the wicked']
    })
    r.process('Psalm thirty six verse one', true)
    r.process('I will bless the Lord at all times. 34 verse 1.', true)
    expect(seen.map(d => d.chapter)).toEqual([36, 34])
    r.process('and they were in the room. 35 verse 2.', true)
    expect(seen.at(-1)).toMatchObject({ chapter: 34, verse: 2 })
  })

  it('keeps an independently corroborated thirty when the draft changes to a descending thirteen', () => {
    const { r, seen } = listen()
    const line = 'Genesis chapter 25 verse 29 to verse '
    r.process(line + '30', false)
    r.processBookCue({ ...call, book: 'Genesis', chapter: 25, verse: 29, endVerse: 30 })
    r.process(line + '13 and Jacob', true)
    expect(seen).toMatchObject([{ book: 'Genesis', verse: 29, endVerse: 30 }])
  })

  it('requires a full new address before switching away from an existing preview for a version request', () => {
    const exists = (_book: string, _chapter: number, verse: number) => verse <= 46
    expect(namedVersionRequest('1 Kings chapter 18 verses 41 to 46, New Living Translation', exists))
      .toMatchObject({ book: '1 Kings', chapter: 18, verse: 41, endVerse: 46 })
    for (const request of ['read it in NLT', 'chapter 18 verse 41 NLT', '1 Kings 18 verse 41 to 49 NLT']) {
      expect(namedVersionRequest(request, exists)).toBeUndefined()
    }
  })
})

describe('an unstable repeated book in the middle of a sentence', () => {
  it('keeps a false start and an invented second book out of Preview', () => {
    const { r, seen } = listen()
    r.process('now in Mark 16 verse 13', false)
    r.process('now in Mark 6 verse 13 Mark 6 says', false)
    expect(seen).toHaveLength(0)
    r.process('now in Mark 6 verse 31 Mark 6 verse 31', false)
    expect(seen).toMatchObject([{ book: 'Mark', chapter: 6, verse: 31 }])
    r.process('now in Mark 6 verse 31 John 1 verse 31 says', false)
    r.process('now in Mark 6 verse 31 Jesus said', true)
    expect(seen).toHaveLength(1)
  })

  it('retains a real second book with the same verse number in the final', () => {
    const { r, seen } = listen()
    const line = 'Mark 6 verse 31 John 1 verse 31 says'
    r.process(line, false)
    expect(seen).toHaveLength(1)
    r.process(line, true)
    expect(seen.map(s => s.book)).toEqual(['Mark', 'John'])
  })
})

it('confirms a full English spoken range for every canonical book without waiting for the final', () => {
  const books = Object.keys(bookIdMap)
  expect(books).toHaveLength(66)
  for (const book of books) {
    const { r, seen } = listen()
    const spoken = book.toLowerCase().replace(/^([123]) /, (_, n) => ['', 'first ', 'second ', 'third '][Number(n)])
    const line = spoken + ' chapter one verse two to verse three'
    r.process(line, false)
    expect(seen, book).toEqual([])
    r.processBookCue({ ...call, book, chapter: 1, verse: 2, endVerse: 3 })
    expect(seen, book).toMatchObject([{ book, chapter: 1, verse: 2, endVerse: 3 }])
    r.process(line, true)
    expect(seen, book).toHaveLength(1)
  }
})

describe('names in ordinary speech and revised drafts', () => {
  it.each(['please give James two copies of the program', 'we gave John five minutes', 'Ruth three years later'])(
    'does not start the verse one timer for a count in "%s"', sentence => {
      const { r, seen } = listen()
      r.process(sentence, true)
      expect(seen).toHaveLength(0)
      r.process('James chapter two', true)
      expect(seen).toMatchObject([{ book: 'James', chapter: 2 }])
    })

  it.each(['match', 'conflict', 'reset', 'stale', 'missing'])('checks a revised book spelling with a %s cue', reason => {
    const { r, seen, tick } = listen()
    r.process('Nehemiah', false)
    r.process('Nehemiah chapter 11', false)
    if (reason !== 'missing') r.processBookCue({ book: 'Nehemiah', chapter: reason === 'conflict' ? 7 : 8 })
    if (reason === 'stale') tick(2000)
    if (reason === 'reset') r.discardPartial()
    r.process('Nahumiah chapter 8 verse 9', false)
    r.process('Nahumiah chapter 8 verse 10', true)
    expect(seen.some(d => d.book === 'Nehemiah' && d.chapter === 8 && d.verse === 10)).toBe(reason === 'match')
  })
})

it.each(['late agreement', 'wrong book', 'valid revision', 'stale', 'never heard'])(
  'handles a range confirmation after a revised endpoint, %s', scenario => {
    const { r, seen, tick } = listen()
    const line = 'Genesis chapter 25 verse 29 to verse '
    if (scenario !== 'never heard') {
      r.process(line + '30', false)
      tick(500)
      r.process(line + '30', false)
    }
    tick(scenario === 'stale' ? 1700 : 496)
    r.process(line + (scenario === 'valid revision' ? '31' : '13'), false)
    tick(9)
    const book = scenario === 'wrong book' ? 'Exodus' : 'Genesis'
    r.processBookCue({ ...call, book, chapter: 25, verse: 29, endVerse: 30 })
    if (scenario === 'late agreement') {
      r.process(line + '13 and Jacob', true)
      expect(seen).toMatchObject([{ book: 'Genesis', chapter: 25, verse: 29, endVerse: 30 }])
    } else expect(seen).toHaveLength(0)
  })
