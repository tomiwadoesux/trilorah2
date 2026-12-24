import { PassageMatcher, hasKnownStoryContradiction, isContemporaryTalk } from './passageMatcher'
import { address, bookOrder, catalog, overlap, sameChapter, type Location, type ScopeHit, type ScriptureCatalog, type Section } from './scriptureCatalog'
import { collect, exact, rank, scope, type Ranked } from './scriptureRank'
import { cueLink, followLink, followOverlap, linkOf, sourceRole, type Link } from './scriptureLinks'
import { dialogue, parallelScene, revisit } from './scriptureRecall'
import { backRef, broadBook, broadChapter, letter, lyric, narration, ordinary, recall, terms, textual } from './scriptureTerms'

export type { ScopeHit } from './scriptureCatalog'
type Memory = { at:number, ref:Location }
const biography=/\b(?:my|our|your) (?:father|mother|friend|wife|brother|husband|uncle|company|son|daughter)\b/i
const specific=/\b(?:verse|one line|that line|that part|just the|only the|where he says|let us read)\b/i
const contrast=/\b(?:other priests|without|nobody|unlike|whereas|instead|why|different order)\b/i
const aside=/\b(?:hold on|wait (?:first|please|a moment)|check my notes|give me a second|cancel that)\b|^(?:(?:please|abeg|oya|just|now)[, ]+)*leave (?:it|that)\b/i
const letterBook=(book:string)=>bookOrder(book)>=45 && bookOrder(book)<=65
const generic=new Set(['king','name','bring','meet','high','life','live','good','goodness','way','heart','hand','take','world','speak','sit','other','every','even','hear','man','law','power','know','forever','day','more','best','whether','year','love','great','placed','single','morning','help','working','thank','wrong','turn','inside','away','case','work','around'])
const signalOf=(r:Ranked)=>r.hit.filter(w=>!generic.has(w) && w!=='without')
const scene=/\b(?:account|gospel|record|version|telling|records|narrative|story)\b/i
const meaningful=(q:Set<string>,words:string[])=>words.filter(w=>q.has(w)).length
let fallback:PassageMatcher|undefined
function story() {return fallback??=new PassageMatcher()}

function ambiguous(q:Set<string>,text:string):boolean {
  if (q.size<6 && meaningful(q,['battle','fight','stand','firm'])>=3 && !textual.test(text)) return true
  if (q.has('right-hand') && q.has('sit') && !q.has('sacrifice') && !q.has('purify') &&
    !q.has('ascend') && !q.has('tabernacle') && !q.has('cross') && !q.has('heaven')) return true
  if (q.has('tenth') && !letter.test(text) && !narration.test(text) &&
    !meaningful(q,['bread','wine','levi','ancestor','birth','salem','righteousness','peace','spoil','enemy','creator','greater'])) return true
  if (q.has('priest') && q.has('forever') && !sourceRole(text) && !letter.test(text) &&
    !contrast.test(text) && !meaningful(q,['guarantee','covenant','indestructible','life','intercede','save','permanent','priesthood','son']) &&
    !(q.has('melchizedek') && q.has('oath') && q.has('irrevocable'))) return true
  if (q.has('bless') && q.has('king') && q.has('priest') && !narration.test(text) &&
      !meaningful(q,['bread','wine','salem','righteousness','peace','creator'])) return true
  if (q.has('bread') && q.has('wine') && !meaningful(q,['priest','abraham','melchizedek','salem','bless','king','silver','governor','donkey','tenth'])) return true
  return false
}

// A direct passage fallback must stand on the current words. A name alone cannot
// resurrect a previous story, even if a broad section contains all the words.
function directStory(c:ScriptureCatalog, text:string, q:Set<string>):ScopeHit|null {
  if (q.size<3 || biography.test(text)) return null
  const result=story().detect(text)
  if (!result) return null
  const {book,chapter,verse,endVerse,evidence,score,passageId}=result
  const section=c.sections.get(passageId)
  if (!section) return null
  if (q.size<=4 && evidence.length<=3 && !evidence.some(w=>w.includes('-'))) return null
  if (score<30 && !evidence.some(t=>t.includes('-'))) {
    if (/\b(?:you|your|yourself)\b/i.test(text) && !textual.test(text)) return null
    const words=terms(evidence.join(' '))
    const heading=overlap(words,terms(section.title)).length
    const density=Math.max(...section.verses.map(v=>overlap(words,terms(v.text)).length))
    const action=evidence.some(t=>t.endsWith('ed') && (c.postings.get(t)?.length??0)<=10)
    if (density<3 && !(density>=2 && (heading || score>=23)) && heading<2 && !(action && density && evidence.length>=4)) return null
  }
  return c.hit({book,chapter,verse,endVerse},evidence,.78,verse===endVerse)
}

