import { address, bookOrder, overlap, sameChapter, type Chapter, type Location, type ScriptureCatalog, type ScopeHit, type Verse } from './scriptureCatalog'
import { broadBook, broadChapter, generalBook, letter, narration, normal, terms } from './scriptureTerms'
import { overview } from './scriptureBooks'

type Marked = { id:number, hit:string[], score:number }
export type Ranked = { start:Verse, end:Verse, hit:string[], score:number, extra:number, borrowed:boolean }
export type Evidence = { marked:Map<number,Marked>, verses:Marked[], query:Set<string> }
export function collect(c:ScriptureCatalog, query:Set<string>):Evidence {
  const marked=new Map<number,Marked>()
  for (const word of query) {
    const posting=c.postings.get(word)
    if (!posting || posting.length>5000) continue
    const weight=c.weight(word)
    for (const id of posting) {
      const m=marked.get(id)
      if (m) { m.hit.push(word); m.score+=weight }
      else marked.set(id,{id,hit:[word],score:weight})
    }
  }
  const verses=Array.from(marked.values()).filter(m=>m.hit.length>=2).sort((a,b)=>b.score-a.score)
  return {marked,verses,query}
}

export function exact(c:ScriptureCatalog, input:string, q:Set<string>) {
  const line=normal(input)
  if (line.split(' ').length<7) return []
  const rare=[...q].map(t=>c.postings.get(t)).filter((x):x is number[]=>!!x?.length).sort((a,b)=>a.length-b.length)[0]
  if (!rare) return []
  return rare.map(id=>c.verses[id]).filter(v=>(' '+normal(v.text)+' ').includes(' '+line+' '))
}

export function rank(c:ScriptureCatalog, evidence:Evidence, text:string, prior:Location|undefined, borrowed:Set<string>):Ranked[] {
  const {marked,verses,query}=evidence
  const results:Ranked[]=[]
  const starts=new Set<number>()
  for (const {id} of verses.slice(0,36)) for (let j=Math.max(c.chapterAt[id].first,id-3);j<=id;j++)
    if (marked.has(j)) starts.add(j)
  const commentary=letter.test(text), event=narration.test(text)
  const named=new Set([...text.matchAll(/\b[A-Z][a-z]{2,}\b/g)].flatMap(m=>[...terms(m[0])]))
  for (const i of starts) {
    const start=c.verses[i]
    const counts=new Map<string,number>(), cued=new Set<string>()
    let carry=false, anchors=0,cohesion=0
    for (let j=i; j<Math.min(c.chapterAt[i].end,i+4);j++) {
      const v=c.verses[j], m=marked.get(j)
      if (v.verse-start.verse!==j-i) break
      if (borrowed.size && !carry) carry=overlap(borrowed,terms(v.text)).some(t=>!query.has(t))
      const cue=c.cueWords.get(j)
      if (cue) for (const w of query) if (cue.has(w)) cued.add(w)
      if (!m) continue
      if (m.hit.length>=2) anchors++
      cohesion=Math.max(cohesion,m.hit.length)
      for (const t of m.hit) counts.set(t,(counts.get(t)??0)+1)
      if (counts.size<2 || anchors===0) continue
      if (j>i && [marked.get(i)!,m].some(edge=>{
        const unique=edge.hit.filter(t=>counts.get(t)===1)
        return unique.length===0 || unique.every(t=>/^(priest|king|jesus|abraham|melchizedek|high|meet|return|name)$/.test(t))
          || (unique.length===1 && edge.hit.length<2 && c.weight(unique[0])<1.35)
      })) continue
      const hit=[...counts.keys()]
      const extra=[...cued].filter(w=>!counts.has(w)).length
      const affinity=prior && sameChapter(prior,start)?0.86:prior?.book===start.book?0.28:0
      const frame=commentary!==event && (commentary===/^(?:[123] )?(?:Romans|Corinthians|Galatians|Ephesians|Philippians|Colossians|Thessalonians|Timothy|Titus|Philemon|Hebrews|James|Peter|John|Jude)$/.test(start.book)) ? .47:0
      const sectionContext=hit.length>=3 && [i-1,j+1,j+2].some(id=>c.verses[id]?.section===start.section &&
        marked.get(id)?.hit.some(t=>!counts.has(t) && c.directNames.has(t) && named.has(t))) ? .65:0
      const span=j>i && c.spans.has(address(start)+'-'+v.verse) ? 1.08 : 0
      // An introductory reminder or background detail at the edge should not
      // pull the verse before/after a coherent quotation into the result.
      let fringe=0
      if (j>i && counts.size>=4 && !span) for (const edge of [marked.get(i)!,m]) {
        const unique=edge.hit.filter(t=>counts.get(t)===1)
        if (unique.length===1 && (edge.hit.length===1 || counts.size>=6) && /^(remember|field|stand|land|day|hear|speak|woman|among|every)$/.test(unique[0]))
          fringe+=1.5
      }
      const score=c.mass(hit) + Math.min(1.5,.44*extra) + .12*anchors - 1.06*(j-i) + affinity + frame + sectionContext + span +
        (carry?.66:0) - Math.max(0,hit.length-cohesion-3)*.42 - fringe
      results.push({start,end:v,hit,score,extra,borrowed:carry})
    }
  }
  return results.sort((a,b)=>b.score-a.score)
}

