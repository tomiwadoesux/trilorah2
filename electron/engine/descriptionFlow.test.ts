import { describe, expect, it, vi } from 'vitest'
import { asStory, broadScope, DescriptionFlow, findDescription } from './descriptionFlow'
import { AllusionFinder } from './allusionFinder'
import { ScriptureSearch, type ScopeHit } from './scriptureSearch'

const detail = { title: 'The blessing', confidence: 0.97, evidence: ['blessed', 'creator'] }
const location: ScopeHit = { scope: 'passage', book: 'Genesis', chapter: 14, verse: 19, ...detail }
const clear = { last: null, live: false, discussing: false, praying: false }
const recent = { ...clear, last: { book: 'Hebrews', chapter: 7, displayedAt: 1000 } }
const still = { hit: null, allowMeaning: false }

function fake() {
  return {
    suggest: vi.fn((): ScopeHit | null => location),
    find: vi.fn((): ScopeHit | null => location),
    waitingForContext: false,
    observe: vi.fn(),
    reset: vi.fn()
  }
}

describe('speech description priority', () => {
  it('can pick up a confirmed reading after a detour only with the same supported wording', () => {
    const replay = (mode: 'return' | 'fresh' | 'reset' | 'gap' | 'prayer' | 'changed' | 'protected') => {
      const search = fake()
      search.suggest.mockReturnValue(null)
      const flow = new DescriptionFlow(search)
      const quote = { book: 'Luke', chapter: 2, verse: 12, confidence: .96, matchedWords: 10 }
      flow.finish('a baby wrapped in swaddling cloths and lying', { ...clear, quote }, 1000)
      flow.finish('in a manger', { ...clear, quote }, 2200)
      if (mode !== 'fresh') flow.confirmQuote(quote, 2200)
      flow.observe({ book: 'Isaiah', chapter: 9, verse: 6 }, 6000)
      for (let at = 20000; at <= 120000; at += 20000) flow.finish('Stay with me here.', clear, at)
      if (mode === 'reset') flow.reset()
      if (mode === 'prayer') flow.finish('Let us pray.', { ...clear, praying: true }, 122000)
      const at = mode === 'gap' ? 160000 : 125000
      flow.finish('And lying', clear, at)
      const context = mode === 'protected' ? { ...clear, last: {book:'Romans',chapter:1,displayedAt:at} } : clear
      return flow.finish(mode === 'changed' ? 'in a basket' : 'in a manger', context, at + 1300).hit
    }
    expect(replay('return')).toMatchObject({book:'Luke',chapter:2,verse:12,sourceChange:true})
    for (const mode of ['fresh','reset','gap','prayer','changed','protected'] as const) expect(replay(mode),mode).toBeNull()
  })
  it('holds a shared event even if ASR splits its two participants across lines', () => {
    const flow = new DescriptionFlow(new ScriptureSearch())
    flow.finish('What Melchizedek held.', clear, 1000)
    expect(flow.finish('His exchange with Abraham.', clear, 3000)).toEqual(still)
  })
  it('requires continuous speech and a distinctive completion to join short fragments', () => {
    const complete = (gap: number, interruption?: string) => {
      const flow = new DescriptionFlow(new ScriptureSearch())
      flow.finish('He makes me lie down', clear, 1000)
      flow.finish('in green', clear, 2200)
      if (interruption) expect(flow.finish(interruption, clear, 2600)).toEqual(still)
      return flow.finish('pastures', clear, 2200 + gap).hit
    }
    expect(complete(1000)).toMatchObject({book:'Psalms',chapter:23,verse:2})
    expect(complete(8000)).toBeNull()
    expect(complete(1000,'Ah, thank you, Holy Spirit.')).toBeNull()
    const flow = new DescriptionFlow(new ScriptureSearch())
    flow.finish('The Lord lifts up his',clear,1000)
    flow.finish('countenance towards you and gives you',clear,2000)
    expect(flow.finish('Shalom',clear,3000).hit).toMatchObject({book:'Numbers',chapter:6,verse:26})
  })
  it('verifies a short quotation against the whole spoken phrase before allowing a switch', () => {
    const flow = new DescriptionFlow(new ScriptureSearch())
    const quote = {book:'Romans',chapter:14,verse:17,matchedWords:6,confidence:.86}
    flow.finish('Righteousness', clear, 1000)
    flow.finish('Peace', clear, 3000)
    expect(flow.finish('And so in the Holy Ghost', {...clear, quote, discussing:true}, 7100))
      .toMatchObject({preferQuote:true,corroborated:true})
    expect(flow.corroboratesQuote(quote)).toBe(true)
    expect(flow.corroboratesQuote({...quote,verse:18})).toBe(false)
    expect(flow.corroboratesQuote({...quote,matchedWords:5})).toBe(false)
    flow.reset()
    flow.finish('And so in the Holy Ghost', {...clear, quote, discussing:true}, 10100)
    expect(flow.corroboratesQuote(quote)).toBe(false)
  })
  it('allows a distinct story to replace a suggestion, while explicit and live readings remain protected', () => {
    const scene = 'Think of the men who let the paralytic down on a mat through the roof. Four of them carried him through the crowd.'
    const decide = (context: typeof recent & {priorDescription?: boolean}) => {
      const search = new ScriptureSearch()
      return new DescriptionFlow(search).finish(scene, context, 3500)
    }
    expect(decide({...recent,priorDescription:true}).hit).toMatchObject({book:'Mark',chapter:2})
    expect(decide(recent).hit).toBeNull()
    expect(decide({...recent,priorDescription:true,live:true}).hit).toBeNull()
  })
  it('allows explicit source changes and same-chapter refinements without taking over live Scripture', () => {
    const search = fake()
    const flow = new DescriptionFlow(search)
    expect(flow.finish('a general remark',recent,12999)).toEqual(still)
    expect(flow.finish('a new account',recent,13000).hit).toEqual(location)
    const jump = { ...location, sourceChange: true }
    search.suggest.mockReturnValue(jump)
    expect(flow.finish('return to the original account',recent,2300).hit).toEqual(jump)
    expect(flow.finish('return to the original account',{...recent,live:true},2500)).toEqual(still)
    expect(flow.finish('earlier in the story',{...recent,discussing:true},2700)).toEqual(still)
    search.suggest.mockReturnValue({ ...location, book:'Hebrews', chapter:7, verse:4 })
    expect(flow.finish('continue',{...recent,priorDescription:true},3000).hit?.verse).toBe(4)
    expect(flow.finish('continue',recent,3100)).toEqual(still)
  })

  it('protects a chapter while waiting for an explicit verse and replaces the anchor on new readings', () => {
    const search = fake()
    const flow = new DescriptionFlow(search)
    flow.observe({ book:'John',chapter:3 },100)
    expect(flow.finish('story',clear,1000)).toEqual(still)
    expect(flow.finish('story',clear,3100).hit).toBe(location)
    flow.observe({ book:'Mark',chapter:1 },4000)
    flow.observe(location,4100)
    expect(search.observe).toHaveBeenLastCalledWith(location,4100)
    expect(flow.finish('story',clear,5000).hit).toBe(location)
    flow.observe({ book:'Psalms',chapter:51 },5500)
    flow.reset()
    expect(search.reset).toHaveBeenCalledOnce()
    expect(flow.finish('story',clear,5600).hit).toBe(location)
  })

  it('releases an unfinished chapter on a new book call but never overrides a live reading', () => {
    const flow = new DescriptionFlow(fake())
    flow.observe({ book: 'Hebrews', chapter: 7 }, 1100)
    flow.observe({ book: 'Genesis' }, 1200)
    expect(flow.finish('the original blessing', recent, 1800).hit).toBe(location)
    expect(flow.finish('the original blessing', { ...recent, live: true }, 1900)).toEqual(still)
  })

  it('retains a shared cue without allowing a weaker guess and resets for prayer', () => {
    const search = fake()
    const flow = new DescriptionFlow(search)
    expect(flow.finish('shared cue',{...clear, ambiguous:true},100)).toEqual(still)
    expect(search.suggest).toHaveBeenCalledWith('shared cue',100)
    search.suggest.mockReturnValue(null)
    search.waitingForContext = true
    expect(flow.finish('without a source',clear,200)).toEqual(still)
    search.waitingForContext = false
    expect(flow.finish('a possible allusion',clear,300).allowMeaning).toBe(true)
    expect(flow.finish('let us pray',clear,400)).toEqual(still)
    expect(flow.finish('another sentence',{...clear,praying:true},500)).toEqual(still)
    expect(search.reset).toHaveBeenCalledTimes(2)
  })

  it('keeps greetings and invocations out of the optional meaning fallback', () => {
    const search = fake()
    search.suggest.mockReturnValue(null)
    const flow = new DescriptionFlow(search)
    for (const text of ['Church, praise the Lord!', 'Please, Father, have mercy.', 'Oh Lord, we bless you.']) {
      expect(flow.finish(text, clear)).toEqual(still)
    }
    expect(search.suggest).not.toHaveBeenCalled()
  })

  it('resolves a shared fragment only on a named source or distinct details across verses', () => {
    const search = fake()
    const flow = new DescriptionFlow(search)
    const context = { ...clear, ambiguous: true }
    const span = { ...location, verse: 18, endVerse: 20, precise: true, evidence: ['bread', 'wine', 'bless', 'enemy'] }
    search.suggest.mockReturnValue(span)
    expect(flow.finish('God Most High, Most High God', context)).toEqual(still)
    const detail = 'He brought out bread and wine, blessed him and thanked God for delivering his enemies.'
    expect(flow.finish(detail, context).hit).toBe(span)
    expect(flow.finish(detail, { ...context, live: true })).toEqual(still)
    const source = { ...location, precise: true, sourceChange: true }
    search.suggest.mockReturnValue(source)
    expect(flow.finish('Go to the original account', context).hit).toBe(source)
    search.waitingForContext = true
    expect(flow.finish('Go to the original account', context)).toEqual(still)
  })
})

