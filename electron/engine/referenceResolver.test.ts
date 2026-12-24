import { describe, it, expect } from 'vitest'
import {
  SpokenReferenceResolver,
  parseSpokenNumber,
  parseNumberToken,
  normalizeWords,
  type ResolvedReference
} from './referenceResolver'

function collect(opts: { gate?: () => boolean } = {}) {
  const detections: ResolvedReference[] = []
  let t = 1_000_000
  const resolver = new SpokenReferenceResolver((d) => detections.push(d), {
    bareBookGate: opts.gate ?? (() => true),
    now: () => t
  })
  return {
    detections,
    feed: (text: string, isFinal = true) => resolver.process(text, isFinal),
    tick: (ms: number) => {
      t += ms
    }
  }
}

describe('spoken three-digit chapters', () => {
  it('recognises a spoken zero without changing ordinary chapter and verse pairs', () => {
    const { feed, detections } = collect()
    feed('Psalm one oh seven verse two')
    feed('Psalm one four')
    feed('John one four')
    expect(detections.map(d => [d.book, d.chapter, d.verse])).toEqual([
      ['Psalms', 107, 2], ['Psalms', 1, 4], ['John', 1, 4]
    ])
  })

  it('requires corroboration before joining a dropped middle digit', () => {
    const hits: ResolvedReference[] = []
    const resolver = new SpokenReferenceResolver(hit => hits.push(hit), {
      verseExists: (_, chapter, verse) => verse <= ({1:6,14:7,104:35} as Record<number,number>)[chapter]
    })
    resolver.process('Psalm one of four', true)
    resolver.process('Psalm one of four', false)
    resolver.process('Psalm one four verse three', true)
    expect(hits).toEqual([])
    resolver.process('Psalm one of four', false)
    resolver.process('Psalm one four verse fifteen', true)
    expect(hits).toMatchObject([{book:'Psalms',chapter:104,verse:15}])
    resolver.process('Psalm one four', true)
    expect(hits.at(-1)).toMatchObject({book:'Psalms',chapter:1,verse:4})
  })
})

describe('a range split by a pause', () => {
  it('upgrades the start without sending the endpoint as a second verse', () => {
    const { feed, tick, detections } = collect()
    feed('Ezekiel chapter thirty four verse twenty three')
    tick(5300)
    feed('to verse twenty', false)
    feed('to verse twenty six', false)
    expect(detections).toMatchObject([{ book: 'Ezekiel', chapter: 34, verse: 23, endVerse: null }])
    feed('to verse twenty six')
    expect(detections).toMatchObject([{ verse: 23 }, { book: 'Ezekiel', chapter: 34, verse: 23, endVerse: 26 }])
  })

  it('uses a known book and releases the held endpoint on an empty final', () => {
    const { feed, detections } = collect()
    feed('Ezekiel')
    feed('chapter 34 verse 23')
    feed('to verse 26', false)
    feed('')
    expect(detections.at(-1)).toMatchObject({ book: 'Ezekiel', chapter: 34, verse: 23, endVerse: 26 })
  })

  it('can continue a standalone verse command resolved by the session', () => {
    const detections: ResolvedReference[] = []
    const resolver = new SpokenReferenceResolver(d => detections.push(d))
    resolver.discardPartial({ book: 'Ezekiel', chapter: 34, verse: 23 })
    resolver.process('through verse twenty six', true)
    expect(detections).toMatchObject([{ book: 'Ezekiel', chapter: 34, verse: 23, endVerse: 26 }])
  })

  it.each(['go to verse 26', 'verse 26', 'turn to verse 26'])('keeps a distinct request separate: %s', words => {
    const { feed, detections } = collect()
    feed('Ezekiel 34:23')
    feed(words)
    expect(detections.at(-1)).toMatchObject({ verse: 26, endVerse: null })
  })

  it('does not extend across commentary, a new reference or a long gap', () => {
    for (const between of ['now listen to what he said', 'Isaiah chapter 40', '']) {
      const { feed, tick, detections } = collect()
      feed('Ezekiel 34:23')
      if (between) feed(between)
      else tick(13_000)
      feed('through verse 26')
      expect(detections.at(-1)).toMatchObject({ verse: 26, endVerse: null })
    }
  })
})

describe('parseSpokenNumber', () => {
  it('parses digits, words, tens, and hundreds', () => {
    expect(parseSpokenNumber(['16'], 0)).toEqual({ value: 16, consumed: 1 })
    expect(parseSpokenNumber(['three'], 0)).toEqual({ value: 3, consumed: 1 })
    expect(parseSpokenNumber(['twenty', 'three'], 0)).toEqual({ value: 23, consumed: 2 })
    expect(parseSpokenNumber(['ninety'], 0)).toEqual({ value: 90, consumed: 1 })
    expect(parseSpokenNumber(['one', 'hundred', 'and', 'nineteen'], 0)).toEqual({
      value: 119,
      consumed: 4
    })
  })
  it('parseNumberToken handles full-string numbers only', () => {
    expect(parseNumberToken('thirty four')).toBe(34)
    expect(parseNumberToken('34')).toBe(34)
    expect(parseNumberToken('thirty four please')).toBeNull()
  })
})

describe('normalizeWords', () => {
  it('expands colon references', () => {
    expect(normalizeWords('John 3:16')).toEqual(['john', '3', '16'])
  })
})

