import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadLocalIndex } from '../../evals/reference-precision/local-index'
import { QuoteMatcher } from './quoteMatcher'
import { additionalEnglish, quoteForVersion } from './quoteWording'
import { DatabaseSync } from 'node:sqlite'

const engine = new QuoteMatcher()
beforeAll(() => { expect(loadLocalIndex(engine)).toBe(true) }, 30_000)
beforeEach(() => engine.reset())

function hear(text: string, isFinal = false) {
  engine.updateTranscript(text, isFinal)
  return engine.tryDetectQuotes()
}

// The real corpus is deliberate: an invented one-verse index cannot tell us
// whether a short phrase is distinctive or shared across many Bible passages.
describe('QuoteMatcher — distinctive fragments across the Bible', () => {
  it('waits through a shared introduction, even across a final, then recognizes the actual quotation', () => {
    expect(hear('and Jesus answered and said')).toEqual([])
    expect(hear('and Jesus answered and said unto them')).toEqual([])
    expect(hear('Jesus answered and said unto him', true)).toEqual([])
    expect(hear('verily verily I say unto thee')).toEqual([])
    expect(hear('verily verily I say unto thee except a man be born again')[0]?.ref).toBe('John 3:3')
  })

  it('never substitutes a fuzzy candidate for an exact phrase shared across verses', () => {
    expect(hear('of the children of israel for')).toEqual([])
    expect(hear('for thou art the god of')).toEqual([])
    expect(hear('for the children of israel have')).toEqual([])
  })

  it('keeps a shorter fuzzy fragment from outranking the exact quotation', () => {
    const result = hear('said to him this is the day about which the Lord said to you behold I')
    expect(result.map(hit => hit.ref)).toEqual(['1 Samuel 24:4'])
    expect(hear('said to him this is the day about which the Lord said to you behold I will deliver your enemy into your hand')).toEqual([])
    expect(engine.findQuotedVerse()?.ref).toBe('1 Samuel 24:4')
  })

  it('does not let earlier commentary revive a guess from shared wording', () => {
    hear('Please listen carefully to this next part', true)
    expect(hear('for the children of Israel have')).toEqual([])
    expect(hear('said to him this is the day about which the Lord said to you behold I')[0]?.ref).toBe('1 Samuel 24:4')
  })

  it('allows exact evidence across a sentence break to resolve shared words', () => {
    const matcher = new QuoteMatcher()
    matcher.loadEntries(['north', 'south'].map((side, index) => ({
      ref: 'Test 1:' + (index + 1), bookId: 0, chapter: 1, verse: index + 1,
      words: [side, 'of', 'the', 'river', 'stood', 'three', 'shepherds', 'watching']
    })))
    matcher.updateTranscript('listen closely north', true)
    matcher.updateTranscript('of the river stood three shepherds watching', false)
    expect(matcher.findQuotedVerse()?.verse).toBe(1)
  })

  it('waits when other editions reveal a parallel between Matthew and Mark', () => {
    expect(hear('the spirit indeed is willing but the flesh is weak')).toEqual([])
    expect(engine.waitingForContext).toBe(true)
    expect(hear('the spirit truly is ready but the flesh is weak')[0]?.ref).toBe('Mark 14:38')
    expect(engine.waitingForContext).toBe(false)
  })

  it('waits when two verses have the same exact words', () => {
    const matcher = new QuoteMatcher()
    matcher.loadEntries(['night', 'morning'].map((word, index) => ({
      ref: 'Luke 1:' + (index + 1), bookId: 41, chapter: 1, verse: index + 1,
      words: ['the', 'bold', 'shepherd', 'watched', 'his', 'sheep', 'all', word]
    })))
    matcher.updateTranscript('the bold shepherd watched his sheep all', false)
    expect(matcher.findAllQuotedVerses()).toEqual([])
    matcher.updateTranscript('the bold shepherd watched his sheep all night', true)
    expect(matcher.findQuotedVerse()?.verse).toBe(1)
  })

  it('switches local wording without mixing previous transcript context or losing English', () => {
    const phrase = 'los viajeros cantaron alegremente por las montañas al amanecer'
    const spanish = vi.fn(() => [{ bookId: 42, chapter: 3, verse: 16, text: phrase }])
    try {
      engine.setServiceBible('RVR', spanish)
      engine.setServiceBible('RVR', spanish)
      expect(spanish).toHaveBeenCalledTimes(1)
      expect(hear(phrase)[0]?.ref).toBe('John 3:16')
      const chinese = '大家在绿色的山谷里一起唱歌'
      engine.setServiceBible('CUV', () => [{ bookId: 41, chapter: 2, verse: 8, text: [...chinese].join(' ') }])
      expect(engine.findQuotedVerse()).toBeNull()
      expect(hear(phrase)).toEqual([])
      expect(hear(chinese)[0]?.ref).toBe('Luke 2:8')
    } finally {
      engine.setServiceBible(null, () => [])
    }
    expect(hear(phrase)).toEqual([])
    expect(hear('for god so loved')[0]?.ref).toBe('John 3:16')
  })

  it('waits for stronger evidence before offering a different Spanish passage', () => {
    try {
      engine.setServiceBible('RVR', () => [
        { bookId: 52, chapter: 1, verse: 9, text: 'la presencia del Señor y por la gloria de su potencia' },
        { bookId: 41, chapter: 2, verse: 9, text: 'el ángel del Señor vino sobre ellos y la claridad de Dios los cercó de resplandor y tuvieron gran temor' },
      ])
      expect(hear('un ángel del Señor y la gloria del Señor los rodeó', true)).toEqual([])
      expect(hear('de resplandor y tuvieron gran temor', true)[0]?.ref).toBe('Luke 2:9')
    } finally {
      engine.setServiceBible(null, () => [])
    }
  })

  it.each([
    ['Jesus wept', 'John 11:35'],
    ['pray without ceasing', '1 Thessalonians 5:17'],
    ['rejoice evermore', '1 Thessalonians 5:16'],
  ])('recognizes the complete, corpus-verified short verse: %s', (text, reference) => {
    expect(hear(text)).toMatchObject([{ ref: reference, confidence: 1 }])
  })

  it('recognizes the opening before the whole sentence or ASR final', () => {
    expect(hear('For God so')).toEqual([])
    expect(hear('For God so loved')[0]).toMatchObject({ ref: 'John 3:16', confidence: 1, matchedWords: 4 })
  })

  it('passes along the aligned phrase across chunks without surrounding commentary', () => {
    hear('listen closely, for God so', true)
    expect(hear('loved the world that he gave his only begotten Son')[0]).toMatchObject({
      ref: 'John 3:16', phrase: 'for god so loved the world that he gave his only begotten son'
    })
  })

  it('allows a spoken recipient in a unique phrase without dropping negations or choosing from a fragment', () => {
    expect(hear('He gave us his Son')).toEqual([])
    expect(hear('He gave not his only Son')).toEqual([])
    expect(hear('He gave us his only daughter')).toEqual([])
    expect(hear('He gave us his only Son')[0]).toMatchObject({ ref: 'John 3:16', phrase: 'he gave us his only son' })
  })

  it('does not let one shared pronoun pull a fresh quotation back into the previous verse', () => {
    hear('Jesus answered and said unto him', true)
    expect(hear('verily verily i say unto thee except a man be born again', true)[0]).toMatchObject({
      ref: 'John 3:3', phrase: 'verily verily i say unto thee except a man be born again'
    })
    expect(hear('he gave us his only son', true)[0]?.ref).toBe('John 3:16')
  })

  it.each([
    ['his only begotten son that whosoever believeth in him', 'John 3:16'],
    ['should not perish but have everlasting life', 'John 3:16'],
    ['whoso offereth praise glorifieth me', 'Psalms 50:23'],
    ['the heavens declare the glory of god', 'Psalms 19:1'],
    ['a soft answer turneth away wrath', 'Proverbs 15:1'],
    ['the harvest is past the summer is ended', 'Jeremiah 8:20'],
    ['listen church this matters lean not unto thine own understanding because your situation does not tell the whole story', 'Proverbs 3:5'],
    ['all scripture is God breathed and is useful for instruction', '2 Timothy 3:16'],
    ['no weapon formed against you will prosper', 'Isaiah 54:17'],
    ['watch ye and pray lest ye enter into temptation the spirit truly is ready', 'Mark 14:38'],
    ['how is it that ye have no faith', 'Mark 4:40'],
  ])('finds beginning, middle, or ending words: %s', (text, reference) => {
    expect(hear(text)[0]?.ref).toBe(reference)
  })

  it.each([
    'the lord is good',
    'he stood up in front of everyone and said I was wrong please forgive me',
    'he left everything behind and moved to another country to start again',
    'somebody here is about to receive a miracle in their finances',
    'we are believing God for a new building by the end of this year',
    'he said unto them',
    'and it came to pass',
    'Jesus said to the people',
    'I have a meeting today and I want you to give me some time',
    'the meeting will start after the children finish their meal',
    'for God so hated the world',
    'all things work together when the team practices',
    'john explained that david borrowed a sword before the baseball game',
    'be kind',
    'Jesus slept',
    'Jesus wep',
    'pray without seating',
  ])('waits on generic, unrelated, or insufficiently supported speech: %s', (text) => {
    expect(hear(text)).toEqual([])
  })
})