function uniqueParallel(c:ScriptureCatalog, hit:ScopeHit, q:Set<string>, anchor?:Location):ScopeHit|null {
  if (!hit.passageId || anchor && sameChapter(anchor,hit)) return hit
  const section=c.sections.get(hit.passageId)
  if (!section) return hit
  const parallel=c.sameTitle.get(section.title)??[]
  if (parallel.length<2) return hit
  const options=parallel.filter(s=>s.book!==section.book)
  if (!options.length) return hit
  const list=(s:typeof section)=>terms(s.verses.map(v=>v.text).join(' '))
  const here=overlap(q,list(section))
  if (options.some(s=>{
    const other=list(s)
    const more=here.filter(w=>!other.has(w))
    // The historical books also retell the same event. Where every
    // supported clue is shared, brevity in one source is not disambiguation.
    if (bookOrder(hit.book)<40 || bookOrder(hit.book)>43) return here.length>=3 && !more.length
    const number=here.length>=5 && more.some(t=>/^(?:two|three|four|five|seven|twelve|forty|hundred|thousand)$/.test(t))
    return here.length>=3 && more.length<2 && !number && !more.some(t=>c.weight(t)>1.9)
  })) return null
  return hit
}

/** Session-local dialogue, read-only shared BSB postings. A null result is never a request
 * to put anything on screen. waitingForContext also vetoes a less precise fallback. */
