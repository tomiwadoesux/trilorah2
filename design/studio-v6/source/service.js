// Service order is an in-memory example. Nothing here opens a display or writes to a service file.
const plan=$('.plan-rows'),initialRows=all('.plan-row'),undoButton=$('.cue-manager footer button:last-child')
let drag=null,undoStack=[]
const clockTime=m=>[Math.floor(m/60)%24,m%60].map(x=>String(x).padStart(2,'0')).join(':')
function refreshPlan(){
  const rows=[...plan.children]
  let m=9*60
  rows.forEach(row=>{
    row.querySelector('time').textContent=clockTime(m)
    m+=parseInt(row.querySelector('span').textContent,10)||0
  })
  const liveIndex=rows.findIndex(row=>row.dataset.state==='Live')
  $('.count').textContent=String(rows.length)
  $('.counter').textContent=liveIndex<0?'Off plan':(liveIndex+1)+' of '+rows.length
  $('.plan-meta span:last-child').textContent=rows.length+' items'
  $('.plan-meta time:last-of-type').textContent=clockTime(m)
  $('.plan-meta .sk-divider').nextSibling.textContent=(m-540)+' min'
  const next=rows[liveIndex+1]
  all('.cuebar>div').forEach((cue,index)=>{
    const row=index?next:rows[liveIndex]
    cue.querySelector('time').textContent=row?row.querySelector('time').textContent:'—'
    cue.querySelector('strong').textContent=row?row.querySelector('b').textContent:!index?liveItem.title:'End of service'
    if(row)cue.querySelector('svg').replaceWith(row.querySelectorAll('svg')[1].cloneNode(true))
    cue.querySelector('svg').style.visibility=row?'':'hidden'
  })
  undoButton.lastChild.textContent=undoStack.at(-1)?.label||'Undo reorder'
}
function snapshot(label){
  undoStack.push({label,rows:[...plan.children]})
}
function undoPlan(){
  const entry=undoStack.pop()
  if(!entry)return
  plan.replaceChildren(...entry.rows)
  refreshPlan()
}
function move(row,other){
  if(!row||!other||row===other)return
  snapshot('Undo reorder')
  if([...plan.children].indexOf(row)<[...plan.children].indexOf(other))other.after(row)
  else other.before(row)
  refreshPlan()
  row.scrollIntoView({block:'nearest'})
}
function bindRow(row){
  row.draggable=true
  row.tabIndex=0
  row.title='Drag to reorder or use Alt + Up / Down'
  row.ondragstart=e=>{drag=row;e.dataTransfer.setData('text/plain',row.querySelector('b').textContent);e.dataTransfer.effectAllowed='move'}
  row.ondragend=()=>{drag=null;all('.drop').forEach(x=>x.classList.remove('drop'))}
  row.ondragover=e=>{if(drag){e.preventDefault();e.dataTransfer.dropEffect='move';if(row!==drag)row.classList.add('drop')}}
  row.ondragleave=e=>{if(!row.contains(e.relatedTarget))row.classList.remove('drop')}
  row.ondrop=e=>{e.preventDefault();row.classList.remove('drop');move(drag,row);drag=null}
  row.onkeydown=e=>{
    if(e.altKey&&(e.key==='ArrowUp'||e.key==='ArrowDown')){
      e.preventDefault();move(row,e.key==='ArrowUp'?row.previousElementSibling:row.nextElementSibling);row.focus()
    }
  }
}
initialRows.forEach(bindRow)
undoButton.onclick=undoPlan
document.addEventListener('keydown',e=>{
  if(current==='Schedule'&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&shade.hidden){e.preventDefault();undoPlan()}
})
function appendCue(template,title,detail,before=null,item=null){
  snapshot('Undo add')
  const row=initialRows[template].cloneNode(true)
  row.dataset.state=''
  row.querySelector('b').textContent=title
  row.querySelector('small').textContent=detail
  row.querySelector('em').textContent=''
  const duration=row.querySelector('span')
  duration.textContent='—'
  duration.title='Unscheduled duration'
  const remove=row.querySelector('button')
  remove.innerHTML='×';remove.title='Remove from schedule';remove.setAttribute('aria-label','Remove '+title+' from schedule')
  remove.onclick=()=>{snapshot('Undo remove');row.remove();refreshPlan()}
  bindRow(row);row.sourceItem=item;plan.insertBefore(row,before);refreshPlan()
  const count=$('.library [data-open=Schedule]')
  if(!matchMedia("(prefers-reduced-motion: reduce)").matches)count.animate([{outline:'1px dotted currentColor',outlineOffset:'-4px'},{outline:'1px solid transparent',outlineOffset:'-4px'}],{duration:750})
  count.title="Added "+title;message(title+" added to Schedule");if(current==="Schedule")row.scrollIntoView({block:"nearest"})
}
all('.sc-queue').forEach(btn=>btn.onclick=()=>appendCue(1,btn.closest('.ad-row').querySelector('.ad-pick').dataset.verse,$('.sk-version select').value))
$('[data-view=Songs] .schedule-song').onclick=()=>appendCue(2,$('[data-view=Songs] .composition h3').textContent,'6 slides')
$('[data-view=Slides] .schedule-song').onclick=()=>appendCue(0,$('[data-view=Slides] .composition h3').textContent,'PPTX · 12 slides')
$('.video-title .schedule-song').onclick=()=>{
  const tile=$('.asset-tile.picked')
  appendCue(4,tile.querySelector('b').textContent,tile.querySelector('.clip-time')?.textContent||'Photo')
}
all('.asset-tile').forEach(tile=>tile.onclick=()=>{
  $('.asset-tile.picked').classList.remove('picked')
  tile.classList.add('picked')
  const clip=tile.querySelector('.clip-time')
  $('.video-title h3').textContent=tile.querySelector('b').textContent
  $('.video-title>span').textContent=clip?'MP4':'Photo'
  $('.video-title>span+span').hidden=!clip
  $('.video-track').hidden=!clip;$('.ruler').hidden=!clip
  if(clip)$('.video-track time:last-of-type').textContent=clip.textContent
})