describe('QuoteMatcher — recognition errors', () => {
  it.each([
    'for God so luved the world',
    'his only begoten son that whosoever believeth in him',
    'the heavens declair the glory of god',
    'should not perish but have everlasting lfie',
  ])('tolerates one spelling/ASR word error: %s', (text) => {
    expect(hear(text)[0]?.ref).toBe(text.startsWith('the heavens') ? 'Psalms 19:1' : 'John 3:16')
  })

  it.each([
    'for God loved the world that he gave',
    'his only son that whosoever believeth in him',
    'not perish but everlasting life',
    'the heavens clearly declare the glory of God',
  ])('tolerates an omitted or extra word: %s', (text) => {
    expect(hear(text)[0]?.ref).toBe(text.startsWith('the heavens') ? 'Psalms 19:1' : 'John 3:16')
  })

  it('requires more evidence before guessing from a damaged tiny fragment', () => {
    expect(hear('for God so luved')).toEqual([])
  })

  it('does not choose between equally plausible fuzzy verses', () => {
    const matcher = new QuoteMatcher()
    matcher.loadEntries([
      { ref: 'First 1:1', bookId: 0, chapter: 1, verse: 1, words: ['the', 'bold', 'shepherd', 'watched', 'his', 'sheep', 'all', 'night'] },
      { ref: 'Second 1:1', bookId: 1, chapter: 1, verse: 1, words: ['the', 'kind', 'shepherd', 'watched', 'his', 'sheep', 'all', 'night'] },
    ])
    matcher.updateTranscript('the old shepherd watched his sheep all night', false)
    // The shared long exact ending is legitimate as alternatives, never a
    // confident uniquely identified single reference.
    const results = matcher.tryDetectQuotes()
    expect(results.length === 0 || results.length === 2).toBe(true)
  })
})