describe('SpokenReferenceResolver', () => {
  it('resolves "John chapter three verse sixteen" with high confidence', () => {
    const { detections, feed } = collect()
    feed('turn with me to john chapter three verse sixteen')
    const full = detections.find((d) => d.verse === 16)
    expect(full).toBeDefined()
    expect(full!.book).toBe('John')
    expect(full!.chapter).toBe(3)
    expect(full!.confidence).toBeGreaterThanOrEqual(0.95)
  })

  it('resolves "john three sixteen" (bare numbers)', () => {
    const { detections, feed } = collect()
    feed('john three sixteen')
    const full = detections.find((d) => d.verse === 16)
    expect(full).toBeDefined()
    expect(full!.book).toBe('John')
    expect(full!.chapter).toBe(3)
  })

  it('resolves ASR-style "john 3:16"', () => {
    const { detections, feed } = collect()
    feed('john 3:16')
    expect(detections.some((d) => d.book === 'John' && d.chapter === 3 && d.verse === 16)).toBe(true)
  })

  it('buffers numbers across chunks: "john" … "three" … "sixteen"', () => {
    const { detections, feed, tick } = collect()
    feed('turn to the book of john')
    tick(1500)
    feed('chapter three')
    tick(1500)
    feed('verse sixteen')
    const full = detections.find((d) => d.verse === 16)
    expect(full).toBeDefined()
    expect(full!.book).toBe('John')
    expect(full!.chapter).toBe(3)
  })

  it('joins an explicit chapter continuation after a book-only partial', () => {
    const { detections, feed } = collect()
    feed('turn to the book of john', false)
    feed('chapter three', true)
    feed('verse sixteen', true)
    expect(detections.at(-1)).toMatchObject({ book: 'John', chapter: 3, verse: 16 })
  })

  it('does not attach a new bare numeric utterance to a completed reference', () => {
    const { detections, feed, tick } = collect()
    feed('romans eight one')
    tick(1500)
    feed('six five')
    expect(detections).toHaveLength(1)
    feed('galatians six five')
    expect(detections.at(-1)).toMatchObject({ book: 'Galatians', chapter: 6, verse: 5 })
  })

  it('does NOT read the "1" of "1 John" as a chapter (book-name stripping)', () => {
    const { detections, feed } = collect()
    feed('first john three sixteen')
    const full = detections.find((d) => d.verse !== null)
    expect(full).toBeDefined()
    expect(full!.book).toBe('1 John')
    expect(full!.chapter).toBe(3)
    expect(full!.verse).toBe(16)
  })

  it('resolves aliases: "first corinthians thirteen four"', () => {
    const { detections, feed } = collect()
    feed('first corinthians thirteen four')
    const full = detections.find((d) => d.verse !== null)
    expect(full).toBeDefined()
    expect(full!.book).toBe('1 Corinthians')
    expect(full!.chapter).toBe(13)
    expect(full!.verse).toBe(4)
  })

  it('handles "psalm one hundred and nineteen verse eleven"', () => {
    const { detections, feed } = collect()
    feed('psalm one hundred and nineteen verse eleven')
    const full = detections.find((d) => d.verse === 11)
    expect(full).toBeDefined()
    expect(full!.book).toBe('Psalms')
    expect(full!.chapter).toBe(119)
  })

  it('handles ranges: "romans eight verses one to four"', () => {
    const { detections, feed } = collect()
    feed('romans chapter eight verses one to four')
    const full = detections.find((d) => d.verse === 1)
    expect(full).toBeDefined()
    expect(full!.book).toBe('Romans')
    expect(full!.rangeEnd).toBe(4)
  })

  it('handles "the third chapter of john"', () => {
    const { detections, feed } = collect()
    feed('the third chapter of john')
    const chap = detections.find((d) => d.chapter === 3)
    expect(chap).toBeDefined()
    expect(chap!.book).toBe('John')
    expect(chap!.verse).toBeNull()
  })

  it('suppresses bare book mentions when the gate says no (narrative mode)', () => {
    const { detections, feed } = collect({ gate: () => false })
    feed('when paul wrote to the romans he was in prison')
    expect(detections.filter((d) => d.book === 'Romans' && d.chapter === null)).toHaveLength(0)
  })

  it('still allows explicit references through a closed gate', () => {
    const { detections, feed } = collect({ gate: () => false })
    feed('romans chapter five verse eight')
    const full = detections.find((d) => d.verse === 8)
    expect(full).toBeDefined()
    expect(full!.book).toBe('Romans')
    expect(full!.chapter).toBe(5)
  })

  it('dedupes identical detections within the window', () => {
    const { detections, feed, tick } = collect()
    feed('john three sixteen')
    tick(1000)
    feed('john three sixteen')
    expect(detections.filter((d) => d.verse === 16)).toHaveLength(1)
    tick(5000)
    feed('john three sixteen')
    expect(detections.filter((d) => d.verse === 16)).toHaveLength(2)
  })

  it('expires pending book state after the TTL', () => {
    const { detections, feed, tick } = collect()
    feed('turn to john')
    tick(100_000)
    feed('three sixteen')
    // "three sixteen" with no live pending book must not invent John 3:16
    expect(detections.filter((d) => d.verse === 16)).toHaveLength(0)
  })

  it('emits bare "verse N" updates without book context', () => {
    const { detections, feed } = collect()
    feed('verse twenty four')
    const bare = detections.find((d) => d.verse === 24)
    expect(bare).toBeDefined()
    expect(bare!.book).toBe('')
  })
})

describe('preaching-cadence fixes', () => {
  const ref = (d: ResolvedReference) => `${d.book} ${d.chapter}:${d.verse}${d.endVerse ? '-' + d.endVerse : ''}`

  it('"verse four and five" is one passage, not two detections', () => {
    const c = collect()
    c.feed('genesis chapter one verse four and five')
    expect(c.detections.map(ref)).toEqual(['Genesis 1:4-5'])
  })
  it('"verses four and verse five" too', () => {
    const c = collect()
    c.feed('genesis chapter one verses four and verse five')
    expect(c.detections.map(ref)).toEqual(['Genesis 1:4-5'])
  })
  it('non-consecutive "and" stays two places', () => {
    const c = collect()
    c.feed('genesis chapter one verse four and nine')
    expect(c.detections.map(ref)[0]).toBe('Genesis 1:4')
    expect(c.detections.some((d) => d.endVerse === 9)).toBe(false)
  })
  it('"and" followed by speech is not a range', () => {
    const c = collect()
    c.feed('genesis chapter one verse four and the lord said')
    expect(c.detections.map(ref)).toEqual(['Genesis 1:4'])
  })
  it('"chapter nine verse two" a minute later stays in the book being preached', () => {
    const c = collect()
    c.feed('exodus chapter four verse seven')
    c.tick(60_000)
    c.feed('then lets go to chapter nine verse two')
    expect(c.detections.map(ref)).toEqual(['Exodus 4:7', 'Exodus 9:2'])
  })
  it('a bare number never borrows the remembered book', () => {
    const c = collect()
    c.feed('exodus chapter four verse seven')
    c.tick(60_000)
    c.feed('there were nine of them and two came back')
    expect(c.detections.map(ref)).toEqual(['Exodus 4:7'])
  })
})

