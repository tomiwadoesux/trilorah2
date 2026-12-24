import { memo, useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type MouseEvent } from 'react'
import { Still, type Recipe } from '../../../../web/src/app/brand/generators/field/print'
import type { Reading } from '../action/readings'
import type { Output } from '../action/transport'
import { useOutput } from './Screens'
import { mediaOf } from './content'
import { Clip } from './Playback'
import { night, clamp, fonts, fitBox, type Art, type Theme, type Layer, type Caption } from './theme'

const presses = { Light: Still.renderer(Still.canvas), Dark: Still.renderer(Still.canvas, night) }
// A single print can be on the operator surface, Ready and the editor at once.
// Hold its object URL only while a mounted surface needs it.
const stock = new Map<string,{url:string; count:number}>()
const Impression = memo(function Impression({paper,recipe}:{paper:Art['paper']; recipe:Recipe}) {
  const [src,setSrc]=useState<string>()
  useEffect(()=>{
    const key=paper + JSON.stringify(recipe)
    let entry=stock.get(key)
    if(!entry) {
      const svg=presses[paper]({...recipe, orientation:'landscape', pitch:5, texture:'clean'},.5)
      const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}))
      entry={url,count:0}
      stock.set(key,entry)
    }
    entry.count++
    const pending = new Image()
    pending.src=entry.url
    let cancelled=false
    pending.decode().then(()=>{if(!cancelled)setSrc(pending.src)},()=>{})
    return ()=>{
      cancelled=true
      const print=entry
      if(print && --print.count===0) queueMicrotask(()=>{
        if(!print.count){URL.revokeObjectURL(print.url);stock.delete(key)}
      })
    }
  },[recipe,paper])
  return <img alt="" draggable={false} className="sk-print" src={src} />
})

export const Backdrop=memo(function Backdrop({art}:{art:Art}) {
  const paper=art.kind==='Paper'
  const background=paper?(art.paper==='Light'?'#f2ede5':'#121918')
    :art.kind==='Solid'?art.from:art.kind==='Photo'?'#111':
      'linear-gradient('+art.angle+'deg,'+art.from+','+art.to+')'
  return <div className="sk-fill" style={{background}} aria-hidden="true">
    {paper&&<Impression paper={art.paper} recipe={art.recipe}/>}
    {art.kind==='Photo'&&<img alt="" className="sk-photo" src={art.photo} draggable={false}/>}
    <div className="sk-shade" style={{opacity:art.dim/100}}/>
    {paper&&<div className="sk-grain"/>}
  </div>
})

export interface Handles {
  selected:Layer|null
  start:(e:PointerEvent<HTMLDivElement>,name:Layer,resize?:boolean)=>void
  menu:(e:MouseEvent,name:Layer|null)=>void
  background:()=>void
  choose:(name:Layer)=>void
}
function targets(edit:Handles|undefined,name:Layer) {
  if(!edit)return {}
  return {'data-part':name,'data-selected':edit.selected===name, role:'button',tabIndex:0,
    'aria-label':name==='verse'?'Verse text':name==='image'?'Image layer':'Reference text',
    onPointerDown:(event:PointerEvent<HTMLDivElement>)=>edit.start(event,name),
    onContextMenu:(event:MouseEvent)=>edit.menu(event,name),
    onFocus:()=>edit.choose(name),
  }
}
function Corners({name,edit}:{name:Layer;edit?:Handles}){
  if(edit?.selected!==name)return null
  return <>{(name==='image'?['nw','ne','sw','se']:['nw','ne','sw','se','w','e']).map(p=>
    <i key={p} title={p.length===1?'Adjust text width':'Scale layer'} data-handle={p} className={'sk-grab '+p} onPointerDown={e=>edit.start(e as PointerEvent<HTMLDivElement>,name,true)}/>)}</>
}

