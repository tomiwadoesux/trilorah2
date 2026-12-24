import { describe, expect, it } from 'vitest'
import { bookIdMap } from '../data/books'
import { BookCueTracker, bookGrammar } from './bookCues'

const scores = (text: string) => text.split(' ').map(() => ({ conf: 1 }))
const hear = (text: string) => new BookCueTracker().update(text, true, 1200, scores(text))

describe('offline scripture vocabulary', () => {
  it('exposes a complete, decodable spoken name for every book and keeps unknown speech available', () => {
    const grammar = bookGrammar()
    expect(grammar).toContain('[unk]')
    expect(new Set(grammar).size).toBe(grammar.length)
    const books = new Set<string>()
    for (const phrase of grammar.filter(p => p.endsWith(' chapter'))) {
      const cue = hear(phrase + ' one verse two')
      expect(cue, phrase).toMatchObject({ chapter: 1, verse: 2 })
      books.add(cue!.book)
    }
    expect([...books].sort()).toEqual(Object.keys(bookIdMap).sort())
    expect(grammar).toContain('psalm one hundred and nineteen')
    expect(grammar).toContain('verse one hundred and seventy six')
    expect(grammar).toContain('through thirty four')
    expect(grammar).toContain('from verses')
  })

  // The native model would discard unsupported words. These supported
  // forms were also checked with spoken samples using Vosk small US 0.15.
  it.each([
    ['hub back cook', 'Habakkuk'], ['hag guy', 'Haggai'], ['zachariah', 'Zechariah'],
    ['ga lay shins', 'Galatians'], ['philip eons', 'Philippians'], ['kuh law shins', 'Colossians'],
    ['first the salon eons', '1 Thessalonians'], ['second the salon eons', '2 Thessalonians']
  ])('decodes %s as %s only as supporting evidence', (spoken, book) => {
    expect(hear(spoken + ' chapter two verse three')).toMatchObject({
      book, chapter: 2, verse: 3, alias: true, evidence: 'corroborate'
    })
  })
})

describe('isolated chapter corroboration', () => {
  it('provides one stable chapter, without a verse, for a later independent check', () => {
    const tracker = new BookCueTracker()
    const line = 'one luke eight jeremiah chapter thirty three'
    expect(tracker.update(line, false, 0)).toBeUndefined()
    tracker.update(line, false, 255)
    expect(tracker.takeChapter()).toBeUndefined()
    expect(tracker.update(line, false, 256)).toBeUndefined()
    expect(tracker.takeChapter()).toEqual({ book: 'Jeremiah', chapter: 33 })
    expect(tracker.takeChapter()).toBeUndefined()
    tracker.update(line, true, 512)
    expect(tracker.takeChapter()).toBeUndefined()
  })

  it('does not emit a split compound and waits for the revised chapter to settle', () => {
    const tracker = new BookCueTracker()
    tracker.update('jeremiah chapter thirty', false, 0)
    tracker.update('jeremiah chapter thirty', false, 1200)
    expect(tracker.takeChapter()).toBeUndefined()
    tracker.update('jeremiah chapter thirty three', false, 1456)
    expect(tracker.takeChapter()).toBeUndefined()
    tracker.update('jeremiah chapter thirty three', true, 1712)
    expect(tracker.takeChapter()).toEqual({ book: 'Jeremiah', chapter: 33 })
    tracker.update('isaiah chapter forty', false, 3000)
    tracker.update('isaiah chapter forty', true, 3256)
    expect(tracker.takeChapter()).toEqual({ book: 'Isaiah', chapter: 40 })
  })

  it('retains full reference behavior when checking the chapter', () => {
    const tracker = new BookCueTracker()
    tracker.update('first john chapter three', false, 0)
    const text = 'first john chapter three verse sixteen'
    expect(tracker.update(text, true, 256, scores(text))).toMatchObject({ book: '1 John', chapter: 3, verse: 16 })
    expect(tracker.takeChapter()).toEqual({ book: '1 John', chapter: 3 })
  })

  it.each(['jeremiah thirty three', 'chapter thirty three', 'jeremiah [unk] chapter thirty three',
    'one john chapter three', 'zachariah chapter two', 'first john chapter nine',
    'john chapter two luke chapter eight'])('does not carry "%s"', text => {
    const tracker = new BookCueTracker()
    tracker.update(text, false, 0)
    tracker.update(text, true, 512)
    expect(tracker.takeChapter()).toBeUndefined()
  })
})