describe('SpokenReferenceResolver — a growing utterance emits once, complete', () => {
  const ref = (d: ResolvedReference) =>
    `${d.book} ${d.chapter}:${d.verse}${d.endVerse ? '-' + d.endVerse : ''}`
  // Deepgram re-sends the whole sentence as it grows, so every one of these
  // partials is a complete-looking parse of a sentence that is not over yet.
  // Before the hold, the projector showed each of them in turn.
  it('never shows the tens part of a compound verse number', () => {
    const c = collect()
    c.feed('romans', false)
    c.feed('romans four', false)
    c.feed('romans four twenty', false)
    c.feed('romans four twenty one', false)
    c.feed('romans four twenty one', true)
    expect(c.detections.map(ref)).toEqual(['Romans 4:21'])
  })

  it('delivers a closed reference before the utterance finishes', () => {
    const c = collect()
    c.feed('john three sixteen', false)
    expect(c.detections).toEqual([])
    c.feed('john three sixteen for god so loved the world', false)
    expect(c.detections.map(ref)).toEqual(['John 3:16'])
    c.tick(6000)
    c.feed('john three sixteen for god so loved the world', true)
    expect(c.detections.map(ref)).toEqual(['John 3:16'])
    c.feed('verse seventeen')
    expect(c.detections.map(ref)).toEqual(['John 3:16', 'John 3:17'])
  })

  it('releases a verse when the words after "and" start a sentence', () => {
    const c = collect()
    const opening = 'in 1 Corinthians 12, verse 3, and'
    c.feed(opening, false)
    expect(c.detections).toEqual([])
    c.feed(opening + " we're reading this together", false)
    expect(c.detections.map(ref)).toEqual(['1 Corinthians 12:3'])
    c.tick(6000)
    c.feed(opening + " we're reading this together", true)
    expect(c.detections.map(ref)).toEqual(['1 Corinthians 12:3'])
  })

  it('allows a range to grow past a connector and a verse keyword', () => {
    const c = collect()
    const start = 'acts chapter six verse four and'
    for (const ending of ['', ' verse', ' verse five']) c.feed(start + ending, false)
    expect(c.detections).toEqual([])
    c.feed(start + ' verse five and we see', false)
    expect(c.detections.map(ref)).toEqual(['Acts 6:4-5'])
  })

  it('keeps a growing list in order without cycling back through the same previews', () => {
    const c = collect()
    const list = 'Acts chapter six verse three Acts chapter six verse five'
    c.feed(list, false)
    c.feed(list + ' says', false)
    c.tick(5000)
    c.feed(list + ' says something', false)
    c.feed(list + ' says something', true)
    expect(c.detections.map(ref)).toEqual(['Acts 6:3', 'Acts 6:5'])
  })

  it('keeps a growing range held until reading moves past its endpoint', () => {
    const c = collect()
    c.feed('romans four twenty', false)
    c.feed('romans four twenty one', false)
    c.feed('romans four twenty one to', false)
    c.feed('romans four twenty one to twenty two', false)
    expect(c.detections).toEqual([])
    c.feed('romans four twenty one to twenty two says', false)
    expect(c.detections.map(ref)).toEqual(['Romans 4:21-22'])
  })

  it('does not treat a name or chapter alone as a complete early reference', () => {
    const c = collect()
    c.feed('john was a boy', false)
    c.feed('john chapter three says', false)
    expect(c.detections).toEqual([])
  })

  it('recognizes a completed duplicate without replacing it with a quote guess', () => {
    const detections: ResolvedReference[] = []
    const resolver = new SpokenReferenceResolver((data) => detections.push(data))
    expect(resolver.process('john three sixteen for god so loved', false)).toBe(true)
    expect(resolver.process('john three sixteen for god so loved', true)).toBe(true)
    expect(detections).toHaveLength(1)
    expect(resolver.process('and the preacher continued teaching', true)).toBe(false)
  })

  it('holds every tens boundary, not just twenty', () => {
    for (const [spoken, expected] of [
      ['thirty one', 'Romans 4:31'],
      ['forty two', 'Romans 4:42'],
      ['fifty five', 'Romans 4:55']
    ] as const) {
      const c = collect()
      const words = spoken.split(' ')
      c.feed(`romans four ${words[0]}`, false)
      c.feed(`romans four ${spoken}`, false)
      c.feed(`romans four ${spoken}`, true)
      expect(c.detections.map(ref)).toEqual([expected])
    }
  })

  it('never shows the endpoints of a range before the range', () => {
    const c = collect()
    c.feed('romans 4 21', false)
    c.feed('romans 4 21 to', false)
    c.feed('romans 4 21 to 22', false)
    c.feed('romans 4 21 to 22', true)
    expect(c.detections.map(ref)).toEqual(['Romans 4:21-22'])
  })

  it('releases the held reference when the final adds no new words', () => {
    // Deepgram routinely closes an utterance with a chunk identical to the
    // last partial. The reference must not sit held forever.
    const c = collect()
    c.feed('john three sixteen', false)
    c.feed('john three sixteen', true)
    expect(c.detections.map(ref)).toEqual(['John 3:16'])
  })

  it('a finals-only provider is unaffected', () => {
    // whisper-local never sends a partial, so nothing is ever held.
    const c = collect()
    c.feed('romans four twenty one')
    expect(c.detections.map(ref)).toEqual(['Romans 4:21'])
  })

  it('drops a held reference the preacher abandoned mid-sentence', () => {
    const c = collect()
    c.feed('romans four twenty', false)
    c.tick(60_000)
    c.feed('anyway lets pray', true)
    expect(c.detections.map(ref)).toEqual([])
  })

  it('does not emit a bare verse from an unfinished hypothesis', () => {
    const c = collect()
    c.feed('verse twenty', false)
    c.feed('verse twenty four', false)
    expect(c.detections).toEqual([])
    c.feed('verse twenty four', true)
    expect(c.detections.map((d) => d.verse)).toEqual([24])
  })

  it('drops a reference removed from the final transcript', () => {
    const c = collect()
    c.feed('romans chapter four verse twenty', false)
    c.feed('remain in faith and love', true)
    expect(c.detections).toEqual([])
  })

  it('does not release an expired hypothesis on an empty final', () => {
    const c = collect()
    c.feed('romans four twenty', false)
    c.tick(10_000)
    c.feed('', true)
    expect(c.detections).toEqual([])
  })

  it('releases a fresh hypothesis despite older expired book context', () => {
    const c = collect()
    c.feed('romans eight one')
    c.tick(10_000)
    c.feed('galatians six five', false)
    c.feed('', true)
    expect(c.detections.map(ref)).toEqual(['Romans 8:1', 'Galatians 6:5'])
  })

  it('does not inherit a book removed from a revised partial', () => {
    const c = collect()
    c.feed('john', false)
    c.feed('there were three sixteen year olds', true)
    expect(c.detections).toEqual([])
  })

  it('marks a newly named book separately from remembered context', () => {
    const c = collect()
    c.feed('john 3:16')
    c.tick(60_000)
    c.feed('chapter four verse two')
    expect(c.detections.map((d) => d.explicitBook)).toEqual([true, false])
  })

  describe('numbers the transcriber mangles', () => {
    it('splits a run-together chapter and verse', () => {
      const { feed, detections } = collect()
      feed('exodus 165')
      expect(detections.at(-1)).toMatchObject({ book: 'Exodus', chapter: 16, verse: 5 })
      feed('john 3016')
      expect(detections.at(-1)).toMatchObject({ book: 'John', chapter: 3, verse: 16 })
    })
    it('leaves a real three-digit chapter alone', () => {
      const { feed, detections } = collect()
      feed('psalm 119')
      expect(detections.at(-1)).toMatchObject({ book: 'Psalms', chapter: 119 })
    })
    it('hears "six teen" as sixteen', () => {
      const { feed, detections } = collect()
      feed('exodus six teen five')
      expect(detections.at(-1)).toMatchObject({ book: 'Exodus', chapter: 16, verse: 5 })
    })
  })
})


