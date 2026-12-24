import { address, bookOrder, overlap, parse, sameChapter, type ScriptureCatalog, type Location, type Verse } from './scriptureCatalog'
import type { Evidence, Ranked } from './scriptureRank'
import { letter, normal, terms } from './scriptureTerms'
import { linkOf } from './scriptureLinks'

const returning=/\b(?:back (?:to|in|inside|with)|return to|revisit|go again to|the first (?:one|reading|account|telling|version|place|passage))\b/i
const earlier=/\b(?:original|source|quotation|quoted?|quoting|old saying|initial story)\b/i
const detail=/\b(?:how long|how many|why|what|who|where|when|instruction|reply|answer)\b/i
const duration=/\b(?:days?|weeks?|months?|years?|hours?|nights?)\b/i
const speech=/[“"?]/
const saying=/\b(?:asks?|begs?|tell\w*|repli\w*|shout\w*|said|command\w*|say\w*)\b/i
const pointing=/\b(?:first|previous|former|other) (?:one|account|reading|telling|passage|book|chapter|version|text)\b/i

/** Return to the last different reading. A short request without any new detail
 * must identify the previous side. Otherwise use the wording to locate an
 * answer near that reading without copying the earlier verse mechanically. */
export function revisit(c:ScriptureCatalog, recent:Location[], text:string, e:Evidence, best?:Ranked) {
  if (recent.length<2 || !returning.test(text) || earlier.test(text)) return
  const current=recent[0], last=recent.find(r=>r.book!==current.book)
  if (!last) return
  const wantsLetter=letter.test(text)
  if (wantsLetter && (bookOrder(last.book)<45 || bookOrder(last.book)>65)) return
  const {query:q,marked}=e
  if (!detail.test(text) && (pointing.test(text) || wantsLetter) && q.size<=3) {
    return c.hit(last,['previous reading'],.87)
  }
  if (best && best.hit.length>=4 && sameChapter(last,best.start) && best.score>=7) return
  const from=c.byRef.get(address(last))
  if (!from || q.size>20) return
  const chapter=c.chapterAt[from.id]
  const ending=from.id+((last.endVerse??last.verse!)-last.verse!)
  const howLong=/\bhow long\b/i.test(text)
  const why=/\bwhy\b/i.test(text)
  const next=/\b(?:next|again|after|then|afterwards|follows?)\b/i.test(text)
  const asked=/\b(?:ask\w*|question)\b/i.test(text)
  // When the intervening reading is quoted here, the question or conclusion
  // *after* the quotation is stronger evidence than an earlier similar line.
  const source=c.byRef.get(address(current))
  const link=linkOf(current)
  const parallels=source ? (c.parallels.get(source.id)??[]).map(id=>c.verses[id]) : []
  const cited=link?.later.map(parse).find(loc=>sameChapter(loc,last)) ??
    parallels.find(v=>sameChapter(v,last))
  const citationEnd=cited?.verse ? ('endVerse' in cited && cited.endVerse || cited.verse) : undefined
  const list=[]
  for(let id=Math.max(chapter.first,from.id-4);id<Math.min(chapter.end,ending+12);id++){
    const v=c.verses[id], hit=marked.get(id)?.hit??[]
    const prev=id>=from.id && id<=ending
    const durationAnswer=howLong && duration.test(v.text)
    const asks=asked && v.text.includes('?')
    const relevance=hit.filter(w=>!/^(long|again|away|back|answer|question|part|first|letter|people)$/.test(w))
    const nearby=[id-1,id+1].some(i=>c.chapterAt[i]===chapter && marked.get(i)?.hit.some(t=>!hit.includes(t)))
    if (durationAnswer ? !nearby && !relevance.length : !relevance.length) continue
    if (!durationAnswer && !asks && relevance.length===1 && c.weight(relevance[0])<1.15 && !next && !nearby) continue
    const repeated=relevance.some(t=>normal(v.text).split(' ').filter(w=>w===t).length>=2)
    const afterQuote=citationEnd && v.verse>citationEnd && v.verse-citationEnd<=2
    const score=c.mass(relevance)+(repeated?.7:0)+(durationAnswer?5:0)+(asks?3:0)+(nearby?.65:0)+
      (afterQuote && !why ? 2.3 : 0) +
      (saying.test(text)&&speech.test(v.text)?1:0) + (next && id>ending?1.2:0) -
      (prev && !why?4.2:0) - Math.abs(id-ending)*.12
    list.push({v,score,hit})
  }
  list.sort((a,b)=>b.score-a.score)
  const top=list[0]
  if (!top || top.score<1.45 || list[1] && top.score-list[1].score<.35) return
  const {v,hit}=top
  if ((q.size>12 || best && best.hit.length>=5) && (hit.length<3 || top.score<(best?.score??0)*.7)) return
  // Include the continuation when a purpose clause completes the sentence.
  const tail=c.verses[v.id+1]
  const endVerse=why && tail && sameChapter(v,tail) && tail.verse===v.verse+1 &&
    /^[“"]?(?:that|so that|because|in order|for)\b/i.test(tail.text) && /[,;:]$/.test(v.text) ? tail.verse : undefined
  return c.hit({...v,endVerse},['previous reading',...hit],.83)
}

/** Look inside a parallel account before unrelated chapters with similar wording. */
export function parallelScene(c:ScriptureCatalog, current:Location, text:string, e:Evidence) {
  if (!/\b(?:other|another|parallel|second|different) (?:telling|version|writer|gospel|record|account)\b/i.test(text)) return
  const here=c.byRef.get(address(current))
  if (!here) return
  const candidates=[]
  for (const section of c.sameTitle.get(here.section.title)??[]) {
    if (section.book===current.book) continue
    for (const {verse} of section.verses) {
      const v=c.byRef.get(address({...section,verse}))!
      const hit=e.marked.get(v.id)?.hit??[]
      if (hit.length>=2) candidates.push({v,hit,score:c.mass(hit)})
    }
  }
  candidates.sort((a,b)=>b.score-a.score)
  const top=candidates[0]
  if (top && top.score>=3.2 && top.score>(candidates[1]?.score??0)+.8)
    return c.hit(top.v,top.hit,.9)
}

/** A direct question about someone's words needs the line of dialogue.
 * Use the local names, original phrase order and surrounding speaker context. */
export function dialogue(c:ScriptureCatalog,text:string,e:Evidence,best?:Ranked) {
  if (!saying.test(text) || !/\b(?:find|where|which|what|can you)\b/i.test(text) ||
      (best && best.hit.length>=4 && best.start===best.end)) return
  const query=normal(text)
  const names=new Set([...text.matchAll(/\b[A-Z][a-z]{2,}\b/g)].filter(m=>m.index>0)
    .flatMap(m=>[...terms(m[0])]).filter(w=>c.postings.has(w)))
  const matches=[]
  for (const {id,hit,score} of e.verses.slice(0,40)) {
    const v:Verse=c.verses[id]
    if (!speech.test(v.text) || !overlap(hit,names).length) continue
    const words=normal(v.text).split(' ')
    const shared=words.filter((_,i)=>i>=2 && (' '+query+' ').includes(' '+words.slice(i-2,i+1).join(' ')+' ') &&
      overlap(terms(words.slice(i-2,i+1).join(' ')),e.query).length).length
    if (!shared && !(hit.length>=4 && v.text.includes('?'))) continue
    const context=[id-1,id+1].some(j=>c.verses[j]?.section===v.section && e.marked.get(j)?.hit.some(t=>names.has(t)&&!hit.includes(t)))
    const speaker=/\b(?:replied|cried|asked|answered|begged|called out|pleaded)\b/i.test(v.text)
    matches.push({v,hit,score:score+.6*shared+(context?.9:0)+(speaker?1.1:0)})
  }
  matches.sort((a,b)=>b.score-a.score)
  const top=matches[0]
  if (top && top.score>=4 && top.score>(matches[1]?.score??0)+.55 && (!best || top.score>best.score-1.2))
    return c.hit(top.v,top.hit,.85)
}
