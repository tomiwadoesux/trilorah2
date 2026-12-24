import { address, bookOrder, overlap, parse, sameChapter, type Location, type ScriptureCatalog } from './scriptureCatalog'
import { letter, lyric, narration, prophetic, recall, terms } from './scriptureTerms'

// A known earlier source and its later uses. The repeated words alone cannot select a source.
// Other wording overlaps and parallel Gospel headings come directly from the BSB catalogue.
export type Link = { original:string, later:string[], signal:string[], role:'song'|'account'|'prophecy'|'law' }
const sources:Link[]=[
  {original:'Genesis 14:20',later:['Hebrews 7:2','Hebrews 7:4','Hebrews 7:6'],signal:['tenth','abraham','melchizedek','everything','king','bless'],role:'account'},
  {original:'Psalms 110:4',later:['Hebrews 7:21','Hebrews 7:17','Hebrews 5:6','Hebrews 6:20'],signal:['priest','forever','melchizedek','order','oath','irrevocable'],role:'song'},
  {original:'Psalms 110:1',later:['Matthew 22:44','Mark 12:36','Luke 20:42-43','Acts 2:34-35','Hebrews 1:13'],signal:['right-hand','footstool','enemy','sit'],role:'song'},
  {original:'Psalms 22:1',later:['Matthew 27:46','Mark 15:34'],signal:['forsaken','cry','abandoned','ninth'],role:'song'},
  {original:'Psalms 118:22',later:['Matthew 21:42','Mark 12:10','Luke 20:17','Acts 4:11','1 Peter 2:7'],signal:['stone','cornerstone','builder','rejected'],role:'song'},
  {original:'Psalms 16:10',later:['Acts 2:27','Acts 13:35'],signal:['decay','abandon','holy','hades'],role:'song'},
  {original:'Isaiah 53:7-8',later:['Acts 8:32-33'],signal:['sheep','silent','slaughter','lamb','shearer'],role:'prophecy'},
  {original:'Isaiah 61:1-2',later:['Luke 4:18-19'],signal:['poor','anoint','captivity','sight','liberty','blind'],role:'prophecy'},
  {original:'Isaiah 40:3',later:['Matthew 3:3','Mark 1:3','Luke 3:4','John 1:23'],signal:['voice','wilderness','straight','prepare'],role:'prophecy'},
  {original:'Isaiah 7:14',later:['Matthew 1:23'],signal:['virgin','immanuel','conceive'],role:'prophecy'},
  {original:'Jeremiah 31:31-34',later:['Hebrews 8:8-12','Hebrews 10:16-17'],signal:['covenant','law','heart','write','mind','neighbor'],role:'prophecy'},
  {original:'Joel 2:28-32',later:['Acts 2:17-21'],signal:['spirit','pour','vision','dream','prophesy'],role:'prophecy'},
  {original:'Habakkuk 2:4',later:['Romans 1:17','Galatians 3:11','Hebrews 10:38'],signal:['righteousness','live','faith'],role:'prophecy'},
  {original:'Micah 5:2',later:['Matthew 2:6'],signal:['ruler','bethlehem','judah'],role:'prophecy'},
  {original:'Hosea 11:1',later:['Matthew 2:15'],signal:['egypt','call','son'],role:'prophecy'},
  {original:'Genesis 15:6',later:['Romans 4:3','Galatians 3:6','James 2:23'],signal:['abraham','credited','righteousness','faith'],role:'account'},
  {original:'Numbers 21:9',later:['John 3:14-15'],signal:['dragon','bronze','moses','lifted'],role:'account'},
  {original:'Deuteronomy 8:3',later:['Matthew 4:4','Luke 4:4'],signal:['bread','alone','live','mouth'],role:'law'},
  {original:'Deuteronomy 6:5',later:['Matthew 22:37','Mark 12:30','Luke 10:27'],signal:['love','heart','soul','strength'],role:'law'},
  {original:'Leviticus 19:18',later:['Matthew 22:39','Mark 12:31','Romans 13:9','Galatians 5:14','James 2:8'],signal:['neighbor','love','yourself'],role:'law'},
  {original:'Zechariah 9:9',later:['Matthew 21:5','John 12:15'],signal:['donkey','colt','king','zion'],role:'prophecy'}
]
export const links:Link[]=sources
for (const link of links) link.signal=link.signal.map(t=>t.includes('-')?t:[...terms(t)][0]??t)
const refWords=(c:ScriptureCatalog,ref:string)=>{
  const p=parse(ref)
  const words=new Set<string>()
  for (let v=p.verse!;v<=(p.endVerse??p.verse!);v++) {
    const line=c.byRef.get(address({...p,verse:v}))
    if (line) for (const w of terms(line.text)) words.add(w)
  }
  return words
}
export function sourceRole(text:string) {
  if (lyric.test(text)) return 'song'
  if (prophetic.test(text)) return 'prophecy'
  if (narration.test(text)) return 'account'
  if (/\b(?:moses|torah|law)\b/i.test(text) && recall.test(text)) return 'law'
}
const contains=(ref:string,r:Location)=>{
  const a=parse(ref)
  return sameChapter(a,r) && !!r.verse && a.verse!<=r.verse && r.verse<=(a.endVerse??a.verse!)
}
export function linkOf(loc:Location):Link|undefined {
  return sources.find(link=>contains(link.original,loc)||link.later.some(ref=>contains(ref,loc)))
}
export function cueLink(q:Set<string>,text:string) {
  const role=sourceRole(text)
  const candidates=sources.map(link=>({link,count:overlap(link.signal,q).length}))
    .filter(x=>x.count===1 && x.link.role===role && recall.test(text) && x.link.signal.some(t=>q.has(t) &&
        sources.filter(other=>other.role===role && other.signal.includes(t)).length===1)
      || x.count>=2 && (x.count>=3 || x.link.role===role ||
      x.link.signal.slice(0,2).every(t=>q.has(t))))
    .sort((a,b)=>b.count-a.count)
  if (candidates[0] && candidates[0].count!==candidates[1]?.count) return candidates[0].link
}