describe('operator-reported spoken references', () => {
  it.each(['Jude 20', 'Jude verse one', 'Jude verse twenty', 'Obadiah 3', 'Philemon 6', '2 John 6', '3 John 4'])('understands the single-chapter shorthand %s', text => {
    const c = collect(); c.feed(text)
    expect(c.detections.at(-1)).toMatchObject({ chapter: 1 })
    expect(c.detections.at(-1)?.verse).toBeGreaterThan(0)
  })
  it('keeps an explicitly spoken chapter one and verse twenty', () => {
    const c = collect(); c.feed('Jude chapter one verse twenty')
    expect(c.detections.at(-1)).toMatchObject({ book: 'Jude', chapter: 1, verse: 20 })
  })
  it.each(['first Kings chapter 18 verses 41 to verse 46', '1 Kings 18:41-46', '1 Kings 18 verses forty one through verse forty six'])('keeps the entire range in %s', text => {
    const c = collect(); c.feed(text)
    expect(c.detections.at(-1)).toMatchObject({ book: '1 Kings', chapter: 18, verse: 41, endVerse: 46 })
  })
  it('joins chapter and verse across a long reading pause', () => {
    const c = collect(); c.feed('Look at the book of Genesis chapter'); c.tick(25_000); c.feed('32 verse 24 to 28')
    expect(c.detections.at(-1)).toMatchObject({ book: 'Genesis', chapter: 32, verse: 24, endVerse: 28 })
  })
  it('retains a chapter for the later explicit verse range', () => {
    const c = collect(); c.feed('first Kings chapter eighteen'); c.tick(20_000); c.feed('verses forty one to verse forty six')
    expect(c.detections.at(-1)).toMatchObject({ book: '1 Kings', chapter: 18, verse: 41, endVerse: 46 })
  })
  it('asks for the missing ordinal, including after a split utterance', () => {
    const c = collect(); c.feed('Kings chapter eighteen'); c.feed('verse 41 to verse 46')
    expect(c.detections.at(-1)).toMatchObject({ chapter: 18, verse: 41, endVerse: 46, alternateBooks: ['1 Kings', '2 Kings'] })
  })
  it('does not treat second Jude utterance as chapter two', () => {
    const c = collect(); c.feed('Jude 20'); c.feed('Jude 2')
    expect(c.detections.at(-1)).toMatchObject({ book: 'Jude', chapter: 1, verse: 2 })
  })
})

