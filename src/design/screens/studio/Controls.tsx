import { useRef, useState, type ReactNode } from 'react'
import * as I from '../../../ui/icons'
import { useOutput } from './Screens'
import { clamp, type Box } from './theme'

type Scalar={label:string;value:number;min:number;max:number;set:(n:number)=>void;suffix?:string;prefix?:string}

// Keep an unfinished value local. Enter and blur commit it, Escape returns
// to the current layout, and arrow keys work without leaving the field.
export function Numeric({label,value,min,max,set,suffix,prefix}:Scalar){
  const [draft,type]=useState<string|null>(null)
  const cancelled=useRef(false)
  const clean=(n:number)=>clamp(Math.round(n),min,max)
  return <div className="sk-num" onClick={e=>{if(e.target!==e.currentTarget.querySelector('input'))e.currentTarget.querySelector('input')?.focus()}}>
    {prefix&&<span>{prefix}</span>}
    <input aria-label={label} type="text" inputMode="numeric" role="spinbutton" aria-valuemin={min} aria-valuemax={max} aria-valuenow={value}
      spellCheck={false} value={draft??value}
      onFocus={e=>{cancelled.current=false;e.target.select()}}
      onChange={e=>type(e.target.value)}
      onBlur={()=>{
        if(!cancelled.current&&draft?.trim()&&Number.isFinite(+draft)&&clean(+draft)!==value)set(clean(+draft))
        type(null)
      }}
      onKeyDown={e=>{
        if(e.key==='Escape'){cancelled.current=true;e.currentTarget.blur();return}
        if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();return}
        if(e.key==='ArrowDown'||e.key==='ArrowUp'){
          e.preventDefault()
          const start=draft!==null&&Number.isFinite(+draft)?+draft:value
          const next=clean(start+(e.shiftKey?10:1)*(e.key==='ArrowDown'?-1:1))
          type(null)
          if(value!==next)set(next)
        }
      }}/>
    {suffix&&<span>{suffix}</span>}
  </div>
}
export function Range({label,value,min=0,max=100,set,suffix='%',base}:Omit<Scalar,'min'|'max'>&{min?:number;max?:number;base?:number}){
  const progress=100*clamp((value-min)/Math.max(1,max-min),0,1)
  return <div className="sk-option"><span>{label}</span><div className="sk-slider">
    <div className="sk-scale">
      <i style={{width:progress+'%'}}/>
      <input type="range" aria-label={label} min={min} max={max} value={value}
        title={base!==undefined?'Double-click to restore '+base+suffix:label}
        onDoubleClick={()=>{if(base!==undefined)set(base)}} onChange={e=>set(+e.target.value)} />
    </div>
    <Numeric label={label+' value'} value={value} min={min} max={max} suffix={suffix} set={set}/>
  </div></div>
}
export function Position({box,set}:{box:Box;set:(b:Partial<Box>)=>void}){
  const {w,h}=useOutput()
  return <div className="sk-option"><span>Position</span><div className="sk-xy">
    <Numeric label="X position" value={Math.round(box.x*w/100)} min={0} max={w} prefix="X" set={x=>set({x:x*100/w})}/>
    <Numeric label="Y position" value={Math.round(box.y*h/100)} min={0} max={h} prefix="Y" set={y=>set({y:y*100/h})}/>
  </div></div>
}
export function Color({label,value,set}:{label:string;value:string;set:(v:string)=>void}) {
  const [entry,type]=useState<string|null>(null)
  const skip=useRef(false)
  return <div className="sk-option"><span>{label}</span><div className="sk-colour">
    <label className="sk-paint" style={{backgroundColor:value}}>
      <input type="color" title={label} aria-label={label} value={value} onChange={e=>set(e.target.value)}/>
    </label>
    <input type="text" aria-label={label+' hex'} value={entry??value.toUpperCase()} maxLength={7} spellCheck={false}
      onFocus={e=>{skip.current=false;e.target.select()}} onChange={e=>type(e.target.value)}
      onKeyDown={e=>{if(e.key==='Enter'||e.key==='Escape'){skip.current=e.key==='Escape';e.currentTarget.blur()}}}
      onBlur={()=>{
        const hex=entry?.trim().replace(/^#/,'')
        if(!skip.current&&hex&&/^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex))set('#'+(hex.length===3?hex.replace(/./g,'$&$&'):hex).toLowerCase())
        type(null)
      }}/>
  </div></div>
}
export function Select({label,value,options,set}:{label:string;value:string;options:string[];set:(v:string)=>void}){
  return <label className="sk-option"><span>{label}</span><span className="sk-select">
    <select aria-label={label} value={value} onChange={e=>set(e.target.value)}>{options.map(s=><option key={s}>{s}</option>)}</select>
    <I.ChevronDownIcon size={13}/></span></label>
}
export function Segments({label,children}:{label:string;children:ReactNode}){
  return <div className="sk-option"><span>{label}</span><div className="sk-multiple">{children}</div></div>
}
export function NumberSize({value,set}:{value:number;set:(n:number)=>void}){
  return <Segments label="Size"><button aria-label="Decrease font size" title="Decrease font size" disabled={value<=10} onClick={()=>set(value-2)}><I.MinusIcon size={14}/></button>
    <Numeric label="Font size" value={value} min={10} max={160} suffix="px" set={set}/>
    <button aria-label="Increase font size" title="Increase font size" disabled={value>=160} onClick={()=>set(value+2)}><I.PlusIcon size={14}/></button></Segments>
}
export function Alignment({pos}:{pos:string}) {
  return <svg width="16" height="14" viewBox="0 0 16 14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round">
    {[0,1,2,3].map(i=><path key={i} d={'M'+(i%2?(pos==='left'?1:pos==='right'?7:4):1)+' '+(1+i*4)+'h'+(i%2?8:14)}/>)}</svg>
}

