// Imported files normally last one session. The service order only needs
// local copies of files that have actually been scheduled.
export interface ServiceFile {
  key:number
  name:string
  kind:'Photo'|'Video'
  file:Blob
}
function openFiles():Promise<IDBDatabase>{
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('trilorah-studio-files',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('scheduled',{keyPath:'key'})
    request.onerror=()=>reject(request.error)
    request.onblocked=()=>reject(new Error('File library unavailable'))
    request.onsuccess=()=>resolve(request.result)
  })
}
export async function readServiceFiles():Promise<ServiceFile[]>{
  const db=await openFiles()
  try{
    return await new Promise<ServiceFile[]>((resolve,reject)=>{
      const req=db.transaction('scheduled','readonly').objectStore('scheduled').getAll()
      req.onsuccess=()=>resolve(req.result)
      req.onerror=()=>reject(req.error)
    })
  }finally{db.close()}
}
export async function syncServiceFiles(items:ServiceFile[]){
  const db=await openFiles()
  try{
    await new Promise<void>((resolve,reject)=>{
      const tx=db.transaction('scheduled','readwrite')
      tx.oncomplete=()=>resolve()
      tx.onabort=()=>reject(tx.error)
      const store=tx.objectStore('scheduled')
      const request=store.getAllKeys()
      request.onsuccess=()=>{
        const existing=new Set(request.result)
        const wanted=new Set(items.map(x=>x.key))
        for(const id of existing)if(!wanted.has(Number(id)))store.delete(id)
        for(const item of items)if(!existing.has(item.key))store.put(item)
      }
    })
  }finally{db.close()}
}