function TextLayer({name,style:t,shadow,children,editing,limit}:{name:'verse'|'reference';style:Caption;shadow:number;children:string;editing?:Handles;limit:number}) {
  const text=useRef<HTMLDivElement>(null)
  const output=useOutput()
  // The logical height stays at 720 across displays. Fit longer verses into the
  // available space without reflowing the other elements as the window resizes.
  useLayoutEffect(()=>{
    const el=text.current!
    const fit=()=>{
      const test=(size:number)=>{
        el.style.fontSize=size+'px'
        const content=el.firstElementChild as HTMLElement
        const fitsLine=name!=='reference'||content.offsetHeight<=Math.ceil(size*t.spacing/100)+1
        return fitsLine&&el.offsetHeight<=limit && content.scrollWidth<=content.clientWidth+1
      }
      if(!test(t.size)) {
        let lo=8,hi=t.size
        while(hi-lo>1){const mid=Math.floor((lo+hi)/2); if(test(mid))lo=mid;else hi=mid}
        test(lo)
      }
      const margin=el.offsetHeight/2+6
      el.style.top=clamp(t.y*7.2,margin,720-margin)+'px'
    }
    fit()
    if(document.fonts.status==='loading')document.fonts.ready.then(()=>{if(el.isConnected)fit()})
  },[t,children,limit,output.w,output.h])
  return <div className={'sk-type sk-'+name} ref={text} {...targets(editing,name)}
    style={{left:t.x+'%',width:t.width+'%',fontFamily:fonts[t.font],color:t.color,textAlign:t.align,
      fontWeight:t.bold?650:400,fontStyle:t.italic?'italic':'normal',lineHeight:t.spacing/100,
      textTransform:t.caps?'uppercase':'none',letterSpacing:t.tracking/100+'em',
      textShadow:shadow?'0 2px 18px rgb(0 0 0 / '+shadow+'%), 0 1px 3px rgb(0 0 0 / '+shadow*.6+'%)':'none'}}>
    <span className="sk-lines">{children}</span><Corners name={name} edit={editing}/></div>
}
interface Props {
  theme:Theme
  reading:Reading
  mode?:Output
  edit?:Handles
  bleed?:boolean
  zoom?:number
  playing?:boolean
}
export const Display=memo(function Display({theme:t,reading:r,mode='live',edit,bleed,zoom=1,playing=false}:Props) {
  const output=useOutput()
  const aspect=output.w/output.h
  const width=720*aspect
  const media=mediaOf(r)
  const wrap=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{
    const host=wrap.current!
    const sync=()=>{
      const scale=zoom*Math.min(host.clientWidth/width, host.clientHeight/720)
      host.style.setProperty('--ratio',String(scale))
      host.style.setProperty('--screen-width',width*scale+'px')
      host.style.setProperty('--screen-height',720*scale+'px')
      // Put tools in a free margin where possible, otherwise just inside
      // the frame. No tool should straddle an edge at the fit zoom.
      const field=host.parentElement
      if(field?.classList.contains('sk-field')){
        const px=(field.clientWidth-width*scale)/2,py=(field.clientHeight-720*scale)/2
        const inset=(v:number)=>Math.max(0,v)+12+'px'
        const leftFree=px>=180||py>=56
        field.style.setProperty('--dock-left',leftFree?'14px':inset(px))
        field.style.setProperty('--dock-y',leftFree?'12px':inset(py))
        const monitorWidth=Math.max(178,Math.min(field.clientWidth*.18,720*scale*.25*aspect+12,320))
        const spare=px>=201
        const dockWidth=spare?Math.min(px-24,monitorWidth):monitorWidth
        const free=spare||py>dockWidth/aspect+55
        field.style.setProperty('--pip',dockWidth+'px')
        field.style.setProperty('--pip-right',free?'12px':inset(px))
        field.style.setProperty('--pip-bottom',free?'12px':inset(py))
      }
    }
    sync()
    const observer=new ResizeObserver(sync)
    observer.observe(host)
    return ()=>observer.disconnect()
  },[zoom,width])
  const label=r.version?r.title+'  ·  '+r.version:r.slide.reference??''
  const gap=Math.abs(t.verse.y-t.reference.y)
  const limit=t.showRef&&label&&gap>6?clamp(14.4*gap-t.reference.size*1.4-24,95,640):640
  const img=t.image&&fitBox(t.image,aspect)
  return <div ref={wrap} className={'sk-display'+(edit?' editing':'')+(bleed?' bleed':'')}
    data-reading={r.title} data-mode={mode} data-resolution={output.w+'x'+output.h} data-source={media?.kind} data-narrow={aspect<1.75}
    onPointerDown={edit?e=>{if(!(e.target as Element).closest('[data-part]'))edit.background()}:undefined}
    onContextMenu={edit?e=>edit.menu(e,null):undefined}>
    <div className="sk-page" style={{width}}>
      {!media&&mode!=='black'&&<Backdrop art={t.art}/>}
      {media&&<div className="sk-asset" key={media.src}>
        {mode==='live'&&(media.kind==='Photo'?<img alt={r.title} src={media.src} draggable={false}/>:
          playing?<Clip src={media.src}/>:<video src={media.src} playsInline muted preload="metadata"/>)}
      </div>}
      {!media&&mode==='live'&&<>
        {t.shadow>0&&<div className="sk-contrast" style={{opacity:t.shadow/100,top:t.verse.y+'%',left:t.verse.x+'%'}}/>}
        {img&&<div className="sk-image" {...targets(edit,'image')} style={{left:img.x+'%',top:img.y+'%',width:img.width+'%',aspectRatio:img.ratio}}>
          <img draggable={false} alt="" src={img.src} style={{opacity:img.opacity/100}}/><Corners name="image" edit={edit}/>
        </div>}
        <TextLayer name="verse" style={t.verse} shadow={t.shadow} editing={edit} limit={limit}>{r.slide.lines[0].text}</TextLayer>
        {t.showRef&&label&&<TextLayer name="reference" style={t.reference} shadow={t.shadow} editing={edit} limit={Math.min(150,gap*7.2||150)}>{label}</TextLayer>}
      </>}
    </div>
  </div>
})