export class ScriptureSearch {
  private history:Memory[]=[]
  private named?:{at:number,words:Set<string>}
  private pending?:{at:number,link:Link,terms:Set<string>}
  private previous?:{at:number,text:string}
  private parallel?:{at:number,sections:Section[]}
  private last=0
  private waiting=false
  private weak=false
  get waitingForContext(){return this.waiting}
  /** Only soft lexical ties may be reconsidered using independent semantic evidence. */
  get unresolved(){return this.weak}
  warm(){catalog();story()}
  reset(){this.history=[];this.pending=undefined;this.named=undefined;this.previous=undefined;this.parallel=undefined;this.last=0;this.waiting=false;this.weak=false}
  observe(ref:Location,now=Date.now()){
    const history=this.history.filter(item=>now>=item.at && now-item.at<20000)
    this.reset()
    this.history=history
    if (ref.book && bookOrder(ref.book)) this.remember(ref,now)
  }
  private remember(ref:Location,now:number) {
    this.last=now
    this.history=[{ref,at:now},...this.history.filter(x=>address(x.ref)!==address(ref))].slice(0,4)
    const link=linkOf(ref)
    if (link) this.pending={at:now,link,terms:this.pending?.link===link?this.pending.terms:new Set()}
  }
  find(text:string):ScopeHit|null {
    const fresh=new ScriptureSearch()
    const hit=fresh.suggest(text)
    this.waiting=fresh.waitingForContext
    this.weak=fresh.unresolved
    return hit
  }
  private hold(weak=false){this.waiting=true;this.weak=weak;return null}
  suggest(input:string,now=Date.now()):ScopeHit|null {
    if (now<this.last || now-this.last>30000) this.reset()
    this.last=now
    this.waiting=false
    this.weak=false
    const text=input.trim().slice(-1800)
    if (!text || aside.test(text)) return this.hold()
    const c=catalog()
    const prior=this.history.filter(x=>now-x.at<=20000).map(x=>x.ref)
    const anchor=prior[0]
    const old=this.pending && now-this.pending.at<14000 ? this.pending : undefined
    const parallels=this.parallel && now-this.parallel.at<12000 ? this.parallel.sections : undefined
    this.parallel=undefined
    const before=this.previous && now-this.previous.at<11000?this.previous.text:''
    const personal=ordinary(text)||isContemporaryTalk(text.toLowerCase())
    const pivot=personal ? text.match(/\b(?:but|then|remembered|scripture says|it is written)\b(.{28,})/i)?.[1] : undefined
    if (hasKnownStoryContradiction(text) || personal && !pivot) {this.reset();return this.hold()}
    const speech=pivot||text
    const q=terms(speech)
    const borrowed=this.named && now-this.named.at<=15000 && backRef.test(speech)?this.named.words:new Set<string>()
    const names=[...speech.matchAll(/\b[A-Z][a-z]{3,}\b/g)].flatMap(m=>[...terms(m[0])])
    this.named={at:now,words:new Set(names.filter(t=>c.postings.has(t)&&c.weight(t)>1.25))}
    this.previous={at:now,text:speech}
    const mode=sourceRole(speech), isLetter=letter.test(speech)
    const change=recall.test(speech) || !!mode || isLetter || /\b(?:quoted|quoting|switch|fulfil\w*)\b/i.test(speech)
    const matched=cueLink(q,speech)
    const cue=matched && (overlap(matched.signal,q).length>=2 || old?.link===matched ||
      prior.some(p=>matched.later.some(ref=>ref.startsWith(p.book+' '+p.chapter+':')))) ? matched : undefined
    const link=cue??old?.link
    if (cue) this.pending={at:now,link:cue,terms:q}
    else if (!change) this.pending=undefined
    const choose=(hit:ScopeHit|null,changed=false)=>{
      if (!hit) return this.hold()
      if (changed && (!anchor || !sameChapter(anchor,hit))) hit.sourceChange=true
      this.remember(hit,now)
      return hit
    }
    if (lyric.test(speech) && /\b(?:book|collection)\b/i.test(speech) && /\b(?:prayers?|david|israel|hymns?)\b/i.test(speech))
      return choose(c.hit({book:'Psalms'},['songs','prayers'],.88),true)
    if (parallels && (scene.test(speech) || backRef.test(speech))) {
      const matches=parallels.flatMap(section=>section.verses.map(v=>{
        const detail=overlap(q,terms(v.text)).filter(t=>c.weight(t)>1.6)
        return {loc:{book:section.book,chapter:section.chapter,verse:v.verse},detail}
      })).filter(r=>r.detail.length)
      if (matches.length===1 && !matches[0].detail.some(t=>generic.has(t)) && q.size<=5)
        return choose(c.hit(matches[0].loc,matches[0].detail,.82),true)
    }
    const wantsWide=broadBook.test(speech) || broadChapter.test(speech)
    const shared=!wantsWide && ambiguous(q,speech) && !(borrowed.size && q.has('bread') && q.has('wine'))
    const evidence=collect(c,q)
    const ranked=rank(c,evidence,speech,anchor,borrowed)
    const best=ranked[0]
    const literal=exact(c,speech,q)
    if (literal.length && !shared) {
      const preferred=literal.filter(v=>anchor && sameChapter(anchor,v))
      const exactVerse=literal.length===1?literal[0]:preferred.length===1?preferred[0]:null
      return choose(exactVerse?c.hit(exactVerse,[...q],.99):null,change)
    }
    if (!shared && !wantsWide) {
      const recalled=revisit(c,prior,speech,evidence,best) ||
        (anchor && parallelScene(c,anchor,speech,evidence))
      if (recalled) return choose(recalled,true)
      const spoken=dialogue(c,speech,evidence,best)
      if (spoken) return choose(spoken,change)
    }
    if (best && best.hit.length>=3 && bookOrder(best.start.book)>=40 && bookOrder(best.start.book)<=43) {
      const sections=c.sameTitle.get(best.start.section.title)
      if (sections && sections.length>1) this.parallel={at:now,sections}
    }
    const broad=wantsWide || !specific.test(speech) && !(anchor && q.size<6 && recall.test(speech))
    const wide=broad && scope(c,speech,evidence,best,!!anchor)
    if (wide && (!shared || wide.scope==='chapter' && q.size>=8)) return choose(wide,change)
    if (shared) return this.hold()
    if (broadBook.test(speech) || broadChapter.test(speech) && !best) return this.hold()
    if (broadChapter.test(speech) && best && best.hit.length>=4 && best.score>(ranked.find(r=>!sameChapter(r.start,best.start))?.score??0)+1) {
      return choose(c.hit({book:best.start.book,chapter:best.start.chapter},best.hit,.82),change)
    }
    // Clarification may identify the *source* of a previous, unresolved quotation.
    const pointsBack=old && backRef.test(speech)
    if (old && anchor && /\b(?:other|another|different) (?:letter|gospel|book)\b/i.test(speech)) {
      const target=followLink(c,old.link,q,speech,prior)
      if (target && target.book!==anchor.book) return choose(c.hit(target,['quotation',...q],.86),true)
    }
    if (link && (mode===link.role || /\b(?:original\w*|quoting from)\b/i.test(speech)) &&
        (cue || pointsBack || mode==='song' && q.has('oath')) && !(isLetter && narration.test(speech) && !recall.test(speech))) {
      if (mode!=='account' || !meaningful(q,['bread','wine','create','enemy','sodom'])) {
        const target=followLink(c,link,q,speech,prior)
        if (target) return choose(c.hit(target,[mode??link.role,...overlap(link.signal,q)],.9),true)
      }
    }
    if (change && anchor && !contrast.test(speech) && (recall.test(speech) || pointsBack || /\b(?:quot\w*|switch)\b/i.test(speech)) &&
       (!best || best.hit.length<3 || /\bquot\w*\b/i.test(speech))) {
      const target=link && followLink(c,link,new Set([...q,...(old?.terms??[])]),speech,prior)
        || followOverlap(c,anchor,speech)
      if (target) return choose(c.hit(target,['source',...q],.84),true)
    }
    // The editorial contrasts are supporting evidence, never sufficient on their own
    // to point to a verse. With no context, hold a lead that fits both descriptions.
    if (!anchor && !change && !wantsWide && q.size>=2 && q.size<=6 && c.comparisons.some(pair=>{
      const shared=overlap(q,pair.shared)
      return shared.length>=2 && shared.length>=q.size*.75 &&
        !overlap(q,pair.distinct).some(t=>!pair.shared.has(t)) &&
        (!best || sameChapter(best.start,pair.here) || sameChapter(best.start,pair.other))
    })) return this.hold()
    if (q.size<2) return meaningful(q,['priest','tenth','oath','king','melchizedek','intercede'])?this.hold():null
    const base=directStory(c,speech,q)
    const pick=(hit:ScopeHit)=>choose(uniqueParallel(c,hit,q,anchor),change)
    if (best) {
      const {hit,start,end,extra,score}=best
      const guided=textual.test(speech)||change||!!base||!!extra||c.cueWords.has(start.id)||
        hit.some(w=>w.includes('-')) || best.end.id!==start.id && hit.length>=4 && score>6.5
      const enough=hit.length>=3 && signalOf(best).length>=2 && score>=(guided?3.9:5.6) &&
        (hit.length+Math.min(2,extra))/q.size>=(guided?.32:.58) &&
        (guided || hit.length>=4 && signalOf(best).length>=3 && (hit.length>=5 || hit.some(t=>c.weight(t)>1.95))
          || hit.length===3 && hit.some(t=>c.weight(t)>2.1))
      const runner=ranked.find(r=>r.start.id>end.id || r.end.id<start.id)
      const competing=runner && runner.score>=score-.9 && !sameChapter(runner.start,start) &&
         hit.filter(t=>!runner.hit.includes(t)).length<2
      const borrowedName=best.borrowed && hit.length>=2 && score>=3.5 && q.size<=5 &&
        (hit.some(w=>c.weight(w)>1.95) || hit.length>=3 && signalOf(best).length>=3 && score>5.8)
      const anchored=anchor && sameChapter(anchor,start)
      const sameEvidence=runner && sameChapter(start,runner.start) && hit.length===runner.hit.length &&
        hit.every(w=>runner.hit.includes(w)) && Math.abs(runner.score-score)<.3
      if (sameEvidence && hit.length<=3 && !base) return this.hold(true)
      if (competing && !borrowedName && !anchored && !change && !contrast.test(speech) && !hit.some(t=>t.includes('-')) &&
          !(extra && base && sameChapter(base,start)) && !(end.id>start.id && c.spans.has(address(start)+'-'+end.verse))) {
        if (base && best.hit.length<=2) return pick(base)
        if (base && sameChapter(base,start) && base.precise && !letterBook(base.book)) return pick(base)
        return this.hold(true)
      }
      if (enough || borrowedName || anchored && hit.length>=3 && score>=4) {
        const candidate=c.hit({...start,endVerse:end.verse},hit,.86)
        if (candidate && (!base || sameChapter(base,candidate) || hit.length>=5 || anchored || best.borrowed ||
          (c.cueWords.has(start.id) && best.score>=5.5) || extra>=2)) {
          if (base && sameChapter(base,candidate) && start.id!==end.id && hit.length<4 && !extra && !change)
            return pick(base)
          return pick(candidate)
        }
      }
    }
    if (base) return pick(base)
    // Only join a short continuation to its immediate predecessor when it adds
    // distinctive new evidence. Never repeat a previous answer on filler.
    if (before && backRef.test(speech) && !change && !personal && q.size>=2 && !anchor && !base) {
      const joined=terms(before+' '+speech)
      const [front,next]=rank(c,collect(c,joined),speech,anchor,new Set())
      if (front && front.start===front.end && front.hit.length>=5 && overlap(front.hit,q).length>=2 &&
        (!next || front.score>next.score+.8) && front.score>=6)
        return choose(c.hit(front.start,front.hit,.81))
    }
    if (cue || q.has('priest') || q.has('tenth') || q.has('oath') || q.has('bread') && q.has('wine')) return this.hold()
    return null
  }
}