describe('offline book and chapter listener', () => {
  it('corroborates the paused Isaiah call without treating the carried name as standalone evidence', () => {
    const tracker = new BookCueTracker()
    expect(tracker.update('luke eighteen isaiah', true, 3840)).toBeUndefined()
    const line = 'chapter forty hundred and from verse twenty eight'
    expect(tracker.update('chapter forty', false, 5376)).toBeUndefined()
    expect(tracker.update(line, false, 7936)).toBeUndefined()
    expect(tracker.update(line, false, 8192)).toMatchObject({
      book: 'Isaiah', chapter: 40, verse: 28, crossLine: true, evidence: 'corroborate'
    })
    expect(tracker.update(line, true, 9216, scores(line))).toBeUndefined()
    expect(tracker.update('chapter forty verse twenty nine', true, 10000)).toBeUndefined()
  })

  it('keeps the entire trailing name and never upgrades a split call from word scores alone', () => {
    const tracker = new BookCueTracker()
    tracker.update('[unk] first john', true, 0)
    const line = 'chapter four [unk] from verses seven to eight'
    expect(tracker.update(line, true, 1500, scores(line))).toMatchObject({
      book: '1 John', chapter: 4, verse: 7, endVerse: 8, crossLine: true, evidence: 'corroborate'
    })
  })

  it.each([
    'forty verse twenty eight', '[unk] chapter forty verse twenty eight',
    'chapter forty and from twenty eight', 'chapter forty eleven verse twenty eight',
    'chapter forty [unk] one verse twenty eight', 'chapter forty [unk] and in the verse twenty eight',
    'chapter forty john verse twenty eight', 'chapter one hundred and from verse twenty eight'
  ])('refuses unsafe continuations after “Isaiah” → "%s"', line => {
    const tracker = new BookCueTracker()
    tracker.update('isaiah', true, 0)
    expect(tracker.update(line, true, 2000)).toBeUndefined()
  })

  it('does not attach a chapter to an interrupted, stale or partial name', () => {
    for (const reason of ['interrupted', 'stale', 'partial', 'non-terminal']) {
      const tracker = new BookCueTracker()
      tracker.update(reason === 'non-terminal' ? 'isaiah [unk]' : 'isaiah', reason !== 'partial', 0)
      if (reason === 'interrupted') tracker.update('[unk]', true, 500)
      expect(tracker.update('chapter forty verse twenty eight', true, reason === 'stale' ? 10_000 : 2500)).toBeUndefined()
    }
  })

  it('waits for stable numbers, then upgrades a range without considering drafts a repetition', () => {
    const tracker = new BookCueTracker()
    const start = '[unk] mark chapter five from verse twenty'
    const range = start + ' five to thirty four'
    expect(tracker.update(start, false, 0)).toBeUndefined()
    expect(tracker.update(start, false, 512)).toBeUndefined()
    expect(tracker.update(start + ' five', false, 768)).toBeUndefined()
    expect(tracker.update(start + ' five to', false, 1024)).toMatchObject({
      book: 'Mark', chapter: 5, verse: 25, evidence: 'corroborate', explicitChapter: true, explicitVerse: true
    })
    expect(tracker.update(range, false, 1280)).toBeUndefined()
    expect(tracker.update(range, false, 1536)).toMatchObject({ endVerse: 34, evidence: 'corroborate' })
    expect(tracker.update(range, false, 2100)).toBeUndefined()
    expect(tracker.update(range, true, 2500, scores(range))).toMatchObject({
      book: 'Mark', chapter: 5, verse: 25, endVerse: 34, evidence: 'explicit', final: true
    })
  })

  it('requires scores for each word of a standalone explicit final', () => {
    const text = '[unk] john chapter eleven verses thirty nine through forty five'
    const results = scores(text)
    results[0].conf = .1
    expect(new BookCueTracker().update(text, true, 1000, results)?.evidence).toBe('explicit')
    for (let i = 1; i < results.length; i++) {
      const uncertain = results.map((s, j) => j === i ? { conf: .62 } : s)
      expect(new BookCueTracker().update(text, true, 1000, uncertain)?.evidence).toBe('corroborate')
    }
    expect(new BookCueTracker().update(text, true, 1000)?.evidence).toBe('corroborate')
  })

  it('requires agreement on the book, chapter, verse and range for repeated evidence', () => {
    const first = 'john chapter eleven from verses thirty nine to verse forty five'
    expect(hear(first + ' john eleven thirty nine through forty five')).toMatchObject({
      book: 'John', chapter: 11, verse: 39, endVerse: 45, evidence: 'repeat'
    })
    expect(hear(first + ' john eleven thirty nine through forty four')?.evidence).toBe('corroborate')
    expect(hear('amos chapter five from verse twenty five to thirty four mark five twenty five to thirty four'))
      .toMatchObject({ book: 'Mark', chapter: 5, verse: 25, endVerse: 34, evidence: 'corroborate' })
  })

  it('permits a short repeat across two utterances but expires an older match', () => {
    const tracker = new BookCueTracker()
    const text = 'john eleven verse twenty five'
    expect(tracker.update(text, true, 500)?.evidence).toBe('corroborate')
    expect(tracker.update('john eleven twenty five', true, 3000)?.evidence).toBe('repeat')
    expect(tracker.update('john eleven twenty five', true, 9200)?.evidence).toBe('corroborate')
  })

  it('keeps John distinct from First John and distrusts the “one John” homophone', () => {
    expect(hear('john chapter three verse sixteen')).toMatchObject({ book: 'John', evidence: 'explicit' })
    expect(hear('first john chapter three verse sixteen')).toMatchObject({ book: '1 John', evidence: 'explicit' })
    expect(hear('one john chapter three verse sixteen')?.evidence).toBe('corroborate')
    expect(hear('one john three sixteen one john three sixteen')?.evidence).toBe('corroborate')
    expect(hear('second john verse nine')).toMatchObject({ book: '2 John', chapter: 1, verse: 9 })
    expect(hear('jude four')).toMatchObject({ book: 'Jude', chapter: 1, verse: 4 })
    expect(hear('psalm one hundred and nineteen verse one hundred and seventy six'))
      .toMatchObject({ book: 'Psalms', chapter: 119, verse: 176 })
  })

  it.each([
    'mark my words', 'mark [unk] twenty five', 'job [unk] three sixteen',
    'john has three sons and sixteen grandchildren', 'verse twenty nine', 'one to nine',
    'one john verse twenty nine', 'first john chapter eleven verse twenty five', 'second john three verse four',
    'corinthians chapter three verse seven', 'mark chapter five', 'mark chapter five verse',
    'mark chapter seventeen verse one', 'john chapter zero verse two',
    'psalm thirty hundred and from verses four', 'mark six verse hundred',
    'genesis twenty five verse twenty nine two thirty', 'john eleven thirty nine to thirty'
  ])('does not turn "%s" into a book cue', text => {
    expect(hear(text)).toBeUndefined()
  })
})
