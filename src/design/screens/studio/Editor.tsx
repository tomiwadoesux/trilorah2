import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import * as I from '../../../ui/icons'
import type { Transport } from '../action/transport'
import { useOutput, proportions } from './Screens'
import type { Reading } from '../action/readings'
import { Display, type Handles } from './Display'
import { Inspector, type Tool } from './Inspector'
import { clamp, fitBox, initial, newPrint, saveTheme, type Change, type Theme, type Layer } from './theme'

interface Timeline { now:Theme; past:Theme[]; future:Theme[]; moving:boolean }
type Event={restore:Timeline}|'undo'|'redo'|'release'|{patch:Partial<Theme>; moving:boolean}
function revise(state:Timeline,event:Event):Timeline {
  if(typeof event==='object'&&'restore' in event)return event.restore
  const {past,now,future}=state
  if(event==='release')return state.moving?{...state,moving:false}:state
  if(event==='undo')return past.length?{past:past.slice(0,-1),now:past[past.length-1],future:[now,...future],moving:false}:state
  if(event==='redo')return future.length?{past:[...past,now],now:future[0],future:future.slice(1),moving:false}:state
  return {now:{...now,...event.patch},past:event.moving&&state.moving?past:[...past.slice(-34),now],future:[],moving:event.moving}
}
export function useDesign(start:Theme) {
  const [timeline,dispatch]=useReducer(revise,{now:start,past:[],future:[],moving:false})
  const change=useCallback<Change>((patch,moving=false)=>dispatch({patch,moving}),[])
  return {timeline,dispatch,change}
}
type Args={design:ReturnType<typeof useDesign>;state:Transport;sample:Reading;active:Theme;apply:()=>void;note:(s:string)=>void;blocked:boolean}
export function Editor({design,state,sample,active,apply,note,blocked}:Args){
  const {timeline,dispatch,change}=design
  const output=useOutput()
  const aspect=output.w/output.h
  const t=timeline.now
  const [tool,setTool]=useState<Tool>('Text')
  const [selection,setSelection]=useState<Layer|null>('verse')
  const selected=selection==='image'&&!t.image||selection==='reference'&&!t.showRef?null:selection
  const [menu,context]=useState<{x:number;y:number}|null>(null)
  const [zoom,magnify]=useState(100)
  const [mini,show]=useState(true)
  const [drag,dragging]=useState(false)
  const [snapEnabled,setSnap]=useState(true)
  const cancel=useRef<((revert?:boolean)=>void)|null>(null)
  function pick(next:Tool,target:Layer|null){setTool(next);setSelection(target)}
  function select(name:Layer){pick(name==='image'?'Images':'Text',name)}
  function reset(){
    change(initial);pick('Text','verse');magnify(100);note('Original layout restored in Preview')
  }
  function save() {
    try{saveTheme(t);note('Saved as the default for this preview')}catch{note('This design is too large to save locally. The draft is still here.')}
  }
  useEffect(()=>{
    function release(){dispatch('release')}
    function outside(e:globalThis.PointerEvent){
      if(!(e.target as Element).closest('.sk-context'))context(null)
    }
    window.addEventListener('pointerdown',outside,true)
    window.addEventListener('pointerup',release)
    window.addEventListener('pointercancel',release)
    window.addEventListener('change',release)
    window.addEventListener('keyup',release)
    return ()=>{
      cancel.current?.()
      window.removeEventListener('pointerdown',outside,true)
      window.removeEventListener('pointerup',release)
      window.removeEventListener('pointercancel',release)
      window.removeEventListener('change',release)
      window.removeEventListener('keyup',release)
    }
  },[dispatch])
  useEffect(()=>{
    function keys(e:KeyboardEvent){
      if(blocked||e.isComposing||(e.target as HTMLElement).matches('input,select,textarea'))return
      if(cancel.current){if(e.key==='Escape'){e.preventDefault();cancel.current(true)}return}
      if(e.key==='Escape'){if(menu)context(null);else setSelection(null);return}
      if(menu){
        if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
          e.preventDefault()
          const items=Array.from(document.querySelectorAll<HTMLButtonElement>('.sk-context button:enabled'))
          const current=items.indexOf(document.activeElement as HTMLButtonElement)
          const at=e.key==='Home'?0:e.key==='End'?items.length-1:e.key==='ArrowDown'?(current+1)%items.length:(current<1?items.length:current)-1
          items[at]?.focus()
        }
        if(e.key==='Tab')context(null)
        return
      }
      if(e.metaKey||e.ctrlKey){
        if(e.key.toLowerCase()==='z'){e.preventDefault();dispatch(e.shiftKey?'redo':'undo')}
        return
      }
      if(!selected||e.altKey)return
      const box=selected==='image'?fitBox(t.image!,aspect):t[selected]!
      if(selected==='image'&&(e.key==='Delete'||e.key==='Backspace')){change({image:null});setSelection(null)}
      const pos=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].indexOf(e.key)
      if(pos<0)return
      e.preventDefault()
      const d=(e.shiftKey?10:1)*(pos%2===0?-1:1)
      change({[selected]:fitBox({...box,x:box.x+(pos<2?d*100/output.w:0),y:box.y+(pos>1?d*100/output.h:0)},aspect)},true)
    }
    window.addEventListener('keydown',keys)
    return ()=>window.removeEventListener('keydown',keys)
  },[t,selected,menu,blocked,change,dispatch,output,aspect])

  const start:Handles['start']=(event,name,resize=false)=>{
    if(event.button!==0)return
    event.stopPropagation()
    event.preventDefault()
    cancel.current?.()
    const target=event.currentTarget
    if(document.activeElement instanceof HTMLElement)document.activeElement.blur()
    target.setPointerCapture(event.pointerId)
    const wrap=target.dataset.handle?.length===1
    select(name)
    const layer=name==='image'?fitBox(t.image!,aspect):t[name]!
    const page=event.currentTarget.closest('.sk-page')!.getBoundingClientRect()
    const rect=event.currentTarget.closest('[data-part]')!.getBoundingClientRect()
    const sign=event.clientX<rect.left+rect.width/2?-1:1
    const fromX=event.clientX,fromY=event.clientY
    const margin=rect.height/page.height*50
    let moved=false
    function move(e:globalThis.PointerEvent){
      let dx=(e.clientX-fromX)*100/page.width,dy=(e.clientY-fromY)*100/page.height
      if(!moved&&Math.abs(dx)+Math.abs(dy)<.18)return
      if(!moved){moved=true;dragging(true)}
      if(!resize&&e.shiftKey){
        if(Math.abs(e.clientX-fromX)>Math.abs(e.clientY-fromY))dy=0
        else dx=0
      }
      const snap=(n:number)=>snapEnabled&&Math.abs(n-50)<.62&&!e.altKey?50:n
      if(resize){
        const anchor=layer.x-sign*layer.width/2
        const width=clamp(layer.width+dx*sign*(wrap?1:2),name==='image'?2:18,
          name==='image'?Math.min(92,92*t.image!.ratio/aspect):wrap?Math.min(96,sign===1?100-anchor:anchor):96)
        const size=!wrap&&'size' in layer?{size:Math.round(clamp(layer.size*width/layer.width,10,160))}:{}
        change({[name]:fitBox({...layer,width,x:wrap?anchor+sign*width/2:layer.x,...size},aspect)},true)
      }else change({[name]:fitBox({...layer,x:snap(layer.x+dx),y:clamp(snap(layer.y+dy),margin,100-margin)},aspect)},true)
    }
    function stop(){
      if(target.hasPointerCapture(event.pointerId))target.releasePointerCapture(event.pointerId)
      window.removeEventListener('pointermove',move)
      window.removeEventListener('pointerup',stop)
      window.removeEventListener('pointercancel',stop)
      window.removeEventListener('blur',stop)
      cancel.current=null
      if(moved){dragging(false);dispatch('release')}
    }
    cancel.current=revert=>{stop();if(moved&&revert)dispatch({restore:timeline})}
    window.addEventListener('pointermove',move)
    window.addEventListener('pointerup',stop)
    window.addEventListener('pointercancel',stop)
    window.addEventListener('blur',stop)
  }
  const edit:Handles={selected,choose:select,start,background:()=>pick('Background',null),
    menu:(e,name)=>{
      e.preventDefault();e.stopPropagation()
      if(name)select(name);else pick('Background',null)
      context({x:clamp(e.clientX,8,innerWidth-215),y:clamp(e.clientY,8,innerHeight-238)})
    },
  }
  const box=selected==='image'?fitBox(t.image!,aspect):selected?t[selected]:null
  // Compare scalar settings and layer values without serializing the images
  // on every pointer movement.
  const same=(a:object|null,b:object|null)=>a===b||!!a&&!!b&&Object.entries(a).every(([k,v])=>Object.is(Reflect.get(b,k),v))
  const dirty=!(same(active.verse,t.verse)&&same(active.reference,t.reference)&&same(active.image,t.image)
    &&same(active.art,t.art)&&active.showRef===t.showRef&&active.shadow===t.shadow)
  const label=selected==='verse'?'Verse text':selected==='reference'?'Reference':selected==='image'?'Image':'Background'
  return <div className="sk-editor">
    <Inspector t={t} snap={snapEnabled} setSnap={setSnap} patch={change} selected={selected} tool={tool} pick={pick} reset={reset} save={save}
      apply={apply} dirty={dirty} undo={()=>dispatch('undo')} redo={()=>dispatch('redo')} canUndo={!!timeline.past.length} canRedo={!!timeline.future.length} note={note}/>
    <div className={'sk-field'+(drag?' grabbing':'')} data-snap-x={snapEnabled&&drag&&box?.x===50} data-snap-y={snapEnabled&&drag&&box?.y===50} data-framed={drag||zoom<100}>
      <Display reading={sample} theme={t} edit={edit} zoom={zoom/100} bleed/>
      <div className="sk-preview-tag"><I.PencilIcon size={15}/>Preview<span/>{drag&&box?<output>X {Math.round(box.x*output.w/100)}　Y {Math.round(box.y*output.h/100)}　W {Math.round(box.width*output.w/100)} px</output>:proportions(output)}{sample!==state.live&&<><span/>{sample.title}</>}</div>
      <div className="sk-zoom">
        <button aria-label="Zoom out" disabled={zoom===50} onClick={()=>magnify(zoom-10)}><I.MinusIcon/></button>
        <button title="Fit preview" onClick={()=>magnify(100)}>{zoom}%</button>
        <button aria-label="Zoom in" disabled={zoom===150} onClick={()=>magnify(zoom+10)}><I.PlusIcon/></button>
        <button aria-label="Show or hide selection" onClick={()=>selected?setSelection(null):select('verse')}>{selected?<I.EyeOffIcon/>:<I.EyeIcon/>}</button>
      </div>
      <aside className={'sk-mini'+(mini?'':' collapsed')} aria-label="Live monitor">
        <button onClick={()=>show(!mini)} title={mini?'Collapse live monitor':'Show live monitor'}>
          <i className={'sk-dot '+(state.mode==='live'&&state.linked?'red':'yellow')}/>{!state.linked?'Disconnected':state.mode==='live'?'Live':state.mode==='black'?'Blackout':'Cleared'}
          <span>{state.live.title}</span>{mini?<I.MinusIcon/>:<I.PlusIcon/>}</button>
        {mini&&<div className="sk-window"><Display theme={active} reading={state.live} playing mode={state.linked?state.mode:'black'}/></div>}
      </aside>
    </div>
    {menu&&<div role="menu" aria-label={label} className="sk-context" style={{left:menu.x,top:menu.y}} onClick={()=>context(null)}>
      <small>{label}</small>
      {box&&selected?<>
        <button role="menuitem" onClick={()=>change({[selected]:{...box,x:50}})}>Center horizontally</button>
        <button role="menuitem" onClick={()=>change({[selected]:{...box,y:50}})}>Center vertically</button>
        {selected!=='image'?<>
          <button role="menuitem" onClick={()=>change({[selected]:{...box,color:initial[selected].color}})}>Restore color</button>
          <button role="menuitem" onClick={()=>change({[selected]:initial[selected]})}>Reset {label.toLowerCase()}</button>
        </>:<button role="menuitem" onClick={()=>change({image:null})}>Remove image</button>}
      </>:<>
        <button role="menuitem" onClick={()=>change({art:newPrint(t.art)})}>Randomize print</button>
        <button role="menuitem" onClick={()=>pick('Images',t.image?'image':null)}>Images</button>
        <button role="menuitem" onClick={()=>pick('Templates',null)}>Templates</button>
      </>}
      <button role="menuitem" onClick={()=>dispatch('undo')} disabled={!timeline.past.length}>Undo edit <I.UndoIcon/></button>
      <button role="menuitem" onClick={reset}>Reset to defaults</button>
    </div>}
  </div>
}
