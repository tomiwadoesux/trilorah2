import { useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import * as I from '../../../ui/icons'
import { sameSlide, type Chapter, type Library, type Reading } from '../action/readings'
import { asset, lyric, mediaOf, type Sources } from './content'
import { fromReading, resolveCue, tagged, type Cue, type ServicePlan } from './plan'
import type { Tab } from './Books'

function time(min:number) {
  return [Math.floor(min/60)%24,min%60].map(n=>String(n).padStart(2,'0')).join(':')
}
function CueForm({library,cue,save,close,ready,open}:{library:Library;cue:Cue;save:(item:Cue)=>void;close:()=>void;ready:Reading|null;open:(tab:Tab)=>void}) {
  const [draft,set]=useState(cue)
  const [error,fail]=useState('')
  const linked=!!(draft.media||draft.song)
  function submit(e:FormEvent){
    e.preventDefault()
    const title=draft.title.trim(),ref=draft.reference.trim()
    if(linked){
      if(!title)return fail('Enter a title.')
      return save({...draft,title})
    }
    if(!ref&&!title)return fail('Enter a title or a verse.')
    const item=resolveCue(library,{...draft,reference:ref},[])
    if(!item)return fail('Include the verse number, such as John 10:11.')
    save({...draft,title:title||item.range,reference:ref?item.range:''})
  }
  return <form className="sk-cue-form" onSubmit={submit} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();close()}}}>
    <div className="sk-panel-top"><h2><span className="sk-path">Schedule</span>{cue.id?'Edit item':'Add item'}</h2><button type="button" title="Close" onClick={close}><I.CloseIcon size={16}/></button></div>
    <div className="sc-edit-body">
    {!cue.id&&<div className="sc-from">
      <button type="button" onClick={()=>open('Verses')}><I.BookIcon size={15}/>Verses</button>
      <button type="button" onClick={()=>open('Songs')}><I.MusicIcon size={15}/>Songs</button>
      <button type="button" onClick={()=>open('Media')}><I.MediaIcon size={15}/>Media</button>
    </div>}
    <label>{linked?'Schedule title':'Title'}<input autoFocus value={draft.title} maxLength={65} placeholder="Scripture reading" onChange={e=>set({...draft,title:e.target.value})}/></label>
    {linked?<div className="sc-file-info">
      {draft.song?<I.MusicIcon/>:<I.MediaIcon/>}
      <span>{draft.song?.title||draft.media?.name}</span>
      <small>{draft.song?draft.song.parts.length+' slides':draft.media?.kind}</small>
    </div>:<label>Verse or passage <em>Optional</em><input value={draft.reference} placeholder="John 10:11" onChange={e=>{fail('');set({...draft,reference:e.target.value})}}/></label>}
    {ready&&!linked&&<button className="sc-use-ready" type="button" onClick={()=>{fail('');set({...fromReading(ready),id:draft.id,minutes:draft.minutes,title:draft.title||ready.range})}}>Use Ready · {ready.range}<I.ArrowUpRightIcon/></button>}
    <div className="sc-fields">{!linked&&<label>Translation<select disabled={!draft.reference.trim()} value={draft.version} onChange={e=>set({...draft,version:e.target.value})}>
      {['KJV','WEB','BSB'].map(v=><option key={v}>{v}</option>)}</select></label>}
      <label>Minutes<input type="number" min={1} max={240} required value={draft.minutes||''} onChange={e=>set({...draft,minutes:Number(e.target.value)})}/></label>
    </div>
    {error&&<span role="alert">{error}</span>}
    <div className="sc-fields"><button type="button" onClick={close}>Cancel</button><button className="sk-primary" type="submit">{cue.id?'Save changes':'Add to schedule'}</button></div>
    </div>
  </form>
}
export function Schedule({library,details,at,live,ready,prepare,open,sources}:{library:Library;details:ServicePlan;at:Chapter;live:Reading|null;ready:Reading|null;prepare:(item:Reading)=>void;open:(tab:Tab)=>void;sources:Sources}){
  const {plan,stored,order,update,undo}=details
  const [expanded,expand]=useState<string|null>(null)
  const liveIndex=details.indexOf(live),readyIndex=details.indexOf(ready)
  const list=useRef<HTMLDivElement>(null)
  const relink=useRef<HTMLInputElement>(null)
  const missing=useRef<Cue|null>(null)
  const [renaming,rename]=useState(false)
  const [edit,setEdit]=useState<Cue|null>(null)
  const [target,setTarget]=useState(-1)
  const active=useRef(-1)
  const grabbed=useRef<string|null>(null)
  useLayoutEffect(()=>{
    if(edit||!details.highlight)return
    const node=list.current?.querySelector<HTMLElement>('[data-recent=true]')
    node?.scrollIntoView({block:'nearest'})
    const timeout=window.setTimeout(()=>details.mark(null),1700)
    return ()=>clearTimeout(timeout)
  },[edit,details.highlight,details.mark])
  const [h,m]=plan.start.split(':').map(Number)
  const start=60*h+m
  let cursor=start
  const items=plan.cues.map((c,index)=>{const clock=time(cursor);cursor+=c.minutes;return {cue:c,item:order[index],clock}})
  function move(from:number,to:number){
    if(from===to||from<0||to<0||to>=items.length)return
    const cues=plan.cues.slice()
    cues.splice(to,0,...cues.splice(from,1))
    update({...plan,cues});details.mark(cues[to].id)
  }
  function save(c:Cue){
    const id=c.id||crypto.randomUUID()
    const cues=c.id?plan.cues.map(q=>q.id===c.id?c:q):[...plan.cues,{...c,id}]
    update({...plan,cues});setEdit(null);details.mark(id)
  }
  const fresh:Cue={id:'',reference:'',title:'',minutes:5,version:at.version}
  return <aside className="sk-schedule sk-glass" aria-label="Service schedule">
    {edit?<CueForm open={open} key={edit.id} library={library} cue={edit} save={save} close={()=>setEdit(null)} ready={ready}/>:<>
      <header>{renaming?<form className="sk-cue-form sc-rename" onSubmit={e=>{e.preventDefault();e.currentTarget.querySelector('input')?.blur()}}>
          <input aria-label="Service name" defaultValue={plan.name} maxLength={48} autoFocus onFocus={e=>e.target.select()}
            onKeyDown={e=>{if(e.key==='Escape'){e.currentTarget.value=plan.name;e.currentTarget.blur()}}}
            onBlur={e=>{const name=e.target.value.trim();if(name&&name!==plan.name)update({...plan,name});rename(false)}}/>
        </form>:<h2><span className="sk-path">Schedule</span><button className="sc-name" title="Rename service" onClick={()=>rename(true)}><span>{plan.name}</span><I.PencilIcon size={14}/></button></h2>}
        <button disabled={!undo} title="Undo schedule change" onClick={()=>undo?.()}><I.UndoIcon size={16}/></button></header>
      <div className="sc-times"><I.ClockIcon size={16}/><label title="Change start time"><span>{plan.start}</span>
        <input type="time" aria-label="Start time" value={plan.start} onChange={e=>{if(e.target.value)update({...plan,start:e.target.value})}}
          onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.currentTarget.click()}}}
          onClick={e=>{try{e.currentTarget.showPicker()}catch{/* Use the browser's time control. */}}}/></label>
        <I.ArrowIcon size={13}/><span>{time(cursor)}</span><small>{plan.cues.length} {plan.cues.length===1?'item':'items'} · {cursor-start} min</small></div>
      <input ref={relink} hidden type="file" accept="image/*,video/*" aria-label="Replace missing file" onChange={async e=>{
        const file=e.target.files?.[0],cue=missing.current;e.target.value=''
        if(!file||!cue)return
        const [media]=await sources.importFiles([file])??[]
        if(media)save({...cue,media:fromReading(asset(media)).media})
      }}/>
      <div className="sc-list" role="list" aria-label="Order of service" ref={list}
        style={{'--visible-count':Math.min(8,Math.max(5,items.length))} as React.CSSProperties}>
        {items.map(({cue:c,item,clock},i)=>{
          const status=i===liveIndex?'Live':i===readyIndex?'Ready':''
          const m=item&&mediaOf(item)
          const section=i===liveIndex?live:i===readyIndex?ready:null
          const detail=c.song?'Song · '+(section?section.slide.index+' / '+c.song.parts.length:c.song.parts.length+' slides')
            :c.media?(m?m.kind+(c.title===m.name?'':' · '+m.name):sources.filesReady?'Choose missing file':'Loading…')
            :c.reference?(c.title===c.reference?'Scripture · '+c.version:c.reference+' · '+c.version):'Title slide'
          return <div key={c.id} role="listitem" className="sc-row" data-status={status} data-recent={details.highlight===c.id}
            data-kind={c.song?'Song':c.media?.kind||(c.reference?'Verse':'Title')}
            data-drop={target===i&&active.current!==i?(active.current<i?'below':'above'):undefined}
            onDragOver={e=>{if(active.current!==-1){e.preventDefault();setTarget(i);e.dataTransfer.dropEffect='move'}}}
            onDrop={e=>{e.preventDefault();move(active.current,i);active.current=-1;setTarget(-1)}}>
            <button className="sc-grip" draggable title="Drag to reorder · Alt + ↑ or ↓" aria-label={'Move '+c.title}
              onPointerDown={()=>{grabbed.current=c.id}}
              onDragStart={e=>{
                const id=grabbed.current??c.id
                active.current=plan.cues.findIndex(cue=>cue.id===id)
                e.dataTransfer.effectAllowed='move'
                e.dataTransfer.setData('text/plain',id)
                const row=list.current?.children[active.current]??e.currentTarget.parentElement!
                e.dataTransfer.setDragImage(row,12,14)
              }}
              onDragEnd={()=>{active.current=-1;grabbed.current=null;setTarget(-1)}} onKeyDown={e=>{
                if(e.altKey&&(e.key==='ArrowUp'||e.key==='ArrowDown')){e.preventDefault();move(i,i+(e.key==='ArrowDown'?1:-1))}
              }}><I.GripIcon size={15}/></button>
            <button className="sc-pick" disabled={status==='Live'||(!item&&!sources.filesReady)}
              onClick={()=>{if(item)prepare(item);else{missing.current=c;relink.current?.click()}}} title={(item?'Prepare ':'Replace ')+c.title}>
              <time>{clock}<small>{c.minutes} min</small></time>
              <i className="sc-kind">{c.song?<I.MusicIcon size={16}/>:c.media?m?.kind==='Photo'?<img src={m.src} alt=""/>:
                m?.kind==='Video'?<I.VideoPlayIcon size={16}/>:<I.UploadIcon size={16}/>:c.reference?<I.BookIcon size={16}/>:<span>T</span>}</i>
              <span><strong>{c.title}</strong><small>{detail}</small></span>
              {status&&<em>{status}</em>}
            </button>
            {c.song&&<button className="sc-expand" aria-expanded={expanded===c.id} title={'Slides for '+c.title} onClick={()=>expand(expanded===c.id?null:c.id)}><I.ChevronDownIcon size={15}/></button>}
            {c.song&&expanded===c.id&&<div className="sc-sections">{c.song.parts.map((line,index)=>{
              const slide=tagged(lyric(c.song!,index),c.id)
              return <button key={index} disabled={i===liveIndex&&sameSlide(live,slide)} onClick={()=>prepare(slide)}
                data-staged={i===readyIndex&&sameSlide(ready,slide)}><small>{index+1}</small><span>{line}</span></button>
            })}</div>}
            <div className="sc-actions">
              <button title={'Edit '+c.title} onClick={()=>setEdit(c)}><I.PencilIcon size={15}/></button>
              <button title={'Remove '+c.title} onClick={()=>update({...plan,cues:plan.cues.filter(x=>x.id!==c.id)})}><I.CloseIcon size={15}/></button>
            </div>
          </div>
        })}
        {!items.length&&<p>Add the first item for this service.</p>}
      </div>
      <button className="sc-add" onClick={()=>setEdit(fresh)}><I.PlusIcon size={16}/>Add item</button>
      <small className="sc-note" role="status">{!stored?'Changes are saved for this session only.':!details.filesStored?'Imported files are available for this session only.':'Select an item for Ready. Drag the grip to reorder.'}</small>
    </>}
  </aside>
}