describe('Range repeats and revised speech', () => {
  it('recovers an introduced book only for an immediate, valid chapter', () => {
    const { feed, detections } = collect()
    feed("we're looking at Isaiah", false)
    feed('well look at that I say')
    feed('chapter forty', false)
    feed('chapter forty')
    feed('reading from verse 28')
    expect(detections.at(-1)).toMatchObject({ book: 'Isaiah', chapter: 40, verse: 28 })
  })

  it.each(['expired', 'intervening speech', 'bare number', 'invalid chapter', 'correction'])(
    'does not revive an interim book after %s', reason => {
      const { feed, tick, detections } = collect()
      feed("we're looking at Isaiah", false)
      feed(reason === 'correction' ? 'we are looking at Jeremiah' : 'well look at that I say')
      if (reason === 'expired') tick(9_000)
      if (reason === 'intervening speech') feed('let us pray')
      feed(reason === 'bare number' ? 'forty' : reason === 'invalid chapter' ? 'chapter 70' : 'chapter forty')
      expect(detections.some(hit => hit.book === 'Isaiah')).toBe(false)
      if (reason === 'correction') expect(detections.at(-1)).toMatchObject({ book: 'Jeremiah', chapter: 40 })
    })

  it.each([true, false])('checks an unstable, repeated next verse against both books (unique opening %s)', unique => {
    const found: ResolvedReference[] = []
    const resolver = new SpokenReferenceResolver(hit => found.push(hit), {
      verseTexts: book => book === 'Isaiah' || !unique ? ['He giveth power to the faint'] : ['If ye know'],
    })
    resolver.process('Isaiah chapter forty verse 28', true)
    resolver.process('but one ten nine in verse', false)
    const reading = '1 John 2 verse 29 in verse 29 he giveth power'
    resolver.process(reading, false)
    resolver.process(reading + ' to the faint', false)
    resolver.process(reading + ' to the faint', true)
    expect(found.slice(1)).toMatchObject([{ book: unique ? 'Isaiah' : '1 John', chapter: unique ? 40 : 2, verse: 29 }])
  })

  it('rejects a conflicting fragment while allowing a clear move back', () => {
    const { feed, detections } = collect()
    feed('Isaiah 40 verse 29')
    feed('Versace one in verse 11', false)
    feed('Versace one in verse one, but.')
    expect(detections).toHaveLength(1)
    feed('go back to verse one')
    expect(detections.at(-1)).toMatchObject({ book: 'Isaiah', chapter: 40, verse: 1 })
  })

  it('allows a round endpoint to grow past premature narration and preserves confirmed tens', () => {
    const { feed, detections } = collect()
    feed('Mark 5 from verse 25 to 30 it says', false)
    expect(detections).toEqual([])
    feed('Mark 5 from verse 25 to 34 Mark five', false)
    feed('Mark 5 from verse 25 to 34')
    expect(detections).toMatchObject([{ chapter: 5, verse: 25, endVerse: 34 }])
    feed('Mark 5 from verse 25 to 30 it says', false)
    feed('Mark 5 from verse 25 to 30 it says here', false)
    expect(detections.at(-1)).toMatchObject({ endVerse: 30 })
  })

  it('ignores a new backwards number after a vanished cue, respecting explicit jumps and repeats', () => {
    const { feed, detections } = collect()
    feed('Isaiah 40 verse 29')
    feed('Versace in verse', false)
    feed('Versace in Versace', false)
    feed('in verse 11')
    expect(detections).toHaveLength(1)
    feed('go back to verse eleven')
    expect(detections.at(-1)).toMatchObject({ verse: 11 })
    feed('in verse five', false)
    feed('in verse', false)
    feed('in that', false)
    feed('in verse five')
    expect(detections.at(-1)).toMatchObject({ verse: 5 })
  })

  it('does not turn a broken verse number into a burst of separate lookups', () => {
    const { feed, detections } = collect()
    feed('Isaiah chapter 40 verse 28')
    feed('verse one ten nine in verse one ten nine he giveth power', false)
    feed('verse one ten nine in verse one ten nine he giveth power')
    expect(detections).toHaveLength(1)
    feed('verse twenty nine and thirty')
    expect(detections.at(-1)).toMatchObject({ book: 'Isaiah', chapter: 40, verse: 29, endVerse: 30 })
  })

  it.each([
    ['he giveth power', 2, 29],
    ['he giveth power', 1, 28],
    ['it was Sunday', 2, 28],
  ] as const)('requires repeated number evidence and supporting wording in "%s" (%d updates)', (reading, count, expected) => {
    const found: ResolvedReference[] = []
    const resolver = new SpokenReferenceResolver(hit => found.push(hit), {
      verseTexts: (book, chapter, verse) => book === 'Isaiah' && chapter === 40 && verse === 29
        ? ['He giveth power to the faint'] : [],
    })
    resolver.process('Isaiah chapter forty verse twenty eight', true)
    resolver.process('but swine ten nine', false)
    for (let i = 0; i < count; i++) resolver.process('1 John 2 verse 1 to 9 in verse 29 he ' + (i ? 'giveth' : 'gives'), false)
    resolver.process('verse one ten nine in verse one ten nine ' + reading, true)
    expect(found.at(-1)).toMatchObject({ book: 'Isaiah', chapter: 40, verse: expected })
    expect(found).toHaveLength(expected === 29 ? 2 : 1)
    resolver.process('verse one ten nine he giveth power', true)
    expect(found).toHaveLength(expected === 29 ? 2 : 1)
  })

  it('joins "from verse" without an intermediate chapter and ignores a trailing range echo', () => {
    const { feed, detections } = collect()
    const call = 'Mark chapter five from verse twenty five to thirty four'
    feed(call + ' Mark tells us', false)
    expect(detections).toMatchObject([{ book: 'Mark', chapter: 5, verse: 25, endVerse: 34 }])
    feed(call + ' Mark 5, 25 to 34, and Mark 10, 25 to 34')
    expect(detections).toHaveLength(1)
    feed('verse thirty five')
    expect(detections.at(-1)).toMatchObject({ book: 'Mark', chapter: 5, verse: 35 })
  })

  it('allows a distinct chapter, explicit correction and later independent range', () => {
    const { feed, detections } = collect()
    feed('Mark 5 25 to 34 and Mark 10 25 to 34')
    feed('Mark 5 25 to 34 Mark 5 25 to 34 and Mark chapter 10 verses 25 to 34')
    feed('Mark 5 25 to 34')
    expect(detections.map(d => d.chapter)).toEqual([5, 10, 5, 10, 5])
  })

  it('keeps a complete range through a revised start and a truncated final repeat', () => {
    const { feed, tick, detections } = collect()
    const call = 'in John chapter 11 from verse 39 to 45'
    feed(call + ' John eleven', false)
    expect(detections).toMatchObject([{ book: 'John', chapter: 11, verse: 39, endVerse: 45 }])
    feed(call + ' John 11 19 to 45 John', false)
    tick(5000)
    feed(call + ' John 11 39 to 45 John 11', false)
    feed(call + ' John 11 39 to 45 in John 11 39 to 4')
    expect(detections).toHaveLength(1)
    feed(call + ' John 11 19 to 45')
    expect(detections.at(-1)).toMatchObject({ chapter: 11, verse: 19, endVerse: 45 })
  })

  it('waits for a newly introduced book when the same opening changes from “looking” to “Luke”', () => {
    const { feed, detections } = collect()
    feed('Jeremiah chapter thirty three')
    feed("and I'm looking at the verse", false)
    feed('and on Luke 18 verse 3 it says', false)
    expect(detections).toHaveLength(1)
    feed('and on Luke 18 verse 3 it says')
    expect(detections.at(-1)).toMatchObject({ book: 'Luke', chapter: 18, verse: 3 })
  })

  it('checks the opening words of a disputed reading against both addresses before releasing it', () => {
    const found: ResolvedReference[] = []
    const resolver = new SpokenReferenceResolver(hit => found.push(hit), {
      verseTexts: book => book === 'Jeremiah' ? ['Call to me', 'Call unto me, and I will answer'] : ['And there was a widow'],
    })
    resolver.process("we're looking at Jeremiah", true)
    resolver.process('chapter thirty three', true)
    resolver.process("and I'm looking at Vasari", false)
    const call = 'and on Luke 18 at verse 3 he says'
    resolver.process(call + ' call', false)
    expect(found.filter(hit => hit.verse)).toEqual([])
    resolver.process(call + ' call unto me', false)
    resolver.process(call + ' call unto me you see that', true)
    expect(found.filter(hit => hit.verse)).toMatchObject([{ book: 'Jeremiah', chapter: 33, verse: 3 }])
  })

  it.each(['same opening', 'new chapter', 'expired', 'already read a verse'])('preserves a named address with %s', reason => {
    let now = 1_000_000
    const found: ResolvedReference[] = []
    const resolver = new SpokenReferenceResolver(hit => found.push(hit), {
      now: () => now,
      verseTexts: book => book === 'Jeremiah' || reason === 'same opening' ? ['Call unto me'] : ['And there was a widow'],
    })
    resolver.process('Jeremiah chapter 33' + (reason === 'already read a verse' ? ' verse 2' : ''), true)
    if (reason === 'expired') now += 16_000
    resolver.process("and I'm looking at the reading", false)
    const text = 'and on Luke ' + (reason === 'new chapter' ? 'chapter ' : '') + '18 verse 3 he says call unto me'
    resolver.process(text, false)
    resolver.process(text, true)
    expect(found.at(-1)).toMatchObject({ book: 'Luke', chapter: 18, verse: 3 })
  })

  it('keeps an unstable book out of a final verse-only continuation', () => {
    const { feed, detections } = collect()
    feed('Isaiah chapter forty verse twenty eight')
    feed('but one ten nine in verse', false)
    feed('1 John 2 verse 1 to 9 in verse 29', false)
    feed('1 John 2 verse 29 in verse 29 he giveth power', false)
    expect(detections).toHaveLength(1)
    feed('verse 29 in verse 29 he giveth power')
    expect(detections.at(-1)).toMatchObject({ book: 'Isaiah', chapter: 40, verse: 29 })
  })

  it('refreshes a chapter from a repeated reading only for explicit follow-ups and respects a newer book', () => {
    let now = 1_000_000
    const found: ResolvedReference[] = []
    const resolver = new SpokenReferenceResolver(hit => found.push(hit), { now: () => now })
    resolver.process('Jeremiah chapter 33 verse 3', true)
    now += 102_000
    resolver.process('and this is what he said', true)
    expect(resolver.confirmQuotation('Jeremiah', 33, 3, () => true)).toBe(false)
    resolver.process('42', true)
    expect(found).toHaveLength(1)
    resolver.process('verse six', true)
    expect(found.at(-1)).toMatchObject({ book: 'Jeremiah', chapter: 33, verse: 6 })
    resolver.process('John chapter 11 verse 25', true)
    resolver.confirmQuotation('Jeremiah', 33, 6, () => true)
    resolver.process('verse twenty six', true)
    expect(found.at(-1)).toMatchObject({ book: 'John', chapter: 11, verse: 26 })
  })

  it('repairs a nonexistent address from matching book and verse evidence, preserving valid chapters', () => {
    const found: ResolvedReference[] = []
    const resolver = new SpokenReferenceResolver(hit => found.push(hit))
    const exists = (_book: string, chapter: number, verse: number) => chapter !== 4 || verse <= 6
    resolver.process('Isaiah chapter four', true)
    resolver.process('reading from verse twenty eight', true)
    expect(resolver.confirmQuotation('John', 10, 28, exists)).toBe(false)
    expect(resolver.confirmQuotation('Isaiah', 40, 21, exists)).toBe(false)
    expect(resolver.confirmQuotation('Isaiah', 40, 28, exists)).toBe(true)
    resolver.process('verse 29', true)
    expect(found.at(-1)).toMatchObject({ book: 'Isaiah', chapter: 40, verse: 29 })
    expect(resolver.confirmQuotation('Isaiah', 41, 29, exists)).toBe(false)
  })
})

