import { describe, test, expect, beforeAll } from 'vitest'
import { ScriptureSearch } from './scriptureSearch'
import { catalog, address, parse } from './scriptureCatalog'
import { links } from './scriptureLinks'
import { normal } from './scriptureTerms'
import descriptions from '../data/passages/search-books.json'
import corpus from '../data/passages/bsb-sections.json'
import index from '../data/passages/scripture-index.json'
import { createHash } from 'node:crypto'

beforeAll(()=>new ScriptureSearch().warm(),30_000)

describe('source coverage',()=>{
  test('the posting order follows the actual public-domain text, including edition gaps',()=>{
    const c=catalog()
    expect(createHash('sha256').update(JSON.stringify(corpus.sections)).digest('hex')).toBe(index.source)
    expect(c.byRef.size).toBe(31085)
    expect(c.chapters).toHaveLength(1189)
    expect(c.sections.size).toBe(3086)
    expect(c.books.size).toBe(66)
    expect(index.vocabulary.length).toBe(index.postings.length)
    expect(index.postings.every(ids=>ids.every((n,i)=>n>=0 && n<c.verses.length && (!i||n>ids[i-1])))).toBe(true)
    expect(index.overlaps.every(([n,...other])=>other.every(id=>c.verses[id].book!==c.verses[n].book && c.parallels.get(id)?.includes(n)))).toBe(true)
    for (const link of links) for (const ref of [link.original,...link.later]) {
      const a=parse(ref)
      for(let verse=a.verse!;verse<=(a.endVerse??a.verse!);verse++)
        expect(c.byRef.has(address({...a,verse})),ref).toBe(true)
    }
  })
  test('the editorial excerpts and both sides of each contrast resolve to the intended books',()=>{
    const c=catalog()
    for (const doc of descriptions.books) {
      expect(doc.points).toHaveLength(4)
      expect(new Set(doc.points.map(p=>p.ref)).size).toBe(4)
      expect(doc.anchors.every(ref=>c.byRef.get(ref)?.book===doc.book)).toBe(true)
      for(const point of doc.points) {
        expect(doc.anchors).toContain(point.ref)
        expect(normal(c.byRef.get(point.ref)!.text)).toContain(normal(point.words))
      }
      expect(c.byRef.get(doc.contrast.here)?.book).toBe(doc.book)
      expect(c.byRef.has(doc.contrast.other)).toBe(true)
      expect(c.byRef.get(doc.contrast.other)!.book).not.toBe(doc.book)
    }
  })
  test('all 66 entries can be retrieved from separate editorial details without leaking verse one',()=>{
    const engine=new ScriptureSearch()
    for (const book of descriptions.books) {
      const text='What book is this about? '+book.points.slice(0,3).map(p=>p.cue).join(' And then ')
      const hit=engine.find(text)
      expect(hit,book.book).toMatchObject({scope:'book',book:book.book})
      expect(hit).not.toHaveProperty('chapter')
      expect(hit).not.toHaveProperty('verse')
    }
  },30_000)
})

