import { bookOrder, overlap, type ScriptureCatalog } from './scriptureCatalog'
import { broadBook, generalBook, letter } from './scriptureTerms'
import type { Evidence, Ranked } from './scriptureRank'

const opening = /\b(?:begins?|beginning|start\w*|opens?|opening|first|from)\b/i
const closing = /\b(?:ends?|ending|clos\w+|leaves us|finish\w*|last|finally)\b/i
const sequence = /\b(?:then|later|finally|afterwards|by the end|eventually|at the beginning|towards? the end|goes on|years after|throughout)\b/i
const request = /\b(?:verse|passage|chapter|original|extract|i mean|that moment|what did|why did|which part|find the|(?:other|same|first) account|actual (?:event|story)|story itself|the day|argues? that)\b/i
const survey = /\b(?:to|through|about|and|where|from)\b|[,.;]\s/gi
const epistles = /\b(?:letters?|epistles?|(?:apostle|paul) (?:show\w*|say\w*|write\w*|explain\w*|ask\w*|remind\w*|remember\w*|warn\w*|instruct\w*|speak\w*|tell\w*|addres\w*|correct\w*|teach\w*|tackle\w*))\b/i
const gospel = /\b(?:this|that|the|which|what) gospel\b/i

/**
 * A description can move between widely separated scenes. Count the books that
 * contain each word and each pair of words found together in one actual verse.
 * This gives "fig tree" a different weight from two unrelated common words.
 * A strong single-scene match, an explicit passage request or a tie stays local.
 */
export function overview(c:ScriptureCatalog, text:string, evidence:Evidence, best?:Ranked) {
  const {marked, query:q}=evidence
  const requested=broadBook.test(text)
  const genre=generalBook.test(text) || letter.test(text) || epistles.test(text)
  const explicit=requested || genre && !request.test(text)
  if (q.size<5 || (!requested && (request.test(text) || (best?.hit.length??0)>=q.size*.63))) return
  const panorama=sequence.test(text) || closing.test(text) || opening.test(text)
  if (!explicit && (q.size<7 || text.length<90 || !(sequence.test(text) || closing.test(text) ||
      (text.match(survey)?.length??0)>=3))) return
  if (!requested && best) {
    if (best.hit.length>=6 && best.score>10) return
    if (!explicit && !panorama && best.hit.length>=4 && best.score>7 &&
        best.hit.filter(w=>c.weight(w)>=2).length>=2) return
    const local=new Set<string>()
    for (let i=Math.max(0,best.start.id-4);i<=best.end.id+4;i++)
      if (c.verses[i]?.section===best.start.section)
        for (const w of marked.get(i)?.hit??[]) local.add(w)
    if (!panorama && !explicit && local.size>=q.size*.6 ||
        local.size>=q.size*.62 && !closing.test(text) && !generalBook.test(text)) return
  }
  const frequency=new Map<string,number>(), pairCount=new Map<string,number>()
  type Word={ count:number, proximity:number }
  type Doc={ words:Map<string,Word>, pairs:Set<string>, chapters:Set<number> }
  const docs=new Map<string,Doc>()
  for (const {id,hit} of marked.values()) {
    const {book,chapter}=c.verses[id]
    let d=docs.get(book)
    if (!d) {
      d={words:new Map(),pairs:new Set(),chapters:new Set()}
      docs.set(book,d)
    }
    const near=new Set(hit)
    for (let j=id-2;j<=id+2;j++) {
      if (j===id || c.chapterAt[j]!==c.chapterAt[id]) continue
      const neighbor=marked.get(j)
      if (neighbor) for (const w of neighbor.hit) near.add(w)
    }
    if (near.size>1) d.chapters.add(chapter)
    for (let i=0;i<hit.length;i++) {
      const w=hit[i]
      let entry=d.words.get(w)
      if (!entry) {
        entry={count:0,proximity:0}
        d.words.set(w,entry)
        frequency.set(w,(frequency.get(w)??0)+1)
      }
      entry.count++
      entry.proximity=Math.max(entry.proximity, Math.min(3,.6*(hit.length-1)+.4*(near.size-1)))
      for (let j=i+1;j<hit.length;j++) {
        const pair=w+' '+hit[j]
        if (d.pairs.has(pair)) continue
        d.pairs.add(pair)
        pairCount.set(pair,(pairCount.get(pair)??0)+1)
      }
    }
  }
  const starts=opening.test(text), ends=closing.test(text)
  const scored=[]
  for (const doc of c.books.values()) {
    const d=docs.get(doc.book)
    if (!d) continue
    const order=bookOrder(doc.book)
    const form=epistles.test(text) ? order>=45 && order<=65 :
      gospel.test(text) ? order>=40 && order<=43 : undefined
    const clues=[]
    let score=0
    for (const w of q) {
      const editorial=doc.headline.has(w)?1.55:doc.selected.has(w)?.82:0
      const selected=editorial*Math.log1p(c.books.size/(c.bookFrequency.get(w)??1))
      const m=d.words.get(w)
      const source=m ? Math.log1p(c.books.size/frequency.get(w)!)*(1+Math.log1p(m.count)*.08)
        + m.proximity*.4*c.weight(w) : 0
      if (source || selected) clues.push(w)
      score+=Math.max(selected,source)+.22*Math.min(selected,source)
    }
    const pairs=Array.from(d.pairs,p=>Math.log1p(40/pairCount.get(p)!)).sort((a,b)=>b-a)
    for (const strength of pairs.slice(0,5)) score+=strength*.65
    const edge=(from:number,to:number)=>{
      const words=new Set<string>()
      for (let i=from;i<to;i++) for (const t of marked.get(i)?.hit??[]) words.add(t)
      if (words.size>=2) score+=Math.min(8,c.mass(words)*1.5)
    }
    if (starts) edge(doc.first, Math.min(doc.last,doc.first+14))
    if (ends) edge(Math.max(doc.first,doc.last-14),doc.last)
    // Correct the advantage that a long narrative has over a short letter.
    score*=(form===true?1.45:form===false?.70:1)/(1+Math.log1p(doc.chapters/6)*.17)
    if (best && best.start.book===doc.book && best.hit.length>=4) score*=1.065
    scored.push({doc,score,clues,chapters:d.chapters.size,pairs:pairs.length})
  }
  scored.sort((a,b)=>b.score-a.score)
  const top=scored[0]
  if (!top) return
  const {doc,clues,score,chapters,pairs}=top
  const outside=clues.filter(w=>!best?.hit.includes(w))
  const corroborated=best && best.start.book===doc.book && best.hit.length>=3
  const short=doc.chapters<=2
  if (clues.length<5 || clues.length<q.size*.47 || pairs<1 || score<16 ||
      !requested && (outside.length<(short||explicit||panorama?2:3) || !short && chapters<2 && overlap(q,doc.headline).length<4) ||
      !explicit && !short && !panorama && chapters<2 ||
      score<(scored[1]?.score??0)*(corroborated?1.025:explicit?1.045:1.12)) return
  return c.hit({book:doc.book},clues,.87)
}
