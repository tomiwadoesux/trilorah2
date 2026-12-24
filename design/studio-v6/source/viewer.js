const $=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s))
const app=$('#app'),views=all('.view').map(x=>x.dataset.view),shade=$('#shade')
function scale(){
 const ratio=innerWidth/innerHeight
 const w=Math.max(1600,Math.min(1850,Math.round(920*ratio))),h=Math.max(920,Math.min(1025,Math.round(w/ratio)))
 const s=Math.min(innerWidth/w,innerHeight/h)
 app.style.width=w+'px';app.style.height=h+'px'
 app.style.transform='scale('+s+')'
 app.toggleAttribute('data-compact',w<1540)
}
scale();window.addEventListener('resize',scale)
let current='Live',peek=false,subset='Verses',noticeTimer
function message(text){
 const n=$('#notice');n.textContent=text;n.hidden=false
 clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>n.hidden=true,1850)
}
function tone(){document.documentElement.dataset.tone=$('input[name=tone]:checked').value}
all('input[name=tone]').forEach(el=>el.addEventListener('change',tone));tone()
function page(name,editLive=false){
 current=name
 const themes=name==='Themes'
 $('.work').hidden=themes;$('#themes').hidden=!themes
 all('.view').forEach(v=>v.hidden=v.dataset.view!==name)
 all('nav [data-open],.library [data-open]').forEach(btn=>{
   const yes=btn.dataset.open===name||(name==='Schedule'&&btn.closest('nav')&&btn.dataset.open==='Live')
   btn.classList.toggle('current',!!yes);btn.setAttribute('aria-pressed',String(!!yes))
 })
 $('.work').classList.remove('wide')
 if(themes)openThemes(editLive)
}
page('Live')
all('[data-open]').forEach(button=>button.onclick=()=>page(button.dataset.open,button.id==="edit"))
$('#hideLib').onclick=()=>$('.work').classList.toggle('wide')
$('.sk-skip button:nth-child(2)').onclick=()=>page(liveItem.library)
$('#pause').onclick=()=>{
 const muted=$('.sk-wave').classList.toggle('muted')
 $('#listening').textContent=muted?'Paused':'Listening'
 $('#pause').classList.toggle('muted',muted);$('#pause').setAttribute('aria-label',muted?'Resume listening':'Pause listening')
}
const menu=$('#verseMenu')
function showMenu(yes){menu.hidden=!yes;$('#versesMore').setAttribute('aria-expanded',String(yes))}
$('#versesMore').onclick=()=>showMenu(menu.hidden)
document.addEventListener('click',e=>{
 if(!e.target.closest('#versesMore'))showMenu(false)
 if(!e.target.closest('#display,#ratio'))$('#outputs').hidden=true
})
function filter(){
 for(const v of all('.view')){
   const input=v.querySelector('input[type=text]')
   if(!input) continue
   const term=input.value.trim().toLowerCase()
   const selector=({Live:'.ad-row',Songs:'.tune',Slides:'.tune',Media:'.asset-tile'})[v.dataset.view]
   const rows=[...v.querySelectorAll(selector)]
   for (const row of rows){
     let ok=(row.textContent+' '+(row.querySelector('.ad-pick')?.dataset.verse||'')).toLowerCase().includes(term)
     if(v.dataset.view==='Live'){
       if(subset==='Saved')ok=ok&&row.querySelector('.ad-bookmark').getAttribute('aria-pressed')==='true'
       if(subset==='History')ok=ok&&row.dataset.status==='Live'
     }
     const tab=v.querySelector('.filters button.current')?.textContent
     if(tab==='Scheduled')ok=ok&&(v.dataset.view==='Songs'?[0,5]:[0]).includes(rows.indexOf(row))
     if(tab==='Photos'||tab==='Videos')ok=ok&&((tab==='Videos')===!!row.querySelector('.clip-time'))
     row.hidden=!ok
   }
   const group=rows[0].parentElement
   let empty=group.querySelector('.empty')
   if(!empty){empty=document.createElement('div');empty.className='empty';empty.textContent='No matches in this sample.';group.append(empty)}
   empty.hidden=rows.some(row=>!row.hidden)
 }
}
all('[data-list]').forEach(x=>x.onclick=()=>{subset=x.dataset.list;$('#verseName').textContent=subset;page('Live');filter()})
all('.ad-bookmark').forEach(btn=>btn.onclick=()=>{btn.setAttribute('aria-pressed',String(btn.getAttribute('aria-pressed')!=='true'));filter()})
all('.view input[type=text]').forEach(el=>el.oninput=filter)
all('.filters').forEach(group=>{group.firstElementChild.classList.add('current')
 for(const el of group.children)el.onclick=()=>{group.querySelector('.current').classList.remove('current');el.classList.add('current');filter()}
})
function modal(kind){
 const keys=kind==='keys',isLive=kind==='live',item=isLive?liveItem:prepared
 if(!item&&!keys)return
 $('#popTitle').textContent=keys?'Keyboard shortcuts':(isLive?'Live output':'Ready')+' — '+item.title+' · '+item.detail
 $('#shortcuts').hidden=!keys;$('#enlarged').hidden=keys
 $('#enlarged').replaceChildren()
 if(!keys){
   const frame=document.createElement('div');$('#enlarged').append(frame)
   showSlide(frame,item,isLive?outMode:'live')
 }
 shade.hidden=false
}
function close(){shade.hidden=true;peek=false}
$('#peek').onclick=()=>modal('ready')
$('#full').onclick=()=>modal('live')
$('#keys').onclick=()=>modal('keys')
$('#exit').onclick=close
shade.onclick=e=>{if(e.target===shade||e.target.closest('#enlarged'))close()}
$('#max').onclick=async()=>{try {document.fullscreenElement?await document.exitFullscreen():await document.documentElement.requestFullscreen()}catch{message('Full screen is unavailable in this viewer.')}}
$('#display').onclick=$('#ratio').onclick=()=>{$('#outputs').hidden=!$('#outputs').hidden}
all('#outputs button').forEach(b=>b.onclick=()=>{
 const [w,h]=b.dataset.ratio.split('/')
 $('#display').childNodes[1].textContent=b.firstChild.textContent
 $('#display span').textContent=b.querySelector('span').textContent
 $('#ratio').firstChild.textContent=w+':'+h+' '
 app.style.setProperty('--aspect',w/h)
})
all('[data-stub]').forEach(b=>b.onclick=()=>message(b.textContent+' is outside this design preview.'))
function controls(name){
 document.documentElement.dataset.controls=name
 all('#preferences button').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.controls===name)))
 $('#preferences').hidden=true
 $('#settings').setAttribute('aria-expanded','false')
}
controls(document.documentElement.dataset.controls)
$('#settings').onclick=()=>{
 $('#preferences').hidden=!$('#preferences').hidden
 $('#settings').setAttribute('aria-expanded',String(!$('#preferences').hidden))
}
all('#preferences button').forEach(b=>b.onclick=()=>controls(b.dataset.controls))
document.addEventListener('click',e=>{if(!e.target.closest('#settings,#preferences')){$('#preferences').hidden=true;$('#settings').setAttribute('aria-expanded','false')}})
document.addEventListener('keydown',e=>{if(e.key==='Escape'){$('#preferences').hidden=true;$('#settings').setAttribute('aria-expanded','false')}})
