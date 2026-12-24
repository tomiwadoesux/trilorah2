/** Offline BSB postings and possible cross-references. Integer addresses follow the corpus
 * order, never a translation's verse count. Rebuild after source or vocabulary changes. */
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import corpus from '../electron/data/passages/bsb-sections.json'
import { terms, normal } from '../electron/engine/scriptureTerms'

const groups=new Map<string, number[]>()
const tokens=new Map<string, number[]>()
const books:string[]=[]
const source=corpus.sections
function add(map:Map<string,number[]>, word:string, id:number) {
  const list=map.get(word)
  if (list) { if (list.at(-1)!==id) list.push(id) }
  else map.set(word,[id])
}
for (const section of source) for (const {text} of section.verses) {
  const id=books.length
  books.push(section.book)
  for (const t of terms(text)) add(tokens,t,id)
  const words=normal(text).split(' ')
  for (let i=7;i<=words.length;i++) add(groups,words.slice(i-7,i).join(' '),id)
}
// A shared phrase is a reason to consider another source. It is not proof of quotation.
const related=new Map<number,Set<number>>()
for (const [words,ids] of groups) {
  if (ids.length<2 || ids.length>6 || terms(words).size<3) continue
  for (const id of ids) for (const other of ids) if (books[id]!==books[other]) {
    if (!related.has(id)) related.set(id,new Set())
    related.get(id)!.add(other)
  }
}
const output={
  source: createHash('sha256').update(JSON.stringify(source)).digest('hex'),
  count:books.length, vocabulary:[...tokens.keys()], postings:[...tokens.values()],
  overlaps:[...related].map(([id,ids])=>[id,...ids])
}
const path=new URL('../electron/data/passages/scripture-index.json', import.meta.url)
const data=JSON.stringify(output)+'\n'
if (process.argv.includes('--check')) {
  if (readFileSync(path,'utf8')!==data) throw Error('Stale Scripture search index')
} else writeFileSync(path,data)
console.log(books.length,'verses,',tokens.size,'terms,',Array.from(related.values()).reduce((n,v)=>n+v.size,0)/2,'cross-book wording pairs')
