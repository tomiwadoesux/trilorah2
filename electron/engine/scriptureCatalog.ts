import bsb from '../data/passages/bsb-sections.json'
import index from '../data/passages/scripture-index.json'
import descriptions from '../data/passages/search-books.json'
import { terms } from './scriptureTerms'

export type Location = { book: string, chapter?: number | null, verse?: number | null, endVerse?: number | null }
export type ScopeHit = {
  scope:'book'|'chapter'|'passage'
  book:string
  chapter?:number
  verse?:number
  endVerse?:number
  title:string
  evidence:string[]
  confidence:number
  passageId?:string
  precise?:boolean
  sourceChange?:boolean
}
export type Section = typeof bsb.sections[number]
export type Verse = { book:string, chapter:number, verse:number, text:string, section:Section, id:number }
export const address = (r:Location) => r.book+(r.chapter?' '+r.chapter:'')+(r.verse?':'+r.verse:'')
export const sameChapter = (a:Location,b:Location) => a.book===b.book && a.chapter===b.chapter
export function parse(s:string):Location {
  const [,book,ch,v,end]=/^(.+?)(?: (\d+)(?::(\d+)(?:[-–](\d+))?)?)?$/.exec(s)!
  return {book:book==='Psalm'?'Psalms':book,chapter:+ch||undefined,verse:+v||undefined,endVerse:+end||undefined}
}
export const overlap = (a:Iterable<string>,b:Set<string>) => Array.from(a).filter(t=>b.has(t))
export const addAll = (set:Set<string>,other:Iterable<string>) => {for (const t of other) set.add(t)}
const names=descriptions.books.map(row=>row.book)
export const bookOrder = (book:string) => names.indexOf(book)+1
export type BookDoc = { book:string, headline:Set<string>, selected:Set<string>, opening:Set<string>, chapters:number, first:number, last:number, summary:string }
export type Chapter = {book:string, chapter:number, titles:Set<string>, first:number, end:number}

// The heavy tokenisation and cross-edition-independent phrase comparisons run at build time.
// Keep query-dependent state out of this shared, immutable catalogue.
export class ScriptureCatalog {
  readonly postings = new Map(index.vocabulary.map((word,i)=>[word,index.postings[i]]))
  readonly parallels = new Map(index.overlaps.map(([id,...ids])=>[id,ids]))
  readonly byRef = new Map<string,Verse>()
  readonly sections = new Map<string,Section>()
  readonly sameTitle = new Map<string,Section[]>()
  readonly verses:Verse[]=[]
  readonly books=new Map<string,BookDoc>()
  readonly chapters:Chapter[]=[]
  readonly chapterAt:Chapter[]=[]
  readonly bookFrequency=new Map<string,number>()
  readonly cueWords=new Map<number,Set<string>>()
  readonly comparisons:{shared:Set<string>, distinct:Set<string>, here:Verse, other:Verse}[]=[]
  readonly chapterCue=new Map<string,Set<string>>()
  readonly spans=new Set<string>()
  readonly directNames=new Set<string>()
  constructor() {
    for (const section of bsb.sections) {
      const {book,chapter,title}=section
      this.sections.set(section.id,section)
      let part=this.chapters.at(-1)
      if (!part || !sameChapter(part,section)) {
        part={book,chapter,titles:new Set(),first:this.verses.length,end:0}
        this.chapters.push(part)
      }
      addAll(part.titles,terms(title))
      const similar=this.sameTitle.get(title)??[]
      similar.push(section)
      this.sameTitle.set(title,similar)
      for (const v of section.verses) {
        const row:Verse={book,chapter,verse:v.verse,text:v.text,id:this.verses.length,section}
        this.verses.push(row)
        this.byRef.set(address(row),row)
        this.chapterAt.push(part)
      }
      part.end=this.verses.length
    }
    // A handful of shared summary words should never outweigh an actual participant.
    for (const section of bsb.sections) for (const name of section.title.matchAll(/\b[A-Z][a-z]{3,}\b/g)) {
      const t=[...terms(name[0])][0]
      if (t && (this.postings.get(t)?.length??Infinity)<650) this.directNames.add(t)
    }
    if (index.count!==this.verses.length) throw Error('Incompatible BSB search postings')
    for (const row of descriptions.books) {
      const selected=new Set<string>()
      const headline=terms([row.summary,...row.spoken].join(' '))
      for (const ref of row.anchors) addAll(selected,terms(this.byRef.get(ref)!.text))
      for (const point of row.points) {
        const doc=terms(point.cue)
        addAll(selected,doc)
        this.cueWords.set(this.byRef.get(point.ref)!.id,doc)
      }
      if (row.contrast) {
        const {shared,distinct,here,other}=row.contrast
        this.comparisons.push({shared:terms(shared),distinct:terms(distinct),here:this.byRef.get(here)!,other:this.byRef.get(other)!})
        addAll(selected,terms(distinct))
      }
      const chapters=this.chapters.filter(c=>c.book===row.book)
      for (const ch of chapters) addAll(selected,ch.titles)
      const start=chapters[0].first
      const opening=terms(this.verses.slice(start,start+3).map(v=>v.text).join(' '))
      this.books.set(row.book,{book:row.book,headline,selected,opening,chapters:chapters.length,first:start,last:chapters[chapters.length-1].end,summary:row.summary})
    }
    for (const row of descriptions.reviewed) {
      const target=parse(row.ref)
      const words=terms([row.summary,...row.spoken].join(' '))
      if (!target.chapter) addAll(this.books.get(target.book)!.headline,words)
      else if (!target.verse) this.chapterCue.set(address(target),words)
      else for (let v=target.verse;v<=(target.endVerse??target.verse);v++) {
        if (target.endVerse) this.spans.add(row.ref)
        const id=this.byRef.get(address({...target,verse:v}))!.id
        const cue=this.cueWords.get(id)??new Set<string>()
        addAll(cue,words)
        this.cueWords.set(id,cue)
      }
    }
    for (const doc of this.books.values()) for (const word of new Set([...doc.selected,...doc.headline]))
      this.bookFrequency.set(word,(this.bookFrequency.get(word)??0)+1)
  }
  weight(word:string) {
    return Math.min(2.4,Math.log(1+index.count/(this.postings.get(word)?.length??2))/3.1)
  }
  mass(words:Iterable<string>) {
    let score=0
    for (const t of words) score+=this.weight(t)
    return score
  }
  hit(loc:Location, evidence:string[], confidence:number, precise=true):ScopeHit|null {
    const {book,chapter,verse,endVerse}=loc
    const desc=this.books.get(book)
    if (!desc) return null
    const base={book,evidence:evidence.slice(0,8),confidence:Math.min(1,confidence)}
    if (!chapter) return {...base,title:book,scope:'book'}
    if (!verse) return chapter<=desc.chapters?{...base,scope:'chapter',chapter,title:book+' '+chapter}:null
    const first=this.byRef.get(address(loc))
    if (!first || endVerse && (endVerse<verse || !this.byRef.has(address({book,chapter,verse:endVerse})))) return null
    return {...base,scope:'passage',chapter,verse,endVerse:endVerse && endVerse>verse?endVerse:undefined,
      title:first.section.title,passageId:first.section.id,precise}
  }
}
let shared:ScriptureCatalog|undefined
export const catalog = () => shared ??= new ScriptureCatalog()