describe('conflicting named addresses in one ASR utterance', () => {
  function hearing() {
    const found: ResolvedReference[] = []
    const resolver = new SpokenReferenceResolver(hit => found.push(hit), {
      bareBookGate: () => false,
      verseExists: (book, chapter, verse) => {
        const last = book === 'James' ? [0, 27, 26, 18, 17, 20][chapter] : 36
        return verse > 0 && verse <= last
      }
    })
    return { found, resolver }
  }

  it('waits through a changed chapter and verse even when a revised range repeats', () => {
    const { found, resolver } = hearing()
    resolver.process('Please turn to James chapter three verse two to', false)
    resolver.process('Please turn to James chapter two verse one to ten', false)
    resolver.process('Please turn to James chapter two verse one to ten James', false)
    resolver.process('Please turn to James chapter two verse one to four James chapter two', false)
    resolver.process('James chapter 20 verse 26', true)
    expect(found).toEqual([])
    resolver.process('James chapter two verses one to twelve', true)
    expect(found).toMatchObject([{ book: 'James', chapter: 2, verse: 1, endVerse: 12 }])
  })

  it('accepts a corrected final including a genuine chapter twenty verse twenty six', () => {
    const { found, resolver } = hearing()
    resolver.process('Acts chapter two verse one', false)
    resolver.process('Acts chapter twenty verse twenty six it says', false)
    expect(found).toEqual([])
    resolver.process('Acts chapter twenty verse twenty six it says', true)
    expect(found).toMatchObject([{ book: 'Acts', chapter: 20, verse: 26 }])
  })

  it('keeps a prior reading available when conflicting drafts end on an impossible address', () => {
    const { found, resolver } = hearing()
    resolver.process('Acts chapter nine verse one', true)
    resolver.process('James chapter one verse three', false)
    resolver.process('James chapter four verse two to eight', false)
    resolver.process('James chapter twenty verse six', true)
    resolver.process('verse two', true)
    expect(found).toMatchObject([
      { book: 'Acts', chapter: 9, verse: 1 },
      { book: 'Acts', chapter: 9, verse: 2 }
    ])
  })

  it('still delivers an undisputed range and an independently confirmed correction early', () => {
    const { found, resolver } = hearing()
    resolver.process('James chapter two verses one to twelve', false)
    resolver.process('James chapter two verses one to twelve it says', false)
    expect(found).toMatchObject([{ book: 'James', chapter: 2, verse: 1, endVerse: 12 }])
    resolver.process('James chapter two verses one to twelve it says', true)
    resolver.process('Acts chapter three verse two', false)
    resolver.process('Acts chapter two verse four it says', false)
    expect(found).toHaveLength(1)
    resolver.processBookCue({ book: 'Acts', chapter: 2, verse: 4,
      explicitChapter: true, explicitVerse: true, final: true, alias: false, evidence: 'explicit' })
    expect(found.at(-1)).toMatchObject({ book: 'Acts', chapter: 2, verse: 4 })
  })
})

