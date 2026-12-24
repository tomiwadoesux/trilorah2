// A click on the reference prepares it. The plus and the drag handle only edit the order.
const refs=$('.refs'),bibleSelect=$('.sk-version select')
let draggedVerse=null,markedRow=null
function syncRail(){
 for(const row of all('.refRow')){
  const isVerse=item=>item?.library==='Live'&&item.title===row.dataset.ref
  if(isVerse(liveItem))row.dataset.state='Live'
  else if(isVerse(prepared))row.dataset.state='Ready'
  else delete row.dataset.state
 }
}
function queueVerse(item,before=null){
 appendCue(1,item.title,item.version||'KJV',before,item)
}
function clearInsertion(){
 markedRow?.classList.remove('insertBefore','insertAfter')
 markedRow=null
}
function fillReferences(){
 const version=bibleSelect.value,group=[]
 refs.replaceChildren()
 psalms[version].forEach((verses,k)=>{
  const chapter='Psalm '+(23+k)
  const heading=document.createElement('div'),edition=document.createElement('small')
  heading.className='refChapter';edition.textContent=version
  heading.append(chapter,edition);refs.append(heading)
  verses.forEach((words,i)=>{
   const title=chapter+':'+(i+1)
   const item={title,words,version,detail:version,index:group.length,library:'Live',theme:darkPrint,group}
   group.push(item)
   const row=document.createElement('div'),name=document.createElement('button')
   row.className='refRow';row.dataset.ref=title;row.draggable=true
   const handle=initialRows[0].querySelector('svg').cloneNode(true)
   row.title='Drag '+title+' into the service order'
   name.className='plain refName';name.textContent=title
   name.title='Prepare '+title+' · '+version
   name.onclick=()=>prepare(item)
   const add=$('.sc-queue').cloneNode(true)
   add.className='refAdd'
   add.title='Add '+title+' to Schedule'
   add.setAttribute('aria-label',add.title)
   add.onclick=()=>queueVerse(item)
   row.ondragstart=e=>{
    draggedVerse=item
    e.dataTransfer.setData('text/plain',title)
    e.dataTransfer.effectAllowed='copy'
   }
   row.ondragend=()=>{draggedVerse=null;clearInsertion()}
   row.append(handle,name,add);refs.append(row)
  })
 })
 // Replace library entries without mutating a staged or live item.
 all('.ad-row').forEach((row,i)=>{
  const item=group[i]
  passages[i]=item
  row.querySelector('.sk-row-text').textContent=item.words
  row.querySelector('.ad-pick').title='Prepare '+item.title+' '+version
  row.querySelector('.sc-queue').onclick=()=>queueVerse(item)
 })
 syncRail()
}
function insertionAt(event){
 const target=event.target.closest('.plan-row')
 if(!target)return null
 const rect=target.getBoundingClientRect()
 return event.clientY<rect.y+rect.height/2?target:target.nextElementSibling
}
plan.addEventListener('dragover',event=>{
 if(!draggedVerse)return
 event.preventDefault();event.stopPropagation()
 event.dataTransfer.dropEffect='copy'
 const before=insertionAt(event)
 clearInsertion()
 markedRow=before||plan.lastElementChild
 markedRow?.classList.add(before?'insertBefore':'insertAfter')
},true)
plan.addEventListener('dragleave',e=>{if(!plan.contains(e.relatedTarget))clearInsertion()})
plan.addEventListener('drop',event=>{
 if(!draggedVerse)return
 event.preventDefault();event.stopPropagation()
 const before=insertionAt(event)
 clearInsertion()
 queueVerse(draggedVerse,before)
 draggedVerse=null
},true)
$('#openFull').onclick=()=>page('Live')
bibleSelect.addEventListener('change',()=>{fillReferences();filter()})
fillReferences()
page(location.hash==='#live'?'Live':'Schedule')
