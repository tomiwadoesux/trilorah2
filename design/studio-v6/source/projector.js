const urls=new Map()
function urlFor(plate){
 if(plate.url)return plate.url
 if(!urls.has(plate.id))urls.set(plate.id,URL.createObjectURL(new Blob([document.getElementById('data-'+plate.id).textContent],{type:'image/svg+xml'})))
 return urls.get(plate.id)
}
const darkPrint={...plates[0],font:'Georgia',size:76,contrast:58},songPrint={...plates[1],font:'Georgia',size:68,contrast:54}
const passages=all('.ad-row').map((el,i)=>({
  title:el.querySelector('.ad-pick').dataset.verse,detail:'KJV',words:el.querySelector('.sk-row-text').textContent,
  index:i,library:'Live',theme:darkPrint
}))
const lyrics=all('.lyric').map((el,i)=>({
 title:'Morning Praise',detail:el.querySelector('.part-label').textContent+'  ·  '+(i+1)+' of 6',words:el.querySelector('p').innerText||el.querySelector('p').textContent,
 index:i,library:'Songs',theme:songPrint
}))
const deck=all('.deck-cell').map((node,i)=>({index:i,library:'Slides',title:'Sunday Bulletin',detail:node.querySelector('strong').textContent+' · '+(i+1)+' of 12',node:node.querySelector('.leaf')}))
const media=all('.asset-tile').map((node,i)=>({index:i,library:'Media',title:node.querySelector('b').textContent,detail:node.querySelector('.clip-time')?.textContent||'Photo',photo:node.querySelector('img')?.src,words:'05:00',theme:darkPrint}))
const collections={Live:passages,Songs:lyrics,Slides:deck,Media:media}
let liveItem=passages[0],prepared=lyrics[1],outMode='live'
const history=[]
function showSlide(el,item,mode='live'){
 el.className='screen';el.replaceChildren()
 if(!item)return
 const style=item.theme||darkPrint
 el.classList.toggle('light',style.ink==='Light')
 el.classList.toggle('sans',style.font==='Geist')
 el.classList.toggle('noText',mode==='clear')
 el.classList.toggle('blackout',mode==='black')
 if(item.photo){
  const img=new Image();img.src=item.photo;img.className='media-picture';el.append(img);return
 }
 if(item.node){const leaf=item.node.cloneNode(true);leaf.classList.add('showleaf');el.append(leaf);return}
 const paper=document.createElement('span');paper.className='print'+(style.ink==='Light'?' light':'')
 const pic=new Image();pic.alt='';pic.draggable=false;pic.src=urlFor(style)
 paper.append(pic);el.append(paper)
 const copy=document.createElement('span'),words=document.createElement('span')
 copy.className='caption'
 words.textContent=item.title==='Psalm 23:1'?item.words.replace('; ',';\n'):item.words
 copy.append(words)
 const long=item.words.length>85
 if(item.library==='Live'){
   const ref=document.createElement('small')
   ref.textContent=item.title+'  ·  '+(item.version||'KJV');copy.append(ref)
 }
 el.style.setProperty('--size',long?Math.min(58,style.size):style.size)
 el.style.setProperty('--veil',style.contrast/100)
 el.append(copy)
}
function drawOutput(){
 showSlide($('#projected'),liveItem,outMode)
 $('#onair').textContent=outMode==='live'?'Live output':outMode==='clear'?'Text cleared':'Blackout'
 const ref=$('.sk-skip button:nth-child(2)')
 ref.firstChild.textContent=liveItem.title
 ref.querySelector('small').textContent=liveItem.library==='Live'?(liveItem.version||'KJV'):''
 $('#edit span').textContent=liveItem.theme?.name||'Theme'
 $('#edit .chip').style.backgroundImage='url("'+urlFor(liveItem.theme||darkPrint)+'")'
 all('.sk-cut button').slice(0,2).forEach((el,i)=>el.setAttribute('aria-pressed',String(outMode===(i?'black':'clear'))))
 all('.ad-row').forEach((row,i)=>{
  const on=liveItem.library==='Live'&&liveItem.title===passages[i].title&&outMode==='live'
  row.dataset.status=on?'Live':''
  row.querySelector('.ad-live')?.remove()
  if(on)row.querySelector('.ad-pick').insertAdjacentHTML('beforeend','<b class="ad-live"><i></i>Live</b>')
 })
}
const readyFlag=$('.lyric em').cloneNode(true)
function drawReady(){
 showSlide($('#readySlide'),prepared)
 $('.pick-ready').textContent=prepared?.title||'Nothing ready'
 $('.ready-meta').textContent=prepared?.detail||'Choose a slide'
 for(const e of all('.ready button'))e.disabled=!prepared
 all('.lyric').forEach((row,i)=>{
  const active=prepared?.library==='Songs'&&prepared.index===i
  row.classList.toggle('active',active)
  row.querySelector('em')?.remove()
  if(active)row.querySelector('header').append(readyFlag.cloneNode(true))
 })
 all('.ad-row').forEach((row,i)=>{row.classList.toggle('range',!!prepared?.range&&i>=prepared.range[0]&&i<=prepared.range[1]);row.classList.toggle('prepared',prepared?.library==='Live'&&prepared.title===passages[i].title)})
}
function prepare(item){prepared=item;drawReady();syncCueMarks()}
function commit(item,mode='live'){
 history.push({liveItem,outMode})
 if(history.length>40)history.shift()
 liveItem=item;outMode=mode;drawOutput();syncCueMarks()
}
function send(){if(prepared){commit(prepared);prepare(null)}}
function step(direction,live){
 const item=live?liveItem:prepared
 if(item?.range&&(item.index+direction<item.range[0]||item.index+direction>item.range[1]))return message('End of the selected passage.')
 const adjacent=item&&(item.group||collections[item.library])?.[item.index+direction]
 if(!adjacent){message(direction>0?'Last slide in this sample.':'First slide in this sample.');return}
 const next=adjacent.theme?{...adjacent,theme:item.theme}:adjacent
 if(item.range){next.range=item.range;next.detail=(item.version||'KJV')+' · '+(next.index-item.range[0]+1)+' of '+(item.range[1]-item.range[0]+1)}
 live?commit(next):prepare(next)
}
function undo(){
 const before=history.pop();if(!before)return message('No live changes to undo.')
 liveItem=before.liveItem;outMode=before.outMode;drawOutput();syncCueMarks()
}
function setMode(mode){commit(liveItem,outMode===mode?'live':mode)}
all('.ad-pick').forEach((el,i)=>el.onclick=()=>prepare(passages[i]))
all('.lyric').forEach((el,i)=>el.onclick=e=>{if(!e.target.closest('button'))prepare(lyrics[i])})
all('.deck-cell').forEach((el,i)=>el.onclick=e=>{if(!e.target.closest('button'))prepare(deck[i])})
$('.video-title .prepare').onclick=()=>prepare(media[all('.asset-tile').indexOf($('.asset-tile.picked'))])
$('.sk-skip button:first-child').onclick=()=>step(-1,true)
$('.sk-skip button:last-child').onclick=()=>step(1,true)
$('.unlive').onclick=undo
$('.sk-cut button:first-child').onclick=()=>setMode('clear')
$('.sk-cut button[title*="Space"]').title='Clear or restore text · Space twice'
$('.sk-cut button[aria-pressed]:nth-of-type(2)').onclick=()=>setMode('black')
$('#back').onclick=()=>step(-1,false)
$('#forth').onclick=()=>step(1,false)
$('#clearReady').onclick=()=>prepare(null)
$('.pick-ready').onclick=()=>prepared&&page(prepared.library)
$('.ready-controls .send').onclick=send
$('.countdown').style.backgroundImage='linear-gradient(#012c226e,#00170f83),url("'+urlFor(plates[2])+'")'
drawOutput();drawReady()
// The schedule follows the displayed source, and the upcoming cue never advances the screen.
function findInPlan(item){
 if(!item)return null
 if(item.cue&&item.cue.isConnected)return item.cue
 const rows=[...plan.children]
 if(item.library==='Live')return rows.find(e=>e.querySelector('b').textContent===item.title||e.querySelector('small').textContent.startsWith(item.title+' ·'))||(item.title.startsWith('Psalm 23:')?initialRows[1]:null)
 return rows.find(e=>e.querySelector('b').textContent===item.title||e.querySelector('small').textContent.startsWith(item.title+' ·'))||null
}
function syncCueMarks(){
 syncRail();const on=findInPlan(liveItem),next=findInPlan(prepared)
 for(const row of plan.children){
   const mark=row===on?'Live':row===next?'Ready':''
   row.dataset.state=mark
   row.querySelector('em').innerHTML=mark?'<i></i>'+mark:''
 }
 refreshPlan()
}
function fromCue(row){
 if(row.sourceItem)return row.sourceItem
 const name=row.querySelector('b').textContent
 const detail=row.querySelector('small').textContent
 const match=Object.values(collections).flat().find(item=>name===item.title||detail.startsWith(item.title+' ·'))
 if(name==='Morning Praise')return lyrics[1]
 if(name==='The Good Shepherd')return {title:chart[0][0],detail:'KJV',library:'Live',words:chart[0][1],theme:darkPrint,index:-1}
 return match
}
plan.addEventListener('click',e=>{
 const row=e.target.closest('.plan-row')
 if(!row||e.target.closest('button'))return
 const match=fromCue(row)
 if(match)prepare({...match,cue:row})
 else message('This item has no slides in the sample.')
})
let anchor=-1
all('.ad-pick').forEach((el,i)=>el.onclick=e=>{
 if(e.shiftKey&&anchor>=0&&anchor!==i){
   const begin=Math.min(anchor,i),end=Math.max(anchor,i)
   const group=passages.slice(begin,end+1)
   prepare({...group[0],range:[begin,end],detail:(group[0].version||'KJV')+' · 1 of '+group.length})
 }else{anchor=i;prepare(passages[i])}
})
document.addEventListener('keydown',e=>{
 if(e.key!=='Enter'||e.shiftKey||e.altKey||e.ctrlKey||e.metaKey||!shade.hidden||current!=='Live')return
 if(e.target.closest('button,select')||e.target.matches('input[type=radio]'))return
 const first=$('.ad-row:not([hidden]) .ad-pick')
 if(first){e.preventDefault();first.click();first.focus()}
})