export function followLink(c:ScriptureCatalog,link:Link, q:Set<string>, text:string, recent:Location[]) {
  const role=sourceRole(text), wantsEarlier=recall.test(text)
  const returning=/\b(?:back|return|switch|now|later|go)\b/i.test(text) && !/\b(?:first|original\w*|source)\b/i.test(text)
  const current=recent[0]
  if (returning && current && contains(link.original,current) && role!==link.role) {
    const previous=recent.slice(1).find(r=>link.later.some(v=>contains(v,r)))
    if (previous) return previous
    if (link.later.length===1) return parse(link.later[0])
  }
  const detailed=q.size>=3
  if (role===link.role && (wantsEarlier || !letter.test(text)) || wantsEarlier && !role && (!letter.test(text) || /\b(?:original\w*|quoted? from|quoting from)\b/i.test(text))) {
    const original=parse(link.original)
    if (original.endVerse && !/\b(?:through|whole|entire)\b/i.test(text)) {
      const supported=[]
      for (let verse=original.verse!;verse<=original.endVerse;verse++) {
        const line=c.byRef.get(address({...original,verse}))
        if (line && overlap(q,terms(line.text)).length>=2) supported.push(verse)
      }
      if (supported.length) return {...original,verse:supported[0],endVerse:supported[supported.length-1]}
    }
    return original
  }
  if (!letter.test(text) && !/\b(?:gospel|disciple|apostle|fulfil\w*|quoted|quotation)\b/i.test(text)) return
  const other=/\b(?:another|other|different) (?:letter|gospel|book|account)\b/i.test(text)
  const options=link.later.filter(ref=>!other || current?.book!==parse(ref).book).map(ref=>{
    const loc=parse(ref)
    const prev=recent.findIndex(h=>sameChapter(h,loc))
    const wordScore=detailed?c.mass(overlap(q,refWords(c,ref))):0
    const affinity=prev>=0 ? 2/(1+prev) : recent.some(h=>h.book===loc.book) ? .5 : 0
    const genre=letter.test(text) && bookOrder(loc.book)>=45 ? 1 : 0
    return {loc,score:wordScore+affinity+genre}
  }).sort((a,b)=>b.score-a.score)
  if (options.length===1 || options.length>1 && options[0].score>options[1].score+.6) return options[0].loc
}

// A one-step move can follow uncurated shared wording as well. Never infer authorship
// or chronology solely from a seven-word match, and never break a tie by Bible order.
export function followOverlap(c:ScriptureCatalog,prior:Location,text:string):Location|undefined {
  const verse=c.byRef.get(address(prior))
  if (!verse) return
  const role=sourceRole(text)
  const other=new Set<number>()
  const last=prior.endVerse ? c.byRef.get(address({...prior,verse:prior.endVerse})) : verse
  if (!last || last.id-verse.id>12) return
  for (let i=verse.id;i<=last.id;i++) for (const id of c.parallels.get(i)??[]) other.add(id)
  const choices=[...other].map(id=>c.verses[id]).filter(v=>{
    const n=bookOrder(v.book)
    return role==='song'?v.book==='Psalms':role==='prophecy'?n>=23 && n<=39:
      letter.test(text)?n>=45 && n<=65:/\bgospel\b/i.test(text)?n>=40 && n<=43:
      recall.test(text) && bookOrder(prior.book)>=40 && n<40
  })
  const q=terms(text)
  const distinct=choices.filter(v=>overlap(q,terms(v.text)).some(t=>c.weight(t)>1.25))
  if (distinct.length===1) return distinct[0]
  if (choices.length===1) return choices[0]
}
