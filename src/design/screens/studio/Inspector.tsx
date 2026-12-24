import { useRef, useState } from 'react'
import { useOutput } from './Screens'
import { Backdrop } from './Display'
import { Range, Color, Select, Segments, NumberSize, Alignment, Position } from './Controls'
import * as I from '../../../ui/icons'
import { clamp, fitBox, fonts, gradients, initial, locate, newPrint, paperColors, photos, placements, type Art, type Caption, type Change, type Picture, type Theme, type Layer } from './theme'

export type Tool='Templates'|'Text'|'Background'|'Images'
export interface InspectorProps {
  t: Theme; patch:Change; selected:Layer|null; tool:Tool; pick:(tool:Tool,selected:Layer|null)=>void
  reset:()=>void; apply:()=>void; save:()=>void; dirty:boolean
  undo:()=>void; redo:()=>void; canUndo:boolean; canRedo:boolean
  note:(message:string)=>void; snap:boolean; setSnap:(enabled:boolean)=>void
}
function TextOptions({t,patch,pick,selected}:InspectorProps){
  const layer=selected==='reference'?'reference':'verse'
  const text=t[layer]
  const set=(change:Partial<Caption>,slide=false)=>patch({[layer]:fitBox({...text,...change})},slide)
  return <>
    <section>
      <Select label="Layer" options={['Verse text','Reference']} value={layer==='reference'?'Reference':'Verse text'}
        set={v=>{if(v==='Reference'&&!t.showRef)patch({showRef:true});pick('Text',v==='Reference'?'reference':'verse')}}/>
      <Select label="Typeface" options={Object.keys(fonts)} value={text.font} set={font=>set({font})}/>
      <NumberSize value={text.size} set={size=>set({size:clamp(Math.round(size),10,160)})}/>
      <Segments label="Style">
        <button aria-label="Bold" aria-pressed={text.bold} title="Bold" onClick={()=>set({bold:!text.bold})}><b>B</b></button>
        <button aria-label="Italic" aria-pressed={text.italic} title="Italic" onClick={()=>set({italic:!text.italic})}><i>I</i></button>
        <button aria-label="Uppercase" aria-pressed={text.caps} title="Uppercase" onClick={()=>set({caps:!text.caps})}>AA</button>
      </Segments>
    </section>
    <section>
      <Segments label="Align">{(['left','center','right'] as const).map(dir=>
        <button key={dir} aria-pressed={text.align===dir} title={'Align '+dir} onClick={()=>set({align:dir})}><Alignment pos={dir}/></button>)}</Segments>
      <Range label="Line height" base={initial[layer].spacing} min={90} max={190} value={text.spacing} set={spacing=>set({spacing},true)}/>
      <Range label="Tracking" base={initial[layer].tracking} min={-6} max={35} value={text.tracking} set={tracking=>set({tracking},true)}/>
      <Color label="Text color" value={text.color} set={color=>set({color},true)}/>
    </section>
    <section>
      <Position box={text} set={b=>set(b)}/>
      <Range label="Width" min={18} max={96} value={Math.round(text.width)} base={initial[layer].width} set={width=>set({width},true)}/>
      <Range label="Shadow" value={t.shadow} base={initial.shadow} set={shadow=>patch({shadow},true)}/>
      <div className="sk-option"><span>Reference</span>
        <button className="sk-switch" role="switch" aria-label="Show reference" aria-checked={t.showRef}
          onClick={()=>{patch({showRef:!t.showRef});pick('Text','verse')}}>
          <i/>{t.showRef?'Visible':'Hidden'}</button>
      </div>
    </section>
  </>
}
function BackOptions({t,patch,pick}:InspectorProps) {
  const a=t.art
  const set=(value:Partial<Art>,slide=false)=>patch({art:{...a,...value}},slide)
  return <>
    <section>
      <Select label="Fill" options={['Paper','Gradient','Solid','Photo']} value={a.kind} set={kind=>set({kind:kind as Art['kind']})}/>
      <Range label="Dim" base={initial.art.dim} value={a.dim} max={95} set={dim=>set({dim},true)}/>
      <Segments label="Paper">{(['Dark','Light'] as const).map(paper=><button key={paper} aria-pressed={a.kind==='Paper'&&a.paper===paper}
        onClick={()=>patch(paperColors(t,paper))}>{paper}</button>)}</Segments>
      <Segments label="Print"><button onClick={()=>patch({art:newPrint(a)})}><I.ResetIcon/>Randomize</button></Segments>
    </section>
    <section>
      <Color label="Color" value={a.from} set={from=>set({from,kind:a.kind==='Gradient'?'Gradient':'Solid'},true)}/>
      <Color label="Gradient to" value={a.to} set={to=>set({to,kind:'Gradient'},true)}/>
      <Range label="Angle" base={initial.art.angle} value={a.angle} max={360} suffix="°" set={angle=>set({angle,kind:'Gradient'},true)}/>
      <Segments label="Presets">{gradients.map(([from,to],i)=><button key={from} title={'Gradient '+(i+1)} className="sk-swatch" aria-pressed={a.kind==='Gradient'&&a.from===from&&a.to===to}
        style={{background:'linear-gradient(135deg,'+from+','+to+')'}} onClick={()=>set({from,to,kind:'Gradient'})}/>)}</Segments>
    </section>
    <section className="sk-filter">
      <div className="sk-samples">{Object.entries(photos).map(([key,url])=><button key={key} title={'Use '+key+' as background'}
        aria-pressed={a.kind==='Photo'&&a.photo===url} onClick={()=>set({photo:url,kind:'Photo'})}><img src={url} alt={key}/></button>)}</div>
      <button onClick={()=>pick('Images',t.image?'image':null)}><I.MediaIcon/>Browse images</button>
    </section>
  </>
}
const presets=[
  {...initial,...paperColors(initial,'Dark')},
  {...initial,...paperColors(initial,'Light')},
  {...initial,art:{...initial.art,kind:'Photo' as const,photo:photos.Dusk,dim:34}},
  {...initial,art:{...initial.art,kind:'Gradient' as const,dim:34}},
]
function Templates({t,patch}:InspectorProps) {
  return <>
    <section className="sk-templates">
      <strong>Verse layout</strong>
      <div>{(Object.keys(placements) as (keyof typeof placements)[]).map(p=>
        <button key={p} aria-pressed={t.showRef&&t.verse.y===placements[p][0]&&t.reference.y===placements[p][1]} onClick={()=>patch(locate(t,p))} title={'Reference '+p.toLowerCase()}>
          <i><b style={{top:placements[p][0]+'%'}}/><em style={{top:placements[p][1]+'%'}}/></i>{p}</button>)}</div>
    </section>
    <section className="sk-templates">
      <strong>Starting themes</strong>
      <div>{['Field','Ivory','Dusk','Midnight'].map((p,i)=><button key={p} onClick={()=>patch(presets[i])}>
        <i className="sk-style"><Backdrop art={presets[i].art}/><span style={{color:presets[i].verse.color}}>Aa</span></i>{p}</button>)}</div>
    </section>
  </>
}
function ImageOptions({t,patch,pick,note}:InspectorProps){
  const input=useRef<HTMLInputElement>(null)
  const [asFill,changeFill]=useState(false)
  const [hover,over]=useState(false)
  const output=useOutput()
  const aspect=output.w/output.h
  const image=t.image&&fitBox(t.image,aspect)
  const set=(next:Partial<Picture>)=>{if(image)patch({image:fitBox({...image,...next},aspect)},true)}
  function choose(file?:File){
    if(!file)return
    if(!['image/png','image/jpeg','image/webp','image/svg+xml'].includes(file.type)||file.size>12e6)return note('Choose a PNG, SVG, JPEG or WebP up to 12 MB.')
    const reader=new FileReader()
    reader.onload=()=>insert(String(reader.result))
    reader.onerror=()=>note('This file could not be read.')
    reader.readAsDataURL(file)
  }
  async function insert(src:string) {
    const img=new Image()
    img.src=src
    try{await img.decode()}catch{return note('This image could not be opened.')}
    if(!img.naturalWidth||!img.naturalHeight)return note('This image has no visible area.')
    if(asFill){patch({art:{...t.art,photo:src,kind:'Photo'}});pick('Background',null);return}
    const ratio=img.naturalWidth/img.naturalHeight
    patch({image:{src,ratio,width:Math.min(18,ratio*20),x:50,y:19,opacity:100}})
    pick('Images','image')
  }
  return <>
    <section className="sk-files">
      <Segments label="Use as"><button aria-pressed={!asFill} onClick={()=>changeFill(false)}>Layer</button>
        <button aria-pressed={asFill} onClick={()=>changeFill(true)}>Backdrop</button></Segments>
      <div className="sk-samples">{Object.entries(photos).map(([key,url])=><button key={key} title={'Insert '+key} onClick={()=>insert(url)}>
        <img src={url} alt={key}/></button>)}</div>
      <button onClick={()=>input.current?.click()}><I.UploadIcon/>Choose image</button>
      <input hidden ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={e=>{
        choose(e.target.files?.[0]);e.target.value=''
      }}/>
    </section>
    {image?<section>
      <Range label="Size" value={Math.round(image.width)} min={2} max={Math.max(2,Math.min(92,Math.floor(92*image.ratio/aspect)))} set={width=>set({width})}/>
      <Range label="Opacity" base={100} min={5} value={image.opacity} set={opacity=>set({opacity})}/>
      <Position box={image} set={set}/>
      <button onClick={()=>{patch({image:null});pick('Images',null)}}><I.TrashIcon/>Remove image</button>
    </section>:<section className="sk-empty">
      <button className="sk-drop" data-hint={hover} onClick={()=>input.current?.click()}
        onDragOver={e=>{e.preventDefault();e.dataTransfer.dropEffect='copy';over(true)}}
        onDragLeave={()=>over(false)}
        onDrop={e=>{e.preventDefault();over(false);choose(e.dataTransfer.files.item(0)??undefined)}}>
        <I.UploadIcon size={19}/><span>{hover?'Drop to insert':asFill?'Drop a background here':'Drop an image here'}</span>
        <small>PNG, SVG, JPEG or WebP · 12 MB max</small>
      </button>
    </section>}
  </>
}
function ToolGlyph({tool}:{tool:Tool}) {
  return tool==='Templates'?<I.DashboardIcon size={17}/>:tool==='Text'?<strong>T</strong>:
    tool==='Background'?<I.PaletteIcon size={17}/>:<I.MediaIcon size={17}/>
}
export function Inspector(p:InspectorProps){
  const {t,pick,tool}=p
  function resetLayer(){
    if(p.selected==='image'&&t.image) p.patch({image:{...t.image,opacity:100,x:50,y:19,width:Math.min(18,t.image.ratio*20)}})
    else if(p.selected==='verse'||p.selected==='reference') p.patch({[p.selected]:initial[p.selected]})
    else if(tool==='Background') p.patch({art:initial.art})
    else if(tool==='Text')p.patch({verse:initial.verse})
  }
  return <div className="sk-inspector">
    <div className="sk-rail" role="group" aria-label="Inspector">{(['Templates','Text','Images','Background'] as const).map(id=>
      <button aria-label={id} key={id} title={id} aria-pressed={id===tool} onClick={()=>pick(id,id==='Text'?'verse':id==='Images'&&t.image?'image':null)}>
        <ToolGlyph tool={id}/></button>)}</div>
    <section className="sk-tools">
      <button className="sk-theme-switch" title="Choose a template" onClick={()=>pick('Templates',null)}>
        <span className="sk-sample-art"><Backdrop art={t.art}/></span>
        <span>{t.art.kind==='Paper'?'Field Studies':t.art.kind==='Photo'?'Photograph':t.art.kind==='Solid'?'Solid color':'Gradient'}
          <small>{t.art.kind==='Paper'?t.art.paper+' paper':t.art.kind==='Gradient'?t.art.angle+'°':t.art.kind==='Solid'?t.art.from.toUpperCase():'Background'}</small>
        </span>
        <I.ChevronDownIcon size={13}/>
      </button>
      <div className="sk-quick">
        <button onClick={p.undo} disabled={!p.canUndo} title="Undo edit"><I.UndoIcon size={16}/></button>
        <button onClick={p.redo} disabled={!p.canRedo} title="Redo edit"><I.RedoIcon size={16}/></button>
        <button title="Snap to center · Hold Alt to bypass" aria-label="Snap to center" aria-pressed={p.snap} onClick={()=>p.setSnap(!p.snap)}>
          <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 3h4v8a3 3 0 0 0 6 0V3h4v8a7 7 0 1 1-14 0V3ZM3 7h4m6 0h4" strokeLinejoin="round"/></svg>
        </button>
        <button disabled={tool==='Templates'||tool==='Images'&&!t.image} onClick={resetLayer} title={tool==='Background'?'Reset background':'Reset selected layer'}><I.ResetIcon size={16}/></button>
      </div>
    </section>
    {tool==='Text'?<TextOptions {...p}/>:tool==='Background'?<BackOptions {...p}/>:tool==='Images'?<ImageOptions {...p}/>:<Templates {...p}/>}
    <section className="sk-apply">
      <div className="sk-state" role="status"><i className={'sk-dot '+(p.dirty?'yellow':'')}/>{p.dirty?'Preview only':'Matches Live'}</div>
      <button onClick={p.reset}>Reset to defaults</button>
      <button onClick={p.save}>Save as default</button>
      <button className="sk-primary" onClick={p.apply} disabled={!p.dirty}><I.CheckIcon size={16}/>Apply to Live</button>
    </section>
  </div>
}