describe('split chapter numbers', () => {
  function hearing() {
    const detections: ResolvedReference[] = []
    let time = 100_000
    const resolver = new SpokenReferenceResolver(d => detections.push(d), {
      now: () => time,
      bareBookGate: () => false,
      verseExists: (book, chapter, verse) => {
        const limit = book === 'Isaiah' ? ({ 4: 6, 40: 31 } as Record<number, number>)[chapter]
          : book === 'Psalms' ? ({ 6: 10, 60: 12 } as Record<number, number>)[chapter] : 0
        return verse > 0 && verse <= limit
      }
    })
    return {
      detections, resolver,
      feed: (text: string, final = true) => resolver.process(text, final),
      tick: (ms: number) => { time += ms }
    }
  }

  it('uses the verse to choose between valid chapters across streaming revisions', () => {
    const { detections, feed } = hearing()
    feed("We're looking at Isaiah.")
    feed('Chapter four, two.', false)
    feed('Chapter four, chief.')
    feed("I'm reading from verse two.", false)
    feed("I'm reading from verse twenty eight.", false)
    expect(detections).toEqual([])
    feed("I'm reading from verse twenty eight.")
    feed('Verse 29, in verse 29, he giveth power.')
    expect(detections).toMatchObject([
      { book: 'Isaiah', chapter: 40, verse: 28 },
      { book: 'Isaiah', chapter: 40, verse: 29 }
    ])
  })

  it('keeps the literal chapter if both contain the verse', () => {
    const { detections, feed } = hearing()
    feed('Isaiah chapter four chief')
    feed('verse three')
    expect(detections).toMatchObject([{ book: 'Isaiah', chapter: 4, verse: 3 }])
  })

  it('checks another book and keeps the range within the same utterance', () => {
    const { detections, feed } = hearing()
    feed('Psalms chapter six tee verses eleven through twelve')
    expect(detections).toMatchObject([{ book: 'Psalms', chapter: 60, verse: 11, endVerse: 12 }])
  })

  it('keeps chapter and verse together across an introduction without offering chapter four', () => {
    const { detections, feed } = hearing()
    feed("Isaiah chapter four, chief. I'm reading from verse twenty eight.")
    expect(detections).toMatchObject([{ book: 'Isaiah', chapter: 40, verse: 28 }])
  })

  it('does not guess when there is only an invalid address, no split syllable, or no explicit verse', () => {
    for (const [chapter, verse] of [
      ['Isaiah chapter four', 'verse twenty eight'],
      ['Isaiah chapter four chief', 'verse thirty two'],
      ['Isaiah chapter four chief', 'verses twenty eight to thirty two'],
      ['Isaiah chapter four chief', 'twenty eight'],
      ['Isaiah chapter four chief', 'the chief led twenty eight men'],
      ['Isaiah chapter four chief', 'in the city in the city'],
      ['Isaiah chapter four chief', 'The Sancho won in Versace one']
    ]) {
      const { detections, feed } = hearing()
      feed(chapter)
      feed(verse)
      expect(detections.some(d => d.chapter === 40)).toBe(false)
    }
  })

  it('does not attach a bare number to the new book after a split ending', () => {
    const { detections, feed } = hearing()
    feed('John chapter three verse sixteen')
    feed('Isaiah chapter four chief')
    feed('twenty eight')
    expect(detections).toHaveLength(1)
  })

  it('abandons a split syllable after a new chapter, an unrelated final, a long gap or reset', () => {
    for (const action of ['John chapter eleven', 'and then everyone stood', 'expire', 'reset']) {
      const { detections, feed, tick, resolver } = hearing()
      feed('Isaiah chapter four chief')
      if (action === 'reset') resolver.reset()
      else if (action === 'expire') tick(9000)
      else feed(action)
      feed('verse twenty eight')
      expect(detections.some(d => d.chapter === 40)).toBe(false)
    }
  })
})