describe('quote priority against the bundled Scripture catalogue', () => {
  const fragment = (book: string, chapter: number, verse: number, phrase: string) =>
    ({ book, chapter, verse, phrase, confidence: 1, matchedWords: phrase.split(' ').length })

  it('withholds shared wording on drafts and finals, including retellings without verbatim parallels', () => {
    const flow = new DescriptionFlow(new ScriptureSearch())
    for (const quote of [
      fragment('Mark', 16, 19, 'and sat down at the right hand of God'),
      fragment('Hebrews', 5, 6, 'you are a priest forever after the order of'),
      fragment('Genesis', 14, 20, 'gave Melchizedek a tenth of everything')
    ]) {
      flow.reset()
      expect(flow.allowDraft(quote.phrase, quote)).toBe(false)
      expect(flow.finish(quote.phrase, { ...clear, quote })).toEqual(still)
    }
  })

  it('preserves the complete quotation and an explicitly anchored reading until the anchor expires', () => {
    const flow = new DescriptionFlow(new ScriptureSearch())
    const quote = fragment('Mark', 16, 19, 'and sat down at the right hand of God')
    flow.observe({ book: quote.book, chapter: quote.chapter }, 100)
    expect(flow.allowDraft(quote.phrase, quote, 500)).toBe(true)
    expect(flow.finish(quote.phrase, { ...clear, quote }, 1000).preferQuote).toBe(true)
    expect(flow.allowDraft(quote.phrase, quote, 30100)).toBe(false)
    flow.reset()
    const full = fragment('Mark', 16, 19, 'After the Lord Jesus had spoken to them He was taken up into heaven and sat down at the right hand of God')
    expect(flow.allowDraft(full.phrase, full)).toBe(true)
    expect(flow.finish(full.phrase, { ...clear, quote: full }).preferQuote).toBe(true)
  })

  it('refuses an incidental short quote in an ordinary personal account', () => {
    const flow = new DescriptionFlow(new ScriptureSearch())
    const quote = fragment('Jeremiah', 15, 11, 'to plead on their behalf')
    const text = 'After service yesterday my sister asked me to go to the school to plead on their behalf.'
    expect(flow.allowDraft(text, quote)).toBe(false)
    expect(flow.finish(text, { ...clear, quote })).toEqual(still)
  })
})

