import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

// The live monitor and the Themes inset share one playback position.
// Ready uses a separate static frame and never begins playback.
const Playback = createContext<{paused:boolean; toggle:()=>void; position:{current:number}}|null>(null)
export function LivePlayback({children}:{children:ReactNode}){
  const [paused,pause]=useState(false)
  const position=useRef(0)
  return <Playback.Provider value={{paused,position,toggle:()=>pause(v=>!v)}}>{children}</Playback.Provider>
}
export const usePlayback=()=>useContext(Playback)!
export function Clip({src}:{src:string}){
  const {paused,position}=usePlayback()
  const ref=useRef<HTMLVideoElement>(null)
  useLayoutEffect(()=>{
    const video=ref.current!
    function restore(){if(position.current>0)video.currentTime=position.current}
    if(video.readyState>=1)restore()
    else video.addEventListener('loadedmetadata',restore,{once:true})
    return ()=>{
      video.removeEventListener('loadedmetadata',restore)
      if(video.readyState>=1)position.current=video.currentTime
      video.pause()
    }
  },[position,src])
  useLayoutEffect(()=>{
    const video=ref.current!
    if(paused)video.pause()
    else void video.play().catch(()=>{})
  },[paused,src])
  return <video ref={ref} src={src} playsInline muted loop preload="auto"/>
}