describe('parallel offline verse numbers', () => {
  function setup() {
    const hits: ResolvedReference[] = []
    let now = 1000000
    const resolver = new SpokenReferenceResolver(hit => hits.push(hit), {
      verseExists: (book, chapter, verse) => book === 'Isaiah' && chapter === 40 && verse >= 1 && verse <= 31,
      verseTexts: book => book === 'Isaiah' ? ['He giveth power to the faint'] : ['If ye know'],
      now: () => now,
    })
    const reading = { book: 'Isaiah', chapter: 40, currentVerse: 28, isRange: false }
    return { resolver, hits, reading, tick(ms: number) { now += ms } }
  }
  it('confirms a complete open number on either event order without a second final', () => {
    for (const first of [true, false]) {
      const { resolver, hits, reading } = setup()
      const number = () => resolver.processNumber({ verse: 28, evidence: 'single' }, reading)
      if (first) number()
      resolver.process('Isaiah chapter forty verse twenty eight', false)
      if (!first) number()
      expect(hits).toMatchObject([{ book: 'Isaiah', chapter: 40, verse: 28 }])
      resolver.process('Isaiah chapter forty verse twenty eight', true)
      expect(hits).toHaveLength(1)
    }
  })
  it('requires an established reading and two cues before moving on its own', () => {
    const { resolver, hits, reading, tick } = setup()
    const next = { verse: 29, evidence: 'repeat' } as const
    expect(resolver.processNumber(next, reading)).toBe(false)
    resolver.process('Isaiah 40 verse 28', true)
    expect(resolver.processNumber({ ...next, evidence: 'single' }, reading)).toBe(false)
    expect(resolver.processNumber(next, { ...reading, book: 'Job' })).toBe(false)
    expect(resolver.processNumber(next, { ...reading, isRange: true })).toBe(false)
    expect(resolver.processNumber({ ...next, verse: 32 }, reading)).toBe(false)
    expect(resolver.processNumber({ verse: 31, evidence: 'unitEcho' }, reading)).toBe(false)
    expect(resolver.processNumber({ ...next, verse: 2 }, reading)).toBe(false)
    tick(91000)
    expect(resolver.processNumber(next, reading)).toBe(false)
    expect(hits).toHaveLength(1)
  })
  it.each(['match', 'expired', 'different', 'extra speech', 'invalid'])(
    'checks a split chapter followed by a distorted verse cue (%s)', reason => {
      const { resolver, hits, reading, tick } = setup()
      const verse = reason === 'invalid' ? 32 : 5
      resolver.processNumber({ verse, evidence: 'single' }, reading)
      resolver.process('Isaiah chapter 40', true)
      tick(reason === 'expired' ? 2000 : 300)
      resolver.process('was ' + (reason === 'different' ? 6 : verse) + (reason === 'extra speech' ? ' years old' : ''), false)
      expect(hits.filter(hit => hit.verse)).toHaveLength(reason === 'match' ? 1 : 0)
    })
  it('requires the second number for a non-adjacent jump', () => {
    const { resolver, hits, reading } = setup()
    resolver.process('Isaiah 40 verse 28', true)
    expect(resolver.processNumber({ verse: 31, evidence: 'repeat' }, reading)).toBe(false)
    expect(resolver.processNumber({ verse: 31, evidence: 'pair' }, reading)).toBe(true)
    expect(hits).toMatchObject([{ verse: 28 }, { verse: 31 }])
  })
  it.each([true, false])('joins a strong isolated number with a named chapter (number first %s)', first => {
    const { resolver, hits, reading, tick } = setup()
    const number = () => resolver.processNumber({ verse: 5, evidence: 'isolated' }, { ...reading, currentVerse: null })
    if (first) number()
    tick(500)
    resolver.process('Isaiah chapter forty', true)
    if (!first) number()
    expect(hits.at(-1)).toMatchObject({ chapter: 40, verse: 5 })
  })
  it('holds a conflicting chapter echo until the verse arrives', () => {
    const hits: ResolvedReference[] = []
    const resolver = new SpokenReferenceResolver(hit => hits.push(hit), { verseExists: () => true })
    resolver.processNumber({ chapter: 25, verse: 29, evidence: 'single' }, setup().reading)
    resolver.process('Genesis chapter 25 verse 25, verse 25 to 26', true)
    expect(hits.some(hit => hit.verse === 25)).toBe(false)
    resolver.process('verse twenty nine', true)
    expect(hits.at(-1)).toMatchObject({ book: 'Genesis', chapter: 25, verse: 29 })
  })
  it.each([5, 6])('links the same number across a garbled final only (heard %d)', verse => {
    const { resolver, hits, reading, tick } = setup()
    const chapter = { ...reading, currentVerse: null }
    resolver.process('Isaiah chapter forty', true)
    tick(240)
    resolver.processNumber({ verse: 5, evidence: 'single' }, chapter)
    resolver.process('boss', false)
    resolver.process('buzz file', true)
    tick(650)
    expect(resolver.processNumber({ verse, evidence: 'isolated' }, chapter)).toBe(verse === 5)
    expect(hits.at(-1)?.verse).toBe(verse === 5 ? 5 : null)
  })
  it('keeps the chapter when the verse fragment starts before the first number message', () => {
    const { resolver, hits, reading, tick } = setup()
    const chapter = { ...reading, currentVerse: null }
    resolver.process('in Isaiah forty', true)
    tick(380)
    resolver.process('oh', false)
    tick(410)
    resolver.processNumber({ verse: 5, evidence: 'single' }, chapter)
    resolver.process('was fight', false)
    resolver.process('buzz file', true)
    tick(760)
    resolver.processNumber({ verse: 5, evidence: 'isolated' }, chapter)
    expect(hits.at(-1)).toMatchObject({ chapter: 40, verse: 5 })
  })
  it.each([[40, 30, 30], [40, 40, 13], [39, 30, 13]])(
    'checks the chapter and both endpoints before using a second reading of %d:29–%d', (chapter, endVerse, expected) => {
      const { resolver, hits, reading } = setup()
      resolver.process('Isaiah chapter 40', true)
      resolver.processNumber({ chapter, verse: 29, endVerse, evidence: 'single' }, reading)
      resolver.process('verse twenty nine to verse thirteen', true)
      expect(hits.at(-1)).toMatchObject({ chapter: 40, verse: 29, endVerse: expected })
      resolver.process('verse thirteen to verse fifteen', true)
      expect(hits.at(-1)).toMatchObject({ verse: 13, endVerse: 15 })
    })
  it('keeps the early result through a later inconsistent book draft, with one preview', () => {
    const { resolver, hits, reading, tick } = setup()
    resolver.process('Isaiah 40 verse 28', true)
    resolver.process('but one ten nine in verse', false)
    resolver.process('1 John 1 verse 1 to', false)
    expect(resolver.processNumber({ verse: 29, evidence: 'repeat' }, reading)).toBe(true)
    tick(4600)
    const revised = '1 John 2 verse 29 in verse 29 he giveth power'
    resolver.process(revised, false)
    resolver.process(revised, true)
    expect(hits).toMatchObject([{ verse: 28 }, { book: 'Isaiah', chapter: 40, verse: 29 }])
    resolver.process('let us turn to 1 John chapter 2 verse 29', true)
    expect(hits.at(-1)).toMatchObject({ book: '1 John', chapter: 2, verse: 29 })
  })
  it('does not borrow another passage or cross a reset', () => {
    const { resolver, hits, reading } = setup()
    resolver.process('Isaiah 40 verse 28', true)
    resolver.process('now turn to John chapter 4', false)
    const next = { verse: 29, evidence: 'repeat' } as const
    expect(resolver.processNumber(next, reading)).toBe(false)
    resolver.reset()
    expect(resolver.processNumber(next, reading)).toBe(false)
    expect(hits).toHaveLength(1)
  })
  it('does not shrink a confirmed range when the same wrong endpoint lingers in later updates', () => {
    const { resolver, hits, reading, tick } = setup()
    resolver.process('Isaiah chapter 40', true)
    resolver.processNumber({ chapter: 40, verse: 29, endVerse: 30, evidence: 'single' }, reading)
    const call = 'verse 29 to verse 13 and it says'
    resolver.process(call, false)
    resolver.process(call + ' here', false)
    tick(6000)
    resolver.process(call + ' here he giveth', false)
    resolver.process(call + ' here he giveth power', true)
    expect(hits.filter(h => h.verse)).toMatchObject([{ verse: 29, endVerse: 30 }])
  })
  it('does not let a late interim book replace a confirmed number across an utterance boundary', () => {
    const { resolver, hits, reading, tick } = setup()
    resolver.process('Isaiah 40 verse 28', true)
    resolver.process('there is a solution', false)
    resolver.processNumber({ verse: 29, evidence: 'repeat' }, reading)
    tick(1700)
    resolver.process('there is a solution', true)
    resolver.process('but swanky', false)
    resolver.process('1 John chapter 1 verse 1 to 10', false)
    tick(3800)
    resolver.process('1 John 2 verse 29 in verse 29 he gave birth to a man', false)
    tick(3000)
    resolver.process('verse 29 in verse 29 he giveth power', true)
    expect(hits).toMatchObject([{ verse: 28 }, { book: 'Isaiah', chapter: 40, verse: 29 }])
    resolver.process('1 John chapter 2 verse 29', true)
    expect(hits.at(-1)).toMatchObject({ book: '1 John', chapter: 2, verse: 29 })
  })
})