describe('QuoteMatcher — streaming transcript lifecycle', () => {
  it('replaces cumulative interim hypotheses instead of appending repetitions', () => {
    hear('for God')
    hear('for God so')
    hear('for God so loved')
    expect(engine.getBufferState()).toEqual(['loved'])
  })

  it('removes an abandoned interim hypothesis', () => {
    hear('for God so loved')
    expect(hear('we will have lunch after the meeting')).toEqual([])
    expect(engine.getBufferState()).not.toContain('loved')
  })

  it('joins consecutive finalized chunks and the current interim', () => {
    expect(hear('for God so', true)).toEqual([])
    expect(hear('loved', false)[0]?.ref).toBe('John 3:16')
    hear('loved the world', true)
    expect(engine.getBufferState()).toEqual(['loved', 'world'])
  })

  it('does not emit the same quote again for growing partials and its final', () => {
    expect(hear('for God so loved')).toHaveLength(1)
    expect(hear('for God so loved the world')).toEqual([])
    expect(hear('for God so loved the world', true)).toEqual([])
    expect(engine.tryDetectQuotes()).toEqual([])
  })

  it('keeps a match available to reasoning tools after publishing it', () => {
    hear('for God so loved')
    expect(engine.findAllQuotedVerses()[0]?.ref).toBe('John 3:16')
  })

  it('does not return an old verse after unrelated new speech', () => {
    hear('for God so loved the world', true)
    expect(hear('please bring the attendance records to the office', true)).toEqual([])
  })

  it('resets a listening session without rebuilding the corpus', () => {
    hear('for God so loved')
    engine.reset()
    expect(hear('for God so loved')[0]?.ref).toBe('John 3:16')
  })

  it('does not combine disconnected speech after a long silence', () => {
    vi.useFakeTimers()
    try {
      expect(hear('for God so', true)).toEqual([])
      vi.advanceTimersByTime(31_000)
      expect(hear('loved the world')).toEqual([])
      expect(engine.getBufferState()).toEqual(['loved', 'world'])
    } finally { vi.useRealTimers() }
  })

  it('does not treat two translations of the same verse as an ambiguity', () => {
    const results = hear('for God so loved')
    expect(results).toHaveLength(1)
    expect(results[0].ref).toBe('John 3:16')
  })
})

