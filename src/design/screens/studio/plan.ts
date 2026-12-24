import { useEffect, useMemo, useRef, useState } from 'react'
import { announcement, sameSlide, type Library, type Reading } from '../action/readings'
import { asset, lyric, mediaOf, songOf, type MediaItem, type Song, type Sources } from './content'
import { syncServiceFiles, type ServiceFile } from './serviceFiles'

export type Cue = {
  id:string; title:string; reference:string; version:string; minutes:number
  song?:Song; media?:Pick<MediaItem,'key'|'kind'|'name'>
}
type Plan = { name:string; start:string; cues:Cue[] }
const storageKey='trilorah.studio.schedule.v1'
type Planned = Reading & {cueId?:string}
export const idOf=(r:Reading)=>(r as Planned).cueId
export function tagged(r:Reading,id:string):Planned{return {...r,cueId:id}}

export function resolveCue(library:Library,c:Cue,media:MediaItem[]):Reading|null {
  if(c.song)return lyric(c.song,0)
  if(c.media){
    const file=media.find(m=>m.key===c.media?.key&&m.name===c.media?.name)
    return file?asset(file):null
  }
  if(!c.reference)return announcement(c.title,c.title,'')
  if(!['KJV','BSB','WEB'].includes(c.version)||!/[a-z]/i.test(c.reference)||!/[0-9]/.test(c.reference))return null
  const result=library.search(c.reference,{book:18,chapter:23,version:c.version})[0]
  return !result||result.openChapter?null:result.item
}

function initialPlan(library:Library):Plan{
  try{
    const saved=JSON.parse(localStorage.getItem(storageKey)||'null')
    if(Array.isArray(saved?.cues)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(saved.start)
      &&saved.cues.every((c:Cue)=>c&&typeof c.title==='string'&&typeof c.reference==='string'&&Number.isFinite(c.minutes)
        &&(c.media||resolveCue(library,c,[]))))return {...saved,name:saved.name||'Sunday service'}
  }catch{/* A new plan remains available without storage. */}
  return {name:'Sunday service',start:'09:00',cues:[
    {id:'opening',title:'Welcome',minutes:5,reference:'',version:'KJV'},
    {id:'reading',title:'Scripture reading',minutes:10,reference:'Psalm 23:1',version:'KJV'},
    {id:'message',title:'The good shepherd',minutes:25,reference:'John 10:11',version:'KJV'},
    {id:'response',title:'Reflection',minutes:5,reference:'Isaiah 40:11',version:'KJV'},
    {id:'prayer',title:'Closing prayer',minutes:5,reference:'',version:'KJV'},
  ]}
}
export function fromReading(item:Reading):Cue{
  const song=songOf(item),file=mediaOf(item)
  const common={id:crypto.randomUUID(),title:item.range,version:item.version||'KJV',reference:'',minutes:5}
  if(song)return {...common,song}
  if(file)return {...common,minutes:1,media:{key:file.key,name:file.name,kind:file.kind}}
  return {...common,minutes:item.book>=0?3:5,reference:item.book>=0?item.range:''}
}
function contains(item:Reading|null,source:Reading){
  if(!item)return false
  if(songOf(item))return songOf(item)?.id===songOf(source)?.id
  if(item.book>=0&&source.book===item.book&&source.chapter===item.chapter&&source.version===item.version&&
      item.first===source.first&&item.last===source.last)return true
  return sameSlide(item,source)
}

export function usePlan(library:Library,sources:Sources){
  const [plan,setPlan]=useState<Plan>(()=>initialPlan(library))
  const [past,savePast]=useState<Plan[]>([])
  const [stored,setStored]=useState(true)
  const [filesStored,setFilesStored]=useState(true)
  const [added,setAdded]=useState<Cue|null>(null)
  const [highlight,mark]=useState<string|null>(null)
  const media=sources.media
  const order=useMemo(()=>plan.cues.map(c=>{
    const item=resolveCue(library,c,media)
    return item?tagged(item,c.id):null
  }),[plan.cues,library,media])
  useEffect(()=>{
    try{localStorage.setItem(storageKey,JSON.stringify(plan));setStored(true)}catch{setStored(false)}
  },[plan])
  const synced=useRef<string|null>(null)
  useEffect(()=>{
    if(!sources.filesReady||!stored)return
    const keys=new Set(plan.cues.flatMap(c=>c.media?[c.media.key]:[]))
    const files:ServiceFile[]=media.flatMap(m=>m.file&&keys.has(m.key)?[{key:m.key,name:m.name,kind:m.kind,file:m.file}]:[])
    const next=files.map(f=>f.key).sort().join(',')
    if(next===synced.current)return
    synced.current=next
    void syncServiceFiles(files).then(()=>{if(synced.current===next)setFilesStored(true)},()=>{
      if(synced.current===next)setFilesStored(!files.length)
    })
  },[sources.filesReady,plan.cues,media,stored])
  useEffect(()=>{
    if(!added)return
    const timer=window.setTimeout(()=>setAdded(null),3500)
    return ()=>clearTimeout(timer)
  },[added])
  function update(next:Plan){
    savePast(old=>[...old.slice(-29),plan])
    setPlan(next);setAdded(null)
  }
  function add(item:Reading){
    const cue=fromReading(item)
    update({...plan,cues:[...plan.cues,cue]})
    mark(cue.id);setAdded(cue)
  }
  function undo(){
    if(!past.length)return
    setPlan(past[past.length-1]);savePast(old=>old.slice(0,-1));mark(null);setAdded(null)
  }
  function indexOf(r:Reading|null){
    if(!r)return -1
    const id=idOf(r)
    return order.findIndex((item,i)=>(!id||plan.cues[i].id===id)&&contains(item,r))
  }
  return {plan,order,indexOf,add,added,dismiss:()=>setAdded(null),update,stored,filesStored,mark,highlight,
    undo:past.length?undo:null}
}
export type ServicePlan=ReturnType<typeof usePlan>