describe('ordered speech',()=>{
  test('the same return cue uses the previous reading and expires with the reading',()=>{
    const s=new ScriptureSearch()
    const cue='Please go back to the first reading.'
    const bridge='For all have sinned and fall short of the glory of God,'
    expect(s.suggest(cue,100)).toBeNull()
    for (const [book,text] of [
      ['Genesis','In the beginning God created the heavens and the earth.'],
      ['John','In the beginning was the Word, and the Word was with God, and the Word was God.'],
    ]) {
      s.reset()
      expect(s.suggest(text,1000)).toMatchObject({book,chapter:1,verse:1})
      expect(s.suggest(bridge,3500)).toMatchObject({book:'Romans',chapter:3,verse:23})
      expect(s.suggest(cue,5500)).toMatchObject({book,chapter:1,verse:1,sourceChange:true})
      expect(s.suggest(cue,40000)).toBeNull()
    }
    s.observe({book:'Exodus',chapter:3,verse:14},42000)
    s.observe({book:'Acts',chapter:7,verse:32},44000)
    s.reset()
    expect(s.suggest(cue,46000)).toBeNull()
  })
  test('a chapter, a book and a passage have different supported scope',()=>{
    const engine=new ScriptureSearch()
    const chapter=engine.find('Show us the chapter about the lost sheep, a woman looking for a coin, and a son who wasted his inheritance.')
    expect(chapter).toMatchObject({scope:'chapter',book:'Luke',chapter:15})
    expect(chapter).not.toHaveProperty('verse')
    expect(engine.find('Which letter opens with God speaking through His Son, teaches permanent priesthood and has that roll call of faith?')).toMatchObject({scope:'book',book:'Hebrews'})
    expect(engine.find('In the beginning was the Word and the Word was with God and the Word was God.')).toMatchObject({book:'John',chapter:1,verse:1})
  })
  test('distinguishes the earlier account, the exposition and a subsequent clarification',()=>{
    const engine=new ScriptureSearch()
    expect(engine.suggest('See how Abraham gave the king a tenth of everything.',0)).toBeNull()
    expect(engine.waitingForContext).toBe(true)
    expect(engine.suggest('The king of Salem brought out bread and wine.',2500)).toMatchObject({book:'Genesis',chapter:14,verse:18})
    expect(engine.suggest('Now the writer says his name means king of righteousness, and he is king of peace.',4000)).toMatchObject({book:'Hebrews',chapter:7,verse:2})
    expect(engine.suggest('The Lord has sworn and will not change his mind, you are a priest forever.',5000)).toBeNull()
    expect(engine.suggest('The original song please.',6000)).toMatchObject({book:'Psalms',chapter:110,verse:4})
    expect(engine.suggest('Back to the quotation in the letter then.',7000)).toMatchObject({book:'Hebrews',chapter:7,verse:21})
  })
  test('parallel accounts need more than a name and the things the king did not ask for',()=>{
    const engine=new ScriptureSearch()
    const follow=(text:string)=>{
      engine.reset()
      expect(engine.suggest('Solomon',0)).toBeNull()
      return engine.suggest(text,2300)
    }
    expect(follow('He asked for a heart that could tell right from wrong instead of a long life and riches.'))
      .toMatchObject({book:'1 Kings',chapter:3,verse:9})
    expect(follow('He asked for wisdom and knowledge to govern, and God gave him wealth and honor as well.'))
      .toMatchObject({book:'2 Chronicles',chapter:1})
    expect(follow('He didn’t request riches, long life or the death of his enemies.')).toBeNull()
    expect(engine.waitingForContext).toBe(true)
  })
  test('shared Gospel stories wait until the detail distinguishes them',()=>{
    const engine=new ScriptureSearch()
    expect(engine.suggest('They tore up a roof to lower the paralysed man to Jesus.',1000)).toBeNull()
    expect(engine.suggest('Which account mentions the tiles?',5000)).toMatchObject({book:'Luke',chapter:5,verse:19})
    expect(engine.suggest('He took five loaves and two fish and fed about five thousand men.',10000)).toBeNull()
    expect(engine.suggest('I mean the account in which Andrew brought up the boy with barley loaves.',12000)).toMatchObject({book:'John',chapter:6})
  })
  test('short moves between prophecy and later use expire or reset',()=>{
    const engine=new ScriptureSearch()
    const cue='God poured out the Spirit on all flesh, young men saw visions and the old men dreamed dreams.'
    const follow='I am asking for the original prophecy.'
    expect(engine.suggest(cue,1000)).toBeNull()
    expect(engine.find(follow)).toBeNull()
    expect(engine.suggest(follow,3000)).toMatchObject({book:'Joel',chapter:2})
    expect(engine.suggest('Now where is this quoted in the story of Pentecost?',4500)).toMatchObject({book:'Acts',chapter:2})
    engine.suggest(cue,6000)
    expect(engine.suggest(follow,38000)).toBeNull()
    engine.suggest(cue,40000)
    engine.reset()
    expect(engine.suggest(follow,41000)).toBeNull()
  })
  test('short requests do not turn unrelated logistics or personal experiences into sources',()=>{
    const s=new ScriptureSearch()
    for (const line of ['The ushers have to count the bread and wine again.', 'My brother paid his tithe out of the money from his shop.',
      'Please take the bus to the overflow.', 'Someone is asking about the priest.', 'David fled from Goliath with five stones.'])
      expect(s.find(line),line).toBeNull()
  })
})
