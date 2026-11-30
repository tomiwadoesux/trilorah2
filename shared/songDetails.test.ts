import { describe, expect, it } from 'vitest'
import { cleanDetails, detailsOf, detailsPatch, isDirty, listToText, sectionsToCards, textToList } from './songDraft'

describe('song details in the editor', () => {
  const base = { title: 'Abide With Me', author: 'Lyte', sections: [{ label: 'Verse 1', lines: ['a'] }] }
  it('cleans the form the way the store would keep it', () => {
    expect(cleanDetails({ tags: [' Communion ', 'Communion', ''], songbook: '  ', number: ' 42 ', notes: undefined, lookId: 'look-1' }))
      .toEqual({ tags: ['Communion'], number: '42', lookId: 'look-1' })
    expect(cleanDetails(undefined)).toEqual({})
  })
  it('names every editable key in a patch so an emptied field clears, and names none when no details came', () => {
    expect(detailsPatch({ tags: ['x'], notes: ' Key of D ' })).toEqual({ tags: ['x'], songbook: '', number: '', notes: 'Key of D', alternateTitles: [], administrator: '', lookId: '' })
    expect(detailsPatch(undefined)).toEqual({})
  })
  it('reads a library song’s details and ignores the arrangement', () => {
    expect(detailsOf({ arrangement: [0, 1], tags: ['Evening'], songbook: 'Hymns', number: '7' })).toEqual({ tags: ['Evening'], songbook: 'Hymns', number: '7' })
    expect(detailsOf(null)).toEqual({})
  })
  it('counts a detail change as dirty, and two empty forms as the same', () => {
    const cards = sectionsToCards(base.sections)
    expect(isDirty(base, { title: base.title, author: base.author, cards })).toBe(false)
    expect(isDirty(base, { title: base.title, author: base.author, cards, details: { tags: [] , notes: '  ' } })).toBe(false)
    expect(isDirty(base, { title: base.title, author: base.author, cards, details: { lookId: 'look-1' } })).toBe(true)
    expect(isDirty({ ...base, details: { tags: ['Communion'] } }, { title: base.title, author: base.author, cards, details: { tags: ['Communion '] } })).toBe(false)
  })
  it('turns the one-line list fields into lists and back', () => {
    expect(textToList('Communion, Christmas;Easter\nFast')).toEqual(['Communion', 'Christmas', 'Easter', 'Fast'])
    expect(listToText(['a', 'b'])).toBe('a, b')
    expect(listToText(undefined)).toBe('')
  })
})