describe('Local English wordings', () => {
  it('indexes only available rows with real words and skips Psalm headings', () => {
    const rows = ['', '---', '1:15', 'a distinctive phrase'].map((text, i) => ({
      text, version: 'NLT', bookId: 42, chapter: 1, verse: i + 1,
    }))
    rows.push({ version: 'BBE', bookId: 18, chapter: 76, verse: 1, text: 'A psalm' })
    const db = { prepare: () => ({ iterate: () => rows }) }
    expect([...additionalEnglish(db, text => engine.normalizeText(text))]).toMatchObject([{ ref: 'John 1:4' }])
  })

  it('finds a local NLT wording during and after a language switch, with no duplicate reference', () => {
    const database = new DatabaseSync('bible.db', { readOnly: true })
    try {
      const text = database.prepare("SELECT verse FROM bible WHERE Version='NLT' AND Book=56 AND Chapter=1 AND Versecount=5").get()?.verse
      expect(typeof text).toBe('string')
      const words = engine.normalizeText(String(text)).slice(1, 13).join(' ')
      engine.setServiceBible('RVR', () => [{ bookId: 42, chapter: 3, verse: 16, text: 'de tal manera amó dios al mundo' }])
      expect(hear(words).map(q => q.ref)).toEqual(['Philemon 1:5'])
      engine.setServiceBible(null, () => [])
      expect(hear(words).map(q => q.ref)).toEqual(['Philemon 1:5'])
    } finally {
      database.close()
      engine.setServiceBible(null, () => [])
    }
  })

  it.each([
    ['BBE', 18, 76, 2, 'Psalms 76:1', 'Psalms 76:2'],
    ['BBE', 63, 1, 15, '3 John 1:14', '3 John 1:15'],
    ['WEB', 44, 14, 24, 'Romans 16:25', 'Romans 14:24'],
  ] as const)('maps %s wording to the same passage in the display Bible (%s %s %s)', (version, book, chapter, verse, canonical, local) => {
    const db = new DatabaseSync('bible.db', { readOnly: true })
    try {
      const text = db.prepare('SELECT verse FROM bible WHERE Version=? AND Book=? AND Chapter=? AND Versecount=?')
        .get(version, book, chapter, verse)?.verse
      const match = hear(String(text))[0]
      expect(match?.ref).toBe(canonical)
      expect(quoteForVersion(match, version).ref).toBe(local)
      expect(quoteForVersion(match, 'KJV').ref).toBe(canonical)
    } finally { db.close() }
  })

  it('uses two word forms only with enough literal evidence in order', () => {
    // The KJV pairs "restoreth" and "leadeth". No local wording has
    // both past-tense forms, so the full twelve words need two variants.
    expect(hear('he restored my soul he led')).toEqual([])
    const match = hear('he restored my soul he led me in the paths of righteousness', true)[0]
    expect(match).toMatchObject({ ref: 'Psalms 23:3', matchedWords: 12 })
    expect(match.confidence).toBeLessThan(1)
  })
})
