// Theme changes are always staged before a local send.
let draft,source,original,draftURL='',pendingTheme=0
const {Still,Layouts,Motifs,ShapePair}=FieldStudies
const random=ShapePair.randomizer()
for (const [id,layout] of Object.entries(Layouts))$('#pattern').add(new Option(layout.name,id))
for(const path of Motifs.family('B'))$('#motif').add(new Option(path.name,path.id))
function syncTheme(){
 $('#pattern').value=draft.opts.layout
 $('#motif').value=draft.opts.path
 $('#stock').value=draft.ink
 $('#typeSize').value=draft.size
 $('#sizeLabel').textContent=draft.size
 $('#face').value=draft.font
 $('#contrast').value=draft.contrast
 $('#shadeLabel').textContent=draft.contrast+'%'
 $('.draft-name').textContent=source.title+'  /  '+draft.name+'  /  '+draft.path+'  /  '+draft.ink
 all('.preset').forEach((el,i)=>el.setAttribute('aria-pressed',String(draft.id===plates[i].id)))
 showSlide($('#draftSlide'),{...source,theme:draft})
}
function setStyle(style){pendingTheme++;draft={...draft,...style,url:style.url};$('#useTheme').disabled=false;syncTheme()}
function openThemes(editLive=false){
 if(!$('.preset')){
  plates.forEach((p,i)=>{
   const b=document.createElement('button');b.className='preset';b.title=p.name+' · '+p.ink;b.setAttribute('aria-label',b.title);b.style.backgroundImage='url("'+urlFor(p)+'")'
   b.onclick=()=>setStyle(p);$('.preset-list').append(b)
  })
 }
 source=prepared?.library==='Live'||prepared?.library==='Songs'?prepared:liveItem.library==='Live'||liveItem.library==='Songs'?liveItem:passages[0]
 if(editLive&&['Live','Songs'].includes(liveItem.library))source=liveItem
 original={...source.theme}
 draft={...original}
 showSlide($('#miniLive'),liveItem,outMode)
 setStyle(original)
}
function regenerate(opts,ink){
 const ticket=++pendingTheme
 $('#useTheme').disabled=true
 requestAnimationFrame(()=>requestAnimationFrame(async()=>{
   if(ticket!==pendingTheme)return
   opts={...opts,orientation:'landscape',pitch:5,dots:'round',texture:'clean',brand:true}
   const svg=FieldStudies.renderers[ink](opts,.5)
   const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}))
   const img=new Image();img.src=url
   await img.decode()
   if(ticket!==pendingTheme){URL.revokeObjectURL(url);return}
   const before=draftURL
   draftURL=url
   setStyle({id:'custom',name:Layouts[opts.layout].name,path:Motifs.byId[opts.path]?.name||'',opts,ink,url})
   if(before&&before!==prepared?.theme?.url&&before!==liveItem.theme?.url&&before!==original.url&&!history.some(v=>v.liveItem.theme?.url===before))URL.revokeObjectURL(before)
 }))
}
$('#pattern').onchange=()=>{const next=Still.defaults($('#pattern').value);regenerate(next,$('#stock').value)}
for(const id of ['#motif','#stock'])$(id).onchange=()=>regenerate({...draft.opts,path:$('#motif').value},$('#stock').value)
$('#shuffle').onclick=()=>regenerate(random(draft.opts,'all'),draft.ink)
$('#resetTheme').onclick=()=>setStyle(original)
for(const id of ['#face','#typeSize','#contrast'])$(id).oninput=()=>{
 draft={...draft,font:$('#face').value,size:Number($('#typeSize').value),contrast:Number($('#contrast').value)}
 $('#sizeLabel').textContent=draft.size;$('#shadeLabel').textContent=draft.contrast+'%'
 const frame=$('#draftSlide')
 frame.classList.toggle('sans',draft.font==='Geist')
 frame.style.setProperty('--size',source.words.length>85?Math.min(draft.size,58):draft.size)
 frame.style.setProperty('--veil',draft.contrast/100)
}
$('#useTheme').onclick=()=>{prepare({...source,theme:{...draft}});page('Live');message('Ready updated. Live is unchanged.')}
const chart=[
 ['John 10:11','I am the good shepherd: the good shepherd giveth his life for the sheep.'],
 ['Isaiah 40:11','He shall feed his flock like a shepherd: he shall gather the lambs with his arm, and carry them in his bosom, and shall gently lead those that are with young.']
]
function speech(i){prepare({title:chart[i][0],detail:'KJV',library:'Live',words:chart[i][1],theme:darkPrint,index:-1})}
all('.sk-results button').forEach((x,i)=>x.onclick=()=>speech(i))
$('.sk-transcript').onclick=()=>speech(0)
$('.listen-tools button:first-child').onclick=()=>{page('Live');$('.live-find input').focus()}
$('.listen-tools button:nth-of-type(2)').onclick=()=>{page('Songs');$('[data-view="Songs"] input').focus()}
$('.listen-tools button:last-child').onclick=()=>$('[data-list=History]').click()
$('#allMatches').onclick=()=>{page('Live');$('.sk-results button').focus()}
let tap='',when=0,spaceDelay=0
function doubleTap(key,action){
 const now=performance.now()
 if(key===tap&&now-when<370){action();tap='';when=0;return true}
 when=now;tap=key;return false
}
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){if(!shade.hidden)close();else if(current==='Themes')page('Live');showMenu(false);$('#outputs').hidden=true;document.activeElement.blur();return}
 if(!shade.hidden||e.target.matches('input[type="text"],select,input[type="range"]'))return
 if(e.repeat){if(e.code==='Space')e.preventDefault();return}
 if(e.altKey||e.ctrlKey||e.metaKey){
  if(current!=='Schedule'&&current!=='Themes'&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();undo()}
  return
 }
 if(e.key.toLowerCase()==='d'){e.preventDefault();$(document.documentElement.dataset.tone==='Dark'?'#light':'#dark').click();return}
 if(current==='Themes')return
 if(e.key==='/'){e.preventDefault();$('.view:not([hidden]) input[type="text"]')?.focus();return}
 if(e.code==='Space'){
  e.preventDefault()
  if(!doubleTap('space',()=>setMode('clear')))spaceDelay=setTimeout(()=>{peek=true;modal('ready');tap=''},165)
  return
 }
 if(e.key==='Enter'&&e.shiftKey){e.preventDefault();send();return}
 if(e.key==='+'||e.key==='='||e.key==='-'){e.preventDefault();const next=e.key!=='-';doubleTap(next?'plus':'minus',()=>step(next?1:-1,true));return}
 if((e.key==='ArrowLeft'||e.key==='ArrowRight')&&!e.target.matches('input[type=radio]')){
   e.preventDefault();page(views[(views.indexOf(current)+(e.key==='ArrowRight'?1:-1)+views.length)%views.length])
 }
})
document.addEventListener('keyup',e=>{if(e.code==='Space'){clearTimeout(spaceDelay);if(peek){e.preventDefault();close()}}})
window.addEventListener('blur',()=>{clearTimeout(spaceDelay);if(peek)close()})
$('.toolbar').style.setProperty('--strip','url("'+urlFor(plates[2])+'")')
$('.toolbar').style.setProperty('--strip-light','url("'+urlFor(plates[7])+'")')
$('#example').onclick=e=>{
 const on=!!e.target.closest('.caption')
 $('#example').classList.toggle('picked',on)
 if(on)$('#typeSize').focus()
}