describe('operator search', () => {
  it('returns a broad result only, with no manufactured verse or semantic filler', async () => {
    const search = fake()
    const finder = { find: vi.fn(async () => [asStory(location)!]) }
    for (const scope of ['book','chapter'] as const) {
      const hit = { ...location, scope }
      search.find.mockReturnValue(hit)
      const result = await findDescription(search,finder,['describe','the','argument'],false)
      expect(result).toEqual({ scope:broadScope(hit), passages:[] })
      expect(result.scope).not.toHaveProperty('verse')
      if (scope === 'book') expect(result.scope).not.toHaveProperty('chapter')
      expect(asStory(hit)).toBeNull()
    }
    expect(finder.find).not.toHaveBeenCalled()
  })

  it('respects uncertainty, then preserves the narrow supported result ahead of alternatives', async () => {
    const search = fake()
    const finder = { find: vi.fn(async () => [asStory({ ...location, verse:16, endVerse:24 })!]) }
    search.waitingForContext = true
    search.find.mockReturnValue(null)
    expect((await findDescription(search,finder,['shared','phrasing'],false)).passages).toEqual([])
    expect(finder.find).not.toHaveBeenCalled()
    search.waitingForContext = false
    search.find.mockReturnValue(location)
    expect((await findDescription(search,finder,['the','blessing'],false)).passages).toEqual([asStory(location)])
    expect(finder.find).toHaveBeenCalledWith(['the','blessing'],expect.any(Number),{spoken:false,isolated:true,checkedStory:true})
  })

  it('does not let a remembered name from the preacher alter a typed search', async () => {
    const detectStory = vi.fn(() => null)
    const finder = new AllusionFinder({ semantic:null, judge:null, detectStory })
    finder.names.note('Think about Noah', 100)
    const words = 'he went out and built it'.split(' ')
    await finder.find(words,200,{ isolated:true })
    expect(detectStory).toHaveBeenCalledExactlyOnceWith(words.join(' '))
    detectStory.mockClear()
    await finder.find(words,300,{ spoken:true })
    expect(detectStory).toHaveBeenCalledTimes(2)
  })
})
