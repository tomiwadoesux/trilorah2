import { useEffect, useMemo, useRef, useState } from 'react'
import { announcement, type Direction, type Reading } from '../action/readings'
import { photos } from './theme'
import { readServiceFiles } from './serviceFiles'

export type Song = { title:string; parts:string[]; id:number }
export type MediaItem = { name:string; src:string; kind:'Photo'|'Video'; key:number; file?:Blob }
type AssetReading = Reading & { media?:MediaItem; song?:Song }
export const mediaOf=(r:Reading)=>(r as AssetReading).media
export const songOf=(r:Reading)=>(r as AssetReading).song
export const kindOf=(r:Reading)=>r.version||mediaOf(r)?.kind||(songOf(r)?'Song':'Title slide')
export const itemLocation=(r:Reading)=>r.book>=0?'Show in Verses':songOf(r)?'Show in Songs':mediaOf(r)?'Show in Media':'Show in Schedule'

const starter:Song[]=[
  {id:1,title:'Morning Praise',parts:[
    'At the first light of the morning,\nlet our song rise up to You.',
    'Every voice and every heartbeat,\nall our praise belongs to You.',
    'We will sing of Your goodness\nthrough the closing of the day.'
  ]},
  {id:2,title:'Here Together',parts:[
    'Here together, hearts wide open,\nwe have come to worship You.',
    'In the stillness, in the singing,\nlet us hear Your voice again.'
  ]},
]
const key='trilorah.studio.songs.v1'
function initialSongs():Song[]{
  try{
    const saved=JSON.parse(localStorage.getItem(key)||'[]')
    if(Array.isArray(saved))return [...saved.filter(s=>typeof s?.title==='string'&&Array.isArray(s.parts)&&s.parts.length),...starter]
  }catch{/* Keep the two examples usable offline. */}
  return starter
}
export function lyric(song:Song,index:number):AssetReading{
  const item=announcement(song.title,song.parts[index],'')
  const pages=song.parts.map((text,i)=>({...item.slide,index:i+1,total:song.parts.length,lines:[{text,version:''}]}))
  return {...item,pages,slide:pages[index],first:song.id,last:song.id,book:-2,song}
}
export function nextLyric(r:Reading,step:Direction):Reading|null{
  const song=songOf(r)
  const index=r.slide.index-1+step
  return song?.parts[index]?lyric(song,index):null
}
export function asset(media:MediaItem):AssetReading{
  return {...announcement(media.name,'',''),media,book:-3,first:media.key,last:media.key}
}
async function playable(src:string,video:boolean){
  if(!video){
    const img=new Image()
    img.src=src
    await img.decode()
    return img.naturalWidth>0
  }
  return new Promise<boolean>(resolve=>{
    const v=document.createElement('video')
    const finish=(ok:boolean)=>{clearTimeout(timeout);v.onloadedmetadata=null;v.onerror=null;v.removeAttribute('src');resolve(ok)}
    const timeout=window.setTimeout(()=>finish(false),10000)
    v.onloadedmetadata=()=>finish(!!v.videoWidth)
    v.onerror=()=>finish(false)
    v.preload='metadata';v.muted=true;v.src=src
  })
}

export function useSources(note:(s:string)=>void){
  const [songs,setSongs]=useState(initialSongs)
  const [songId,showSong]=useState(songs[0].id)
  const song=songs.find(s=>s.id===songId)??songs[0]
  const [media,setMedia]=useState<MediaItem[]>(()=>Object.entries(photos).map(([name,src],i)=>({name,src,kind:'Photo',key:i+1})))
  const urls=useRef(new Set<string>())
  const sequence=useRef(Date.now()*100)
  const [filesReady,loadedFiles]=useState(false)
  useEffect(()=>{
    const all=urls.current
    let active=true
    readServiceFiles().then(items=>{
      if(!active||!items.length)return
      const restored=items.map(m=>{
        const src=URL.createObjectURL(m.file)
        all.add(src)
        return {...m,src}
      })
      setMedia(old=>[...restored,...old])
    }).catch(()=>{}).finally(()=>{if(active)loadedFiles(true)})
    return ()=>{active=false;all.forEach(src=>URL.revokeObjectURL(src));all.clear()}
  },[])
  const lyrics=useMemo(()=>song.parts.map((_,i)=>({item:lyric(song,i)})),[song])
  const pictures=useMemo(()=>media.map(m=>({item:asset(m)})),[media])
  function addSong(title:string,parts:string[]){
    const id=Date.now()
    const next=[{title,parts,id},...songs]
    setSongs(next);showSong(id)
    try{localStorage.setItem(key,JSON.stringify(next.filter(s=>s.id>2)))}catch{note('Song kept for this session only.')}
  }
  async function importFiles(files:File[]){
    const loaded:MediaItem[]=[]
    for(const file of files){
      const video=file.type.startsWith('video/')
      if(!video&&!file.type.startsWith('image/'))continue
      const src=URL.createObjectURL(file)
      urls.current.add(src)
      const ok=await playable(src,video).catch(()=>false)
      if(!urls.current.has(src))return
      if(!ok){URL.revokeObjectURL(src);urls.current.delete(src);continue}
      loaded.push({name:file.name,kind:video?'Video':'Photo',src,key:sequence.current++,file:file.slice(0,file.size,file.type)})
    }
    if(loaded.length)setMedia(old=>[...loaded,...old])
    if(loaded.length<files.length)note('Some files could not be opened. Choose a supported photo or video.')
    return loaded
  }
  return {songs,song,showSong,lyrics,pictures,media,filesReady,addSong,importFiles}
}
export type Sources = ReturnType<typeof useSources>

