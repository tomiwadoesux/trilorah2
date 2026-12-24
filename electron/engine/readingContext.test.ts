import { afterAll, describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { focusPassage, ReadingContext } from './readingContext'
import type { RecognitionCandidate } from './suggestionTracker'
import { readVersePreview } from './verseDelivery'

const db = new DatabaseSync('bible.db', { readOnly: true })
afterAll(() => db.close())
function passage(reference: string, version = 'KJV') {
  return readVersePreview(db as unknown as Parameters<typeof readVersePreview>[0], reference, version)!
}
const john = passage('John 11:39-45')
const story: RecognitionCandidate = { book: 'John', chapter: 11, verse: 38, endVerse: 44, source: 'named' }
const verse: RecognitionCandidate = { book: 'John', chapter: 11, verse: 43, source: 'quote' }

describe('an existing reading', () => {
  it('keeps the original call through commentary and silently locates verse 43', () => {
    const context = new ReadingContext()
    context.stage(john, 0)
    expect(context.observe('He simply said, Lazarus, come forth.', null, 40_000)?.verse).toBe(43)
    expect(context.covers(story, null, 40_000)).toBe(true)
    expect(context.covers(verse, null, 40_000)).toBe(true)
    expect(context.discussing(null, 70_000)).toBe(true)
    expect(context.discussing(null, 86_000)).toBe(false)
    expect(context.covers(verse, null, 110_000)).toBe(true)
    expect(context.covers(story, null, 131_000)).toBe(false)
    expect(john).toMatchObject({ verse: 39, endVerse: 45 })
  })
  it('holds a live selection independently from a second waiting preview until cleared', () => {
    const context = new ReadingContext()
    context.stage(passage('John 3:16'), 0)
    expect(context.covers(story, john, 600_000)).toBe(true)
    expect(context.covers({ ...verse, verse: 25 }, john, 600_000)).toBe(false)
    expect(context.covers(verse, null, 600_000)).toBe(false)
    expect(context.covers(story, passage('John 11:43'), 610_000)).toBe(true)
  })
  it('can miss words and still follow a reading, without treating generic talk as a match', () => {
    const context = new ReadingContext()
    const selection = passage('John 3:15-17')
    expect(context.observe('well Jesus answered and said unto him', selection)).toBeNull()
    expect(context.observe('he gave us his only Son', selection)?.verse).toBe(16)
    expect(context.observe('whosoever believeth in him should not perish', selection)).toBeNull()
    expect(context.observe('should not perish but have everlasting life', selection)?.verse).toBe(16)
    context.stage(null)
    expect(context.discussing(null)).toBe(false)
  })
})

describe('compact automatic suggestions', () => {
  it.each(['KJV', 'NKJV', 'BSB'])('targets Lazarus inside the story in %s', version => {
    const rows = passage('John 11:38-44', version).verses
    const quote = rows.find(row => row.verse === 43)!.text
    expect(focusPassage(story, rows, quote)).toMatchObject({ verse: 43, endVerse: null })
  })
  it('targets the short line, and offers the opening when only a title was named', () => {
    const rows = passage('John 11:38-44').verses
    expect(focusPassage(story, rows, 'he simply said Lazarus come forth')).toMatchObject({ verse: 43, endVerse: null })
    expect(focusPassage(story, rows, 'the raising of Lazarus')).toMatchObject({ verse: 38, endVerse: null })
  })
  it('retains an identified story range when the edition cannot support a narrower verse', () => {
    const candidate: RecognitionCandidate = { source: 'passage', book: 'Luke', chapter: 10, verse: 25, endVerse: 37 }
    const rows = passage('Luke 10:25-37').verses
    expect(focusPassage(candidate, rows, 'A Samaritan helped the man left beaten beside the road.')).toEqual(candidate)
  })
  it('includes only supported adjacent verses, with an absolute limit of three', () => {
    const rows = ['sowed seeds beside the river', 'gathered fruit among vines', 'returned home singing', 'climbed mountains together']
      .map((text, i) => ({ verse: 38 + i, text }))
    const heard = rows.map(r => r.text)
    expect(focusPassage(story, rows, heard.slice(0, 2).join(' '))).toMatchObject({ verse: 38, endVerse: 39 })
    expect(focusPassage(story, rows, heard.join(' '))).toMatchObject({ verse: 38, endVerse: 40 })
    expect(focusPassage(story, rows, [heard[0], heard[3]].join(' '))).toMatchObject({ verse: 38, endVerse: null })
  })
})
