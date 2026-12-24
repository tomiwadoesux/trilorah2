import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import * as I from '../../../ui/icons'

type Size = { w:number; h:number }
type Device = Size & { id:number; name:string; primary:boolean }
type Target = Size & { key:string; name:string; source:'display'|'default'|'test'|'snapshot' }
type Bridge = {
  getOutputsStatus:()=>Promise<{displays:Device[];outputs?:Array<{id:string;displayId:number|null}>}>
  onOutputsChanged?:(listener:()=>void)=>()=>void
}
type LocalWindow = Window & {studioScreens?:Bridge;studioSnapshot?:Device[]}
const standard:Target={key:'default',name:'Default',w:1920,h:1080,source:'default'}
const simulated:Target[]=[
  {key:'projector',name:'Projector',w:1024,h:768,source:'test'},
  {key:'wall',name:'LED wall',w:3840,h:1080,source:'test'},
  {key:'vertical',name:'Portrait',w:1080,h:1920,source:'test'},
  {key:'square',name:'Square',w:1080,h:1080,source:'test'},
]
export function proportions({w,h}:Size) {
  if(w/h===1.6)return '16:10'
  const gcd=(x:number,y:number):number=>y?gcd(y,x%y):x
  const k=gcd(w,h)
  return w/k>100||h/k>100?(w/h).toFixed(2)+':1':w/k+':'+h/k
}

function getBridge():Bridge|undefined{
  const local=window as LocalWindow
  if(local.studioScreens)return local.studioScreens
  if(window.api?.getOutputsStatus)return window.api as Bridge
  try {
    // The design gallery owns the Electron preload. Read only the screen list.
    const parentApi=window.parent?.api
    if(parentApi?.getOutputsStatus)return parentApi as Bridge
  }catch{/* The stand-alone file can also be viewed in an isolated frame. */}
}
function current():Target{
  return {key:'browser',name:'Current screen',w:screen.width||1920,h:screen.height||1080,source:'display'}
}
function target(display:Device,snapshot=false):Target{
  return {key:(snapshot?'sample:':'display:')+display.id,name:display.name,w:display.w,h:display.h,source:snapshot?'snapshot':'display'}
}
const deviceName='trilorah.studio.output.v2'
export function useScreens(){
  const [available,setAvailable]=useState<Target[]>(()=>[current()])
  const [primary,setPrimary]=useState('browser')
  const [chosen,choose]=useState<string>(()=>{try{return localStorage.getItem(deviceName)||''}catch{return ''}})
  const bridge=useMemo(getBridge,[])
  const captured=useMemo(()=>bridge?[]:((window as LocalWindow).studioSnapshot??[]).map(d=>target(d,true)),[bridge])
  useEffect(()=>{
    let alive=true,request=0
    const read=async()=>{
      const ticket=++request
      if(bridge){
        try{
          const info=await bridge.getOutputsStatus()
          if(!alive||ticket!==request)return
          const found=info.displays.filter(d=>d.w>0&&d.h>0)
          if(found.length){
            const pinned=info.outputs?.find(o=>o.id==='main')?.displayId
            const preferred=found.find(d=>d.id===pinned)??found.find(d=>!d.primary)??found[0]
            setPrimary(target(preferred).key)
            setAvailable(found.map(d=>target(d)))
            return
          }
        }catch{/* Fall back to the display containing the window. */}
      }
      if(!alive)return
      const next=current()
      setAvailable(old=>old.length===1&&old[0].key===next.key&&old[0].w===next.w&&old[0].h===next.h?old:[next])
      setPrimary(next.key)
    }
    void read()
    const stop=bridge?.onOutputsChanged?.(read)
    if(!bridge)window.addEventListener('resize',read)
    window.addEventListener('focus',read)
    return ()=>{alive=false;stop?.();window.removeEventListener('resize',read);window.removeEventListener('focus',read)}
  },[bridge])
  const actual=available.find(d=>d.key===primary)??available[0]
  const selected=[...available,...captured,standard,...simulated].find(d=>d.key===chosen)??actual
  function select(key:string){
    choose(key)
    try{localStorage.setItem(deviceName,key)}catch{/* Session only. */}
  }
  return {selected,available,captured,select}
}

export const ScreenContext=createContext<Target>(standard)
export const useOutput=()=>useContext(ScreenContext)

export function ScreenMenu({screens,linked,link,expand,close}:{screens:ReturnType<typeof useScreens>;linked:boolean;link:()=>void;expand:()=>void;close:()=>void}){
  function row(d:Target){
    const isSelected=d.key===screens.selected.key
    return <button key={d.key} aria-label={d.name+' '+d.w+' × '+d.h} aria-pressed={isSelected}
      onClick={()=>{screens.select(d.key);close()}}>
      <span className="sc-glyph"><i style={{aspectRatio:d.w/d.h,width:d.w/d.h>1.4?25:'auto',height:d.w/d.h<=1.4?18:'auto'}}/></span>
      <span>{d.name}</span><small>{d.w} × {d.h}</small><em>{proportions(d)}</em>
      {isSelected&&<I.CheckIcon size={15}/>}
    </button>
  }
  return <div className="sc-screens">
    <section><h3>Detected</h3>{screens.available.map(row)}</section>
    {screens.captured.length>0&&<section><h3>Last measured in Electron</h3>{screens.captured.map(row)}</section>}
    <section>{row(standard)}</section>
    <section><h3>Development screens</h3>{simulated.map(row)}</section>
    <footer><button onClick={link}>{linked?'Disconnect':'Connect'} preview</button>
    <button onClick={expand}><I.ExpandIcon size={15}/>Expand Live</button></footer>
    <p>Local preview only. No projector will open.</p>
  </div>
}