export function scope(c:ScriptureCatalog, text:string, evidence:Evidence, best?:Ranked, continuing=false):ScopeHit|null {
  const {query:q,verses}=evidence
  const wantsBook=broadBook.test(text), wantsChapter=broadChapter.test(text)
  if (q.size<3) return null
  const knownChapter=best && !wantsBook && best.hit.length>=3 &&
    overlap(q,c.chapterCue.get(address({book:best.start.book,chapter:best.start.chapter}))??new Set()).length>=5
  const summary=!wantsChapter && !knownChapter && (!continuing || wantsBook || generalBook.test(text)) && overview(c,text,evidence,best)
  if (summary) return summary
  const byChapter=new Map<Chapter,Set<string>>()
  const byBook=new Map<string,Set<Chapter>>()
  for (const verse of verses.slice(0,100)) {
    const chapter=c.chapterAt[verse.id]
    let words=byChapter.get(chapter)
    if (!words) {
      words=new Set()
      byChapter.set(chapter,words)
      if (!byBook.has(chapter.book)) byBook.set(chapter.book,new Set())
      byBook.get(chapter.book)!.add(chapter)
    }
    for (const t of verse.hit) words.add(t)
  }
  const bestCoverage=(best?.hit.length??0)/q.size
  const bookRequest=wantsBook || /\b(?:opens|ends|starts|begins|throughout|keeps|whole|entire|overview|theme|summarises?)\b/i.test(text) &&
    (generalBook.test(text)||letter.test(text))
  if (!wantsChapter && (bookRequest || generalBook.test(text) || q.size>=6 && bestCoverage<.76)) {
    const scores=[]
    for (const doc of c.books.values()) {
      const headline=overlap(q,doc.headline)
      const terms=Array.from(q).filter(w=>doc.headline.has(w) || doc.selected.has(w))
      const count=byBook.get(doc.book)?.size??0
      if (terms.length<3 || headline.length<2 && count<2) continue
      const order=bookOrder(doc.book)
      const form=/\b(?:letters?|epistles?)\b/i.test(text) ? order>=45 && order<=65 :
        /\bgospels?\b/i.test(text) ? order>=40 && order<=43 : undefined
      const beginning=/\b(?:from|start\w*|begin\w*|open\w*|first)\b/i.test(text) ? overlap(q,doc.opening).length : 0
      const score=terms.reduce((n,t)=>{
        const rarity=Math.log(1+66/(c.bookFrequency.get(t)??1))
        return n+(doc.headline.has(t)?1.45:0.79)*rarity
      },0)+Math.min(count,4)*.56+(beginning>=2 ? 2.25+beginning : 0)+(form===true?1.4:form===false?-2.5:0)
      scores.push({doc,score,terms,count,headline})
    }
    scores.sort((a,b)=>b.score-a.score)
    const winner=scores[0]
    if (winner) {
      const {doc,terms,headline,count,score}=winner
      const explicit=bookRequest || generalBook.test(text) && /\b(?:book|letter|epistle|gospel|collection|writing)\b/i.test(text) && !/\b(?:verse|line|passage|back to|chapter|where (?:he|she|it))\b/i.test(text)
      const spread=count>=2 || doc.chapters<=2 || headline.length>=4
      const strong=score>=(explicit?6:12) && score>(scores[1]?.score??0)*(explicit?1.1:1.23)
      const distinct=terms.filter(t=>!best?.hit.includes(t)).length
      const outside=Math.min(...[...byChapter].filter(([ch])=>ch.book===doc.book).map(([,words])=>terms.filter(w=>!words.has(w)).length))
      const cohesive=headline.length>=5 && headline.length>=q.size*.58 && score>14 && !narration.test(text)
      if (strong && (wantsBook || count>0 || headline.length>=4) && (wantsBook || distinct>=2 && outside>=2 || cohesive && distinct>=3) && (explicit && (spread || headline.length>=2 && terms.length>=4 || wantsBook)
        || cohesive && terms.length>=6 && bestCoverage<.68
        || !explicit && spread && terms.length>=6 && headline.length>=3 && distinct>=3 && count>=2 &&
          terms.length>=q.size*.47 && bestCoverage<.63 && !letter.test(text) && !narration.test(text) &&
          /\b(?:then|later|ends|begins|from|finally|goes on)\b/i.test(text))) {
        return c.hit({book:doc.book},terms,.86)
      }
    }
  }
  if (wantsBook) return null
  const candidates=[]
  for (const [chapter,words] of byChapter) {
    const coverage=overlap(q,c.chapterCue.get(address(chapter))??new Set<string>())
    const extra=Array.from(words).filter(t=>!best?.hit.includes(t))
    const enriched=Array.from(new Set([...words,...coverage]))
    const first=verses.find(v=>c.chapterAt[v.id]===chapter)
    const spread=first && verses.some(v=>c.chapterAt[v.id]===chapter && Math.abs(first.id-v.id)>4 &&
      v.hit.some(t=>!first.hit.includes(t)) && first.hit.some(t=>!v.hit.includes(t)))
    const wide=coverage.length>=5 && enriched.length>=7 && (extra.length>=3 || !best || !sameChapter(chapter,best.start))
    if (wantsChapter ? enriched.length<3 : !spread || words.size<6 || extra.length<2 ||
      !(wide || words.size>=q.size*.55) || (!wide && (!/\b(?:then|start\w*|end\w*|chapter|from|later|outline|afterwards|goes on)\b/i.test(text) || extra.length<3))) continue
    const score=c.mass(words)+.7*coverage.length+(best&&sameChapter(best.start,chapter)?2:0)
    candidates.push({chapter,score,enriched})
  }
  candidates.sort((a,b)=>b.score-a.score)
  const top=candidates[0]
  if (top && top.score>(candidates[1]?.score??0)*1.12 && (wantsChapter || top.score>(best?.score??0)+1.4))
    return c.hit({book:top.chapter.book,chapter:top.chapter.chapter},top.enriched,.86)
  return null
}
