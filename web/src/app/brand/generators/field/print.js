import { Motifs } from './motifs.js';
import { Field, LandscapeField } from './field.js';
import { landscape } from './landscape.js';
import { Layouts, drawing } from './strokes.js';
import { ShapePair } from './shapes.js';

// Render once per edit. The only state is the chosen recipe. The cache
// avoids remixing the pigment when the user auditions a different motif.
export const Still = (() => {
  const {css}=Field
  const num=x=>+x.toFixed(2)
  const defaults=(layout='drift',seed=130)=>{
    const [path,axis,count]=Layouts[layout].defaults
    return {orientation:'portrait',layout,seed,brand:true,variant:0,count,path,axis,variation:0,dots:'round',pitch:6.6,dual:true,colour:true,texture:'paper'}
  }
  function initial() {
    return {...defaults('drift',130),path:'B14',axis:'C1',variation:13}
  }
  function clean(input={}) {
    const s=defaults(Object.hasOwn(Layouts,input.layout)?input.layout:'drift')
    if(input.orientation==='landscape')s.orientation='landscape'
    for(const [key,prefix] of [['path','B'],['axis','C']]){
      if(input[key]==='none'||Motifs.family(prefix).some(m=>m.id===input[key]))s[key]=input[key]
    }
    s.variation=ShapePair.clean(input.variation)
    if(Number.isInteger(input.variant)&&input.variant>=0&&input.variant<=9999)s.variant=input.variant
    if(Number.isInteger(input.seed)&&input.seed>0&&input.seed<=999999)s.seed=input.seed
    if([2,3].includes(input.count))s.count=input.count
    if(['round','diamonds','staggered','none'].includes(input.dots))s.dots=input.dots
    if(['clean','paper','grain'].includes(input.texture))s.texture=input.texture
    if([5,6.6,8.6].includes(input.pitch))s.pitch=input.pitch
    for(const k of ['dual','colour','brand'])if(typeof input[k]==='boolean')s[k]=input[k]
    return s
  }
  function place(id,body,x,y,sc=1,rot=0) {
    if(id==='none')return ''
    return `<g data-motif="${id}" transform="translate(${num(x)} ${num(y)}) rotate(${rot}) scale(${num(sc)})">${body}</g>`
  }
  // Use the actual drawn extents for an asymmetric arc, a long thin guide
  // or a closed loop. The logo pair uses the same rounded placement.
  function placement(id,x,y,plate,turn=false) {
    if(id==='none')return
    const {W,H}=plate
    const [a,b,w,h]=Motifs.byId[id].box
    const [left,top,width,height]=turn ? [b,-a-w,h,w] : [a,b,w,h]
    // Lengthen long sweeps and rulers as a unit. Preserve circles, tick
    // spacing and stroke proportions, leaving the same border on both sheets.
    const size=W>H && width>height*1.4 ? 1.22 : 1
    const fit=Math.min(size,(x-36)/Math.max(1,-left),(W-36-x)/Math.max(1,left+width),
      (y-36)/Math.max(1,-top),(H-36-y)/Math.max(1,top+height))
    return [num(x),num(y),Math.floor(fit*100)/100,turn?-90:0]
  }
  function geometry(s,layout,data,plate,prefix) {
    const {W,H}=plate
    const follow=Motifs.byId[s.path]?.follow || 0
    const axisX=layout.axisX ?? W/2
    const x=axisX+follow*.33*(data.centre[0]-axisX)
    const y=layout.axisY+follow*(H/2+.8*(data.centre[1]-H/2)-layout.axisY)
    const horizontal=W>H && ['poles','shift','fold','smoke'].includes(s.layout)
    const anchors={
      path:placement(s.path,x,y,plate,W>H && ['B4','B7','B17'].includes(s.path)),
      axis:placement(s.axis,axisX,layout.axisY,plate,horizontal && ['C1','C5'].includes(s.axis)),
    }
    const pair=ShapePair.bind(s,anchors,W,H)
    if(!pair.length)return ''
    function layer(key,id,alpha){
      const motif=s[key]
      if(motif==='none')return ''
      const original=place(motif,Motifs.byId[motif].body,...anchors[key])
      return `<g id="${prefix}${id}" opacity="${alpha}">${original}</g>`
    }
    const cuts=pair.map(item=>item.cut).join('')
    const strokes=layer('axis','axes',.37)+layer('path','trajectory',.67)
    return `<clipPath id="${prefix}mark-gaps"><path clip-rule="evenodd" d="M0 0H${W}V${H}H0Z${cuts}"/></clipPath>
      <g clip-path="url(#${prefix}mark-gaps)">${strokes}</g>
      <g id="${prefix}brand-pair" opacity=".78">${pair.map(item=>item.mark).join('')}</g>`
  }
  // A fixed set of inks lets a second paper stock use the same drawing and masks.
  function renderer(makeCanvas,inks) {
    const cache={portrait:{},landscape:{}}
    return (options,scale=1)=>{
      const s=clean(options), memory=cache[s.orientation]
      const wide=s.orientation==='landscape', plate=wide?LandscapeField:Field
      const {W,H}=plate
      // Both sheets can be inline at once. All SVG references stay local.
      const prefix=wide?'landscape-':''
      const key=[s.layout,s.variant,s.count,s.brand,s.seed].join('-')
      if(memory.key!==key){
        const palette=inks ?? Field.palette(s.seed,s.brand)
        const source=drawing(s.layout,s.variant)
        memory.layout=wide?landscape(s.layout,source):source
        memory.map=plate.map(memory.layout,s.count,palette)
        memory.key=key;memory.mask=null;memory.bgKey=null;memory.dotsKey=null
      }
      const data=memory.map,p=data.palette,layout=memory.layout
      let bg=`<rect width="${W}" height="${H}" fill="${css(p.paper)}"/>`
      let defs='',screen=''
      if(s.colour){
        const bgKey=s.texture+'-'+scale
        if(memory.bgKey!==bgKey){
          memory.plate=plate.pigment(data,s.texture,scale,makeCanvas)
          memory.bgKey=bgKey
        }
        bg=`<image width="${W}" height="${H}" xlink:href="${memory.plate}"/>`
        if(s.dual){
          if(!memory.mask)memory.mask=plate.masks(data,makeCanvas)
          defs+=memory.mask.map((url,i)=>`<mask id="${prefix}tone${i}" x="0" y="0" width="${W}" height="${H}" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" mask-type="luminance"><image width="${W}" height="${H}" xlink:href="${url}"/></mask>`).join('')
        }
      }
      if(s.dots!=='none'){
        const dotsKey=s.dots+'-'+s.pitch
        if(memory.dotsKey!==dotsKey){
          memory.screen=plate.screen(data,s.dots,s.pitch)
          memory.dotsKey=dotsKey
        }
        screen=memory.screen
      }
      const linework=geometry(s,layout,data,plate,prefix)
      const pair=linework?', '+ShapePair.label(s.variation):''
      defs+=`<g id="${prefix}impression"><g id="${prefix}screen" opacity=".76">${screen}</g>${linework}</g>`
      const light=css(p.white),dark=css(p.black)
      const overlay=s.colour&&s.dual?
        `<use xlink:href="#${prefix}impression" color="${dark}" mask="url(#${prefix}tone0)"/><use xlink:href="#${prefix}impression" color="${light}" mask="url(#${prefix}tone1)"/>`:
        `<use xlink:href="#${prefix}impression" color="${dark}"/>`
      return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${layout.name} · ${s.orientation} · ${s.count} formations, ${s.path}, ${s.axis}${pair}">
        <title>${layout.name} / ${s.brand?'Trilorah':s.seed} / ${s.variant} / ${s.orientation}</title><metadata>${JSON.stringify(s)}</metadata>
        <defs>${defs}</defs><g id="${prefix}paper-and-pigment">${bg}</g>
        <g id="${prefix}linework">${overlay}</g></svg>`
    }
  }
  function canvas(w,h) {
    const c=document.createElement('canvas');c.width=w;c.height=h;return c
  }
  // View changes keep the complete recipe intact.
  function isolate(options,view) {
    if(view==='geometry')return {...options,colour:false,dots:'none'}
    if(view==='pigment')return {...options,path:'none',axis:'none',dots:'none'}
    if(view==='dots')return {...options,path:'none',axis:'none'}
    return options
  }
  return {clean,initial,defaults,renderer,canvas,isolate}
})()

export { Motifs, Field, Layouts, ShapePair };
