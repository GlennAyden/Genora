import {strictJSON} from './strict-json.mjs'
import {browserReview,initialReview,reviewData,saveReview,storageKey} from './review-state.mjs'
import {changeNote} from './review-filters.mjs'

const same=(a,b)=>a===b||!!a&&!!b&&a.state===b.state&&a.note===b.note&&a.revision===b.revision
function assign(target,id,item){
 if(item)target[id]=item
 else delete target[id]
}
export function differences(before,after){
 const ids=new Set([...Object.keys(before),...Object.keys(after)])
 const delta={added:0,changed:0,removed:0}
 for(const id of ids)if(!same(before[id],after[id]))delta[!before[id]?'added':!after[id]?'removed':'changed']++
 return delta
}

// A single schema-1 envelope remains the durable record. Keep unresolved edits in
// memory across Studio navigation. Each writer rereads the envelope inside the lock.
const sessions=new WeakMap()
const uniqueId=()=>globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random()
export function reviewSession(model,lookup){
 if(sessions.has(model))return sessions.get(model)
 const {id:project,revision}=model
 const key=storageKey(project,revision)
 const wrap=checks=>({schema:1,project,revision,checks})
 let init=initialReview(model,lookup)
 let damaged=init.damaged,backupKey=null
 let base=init.checks,checks=base,conflicts={},failed=false,writing=false,preview=null
 let message='',focused='',refresh=false
 const dirty=new Set(),listeners=new Set()
 let own=null,observed=null
 const snapshot=()=>({notice:init.notice,recovery:init.recovery,damaged,checks,conflicts,failed,writing,message,preview})
 function notify(text){
  if(text!==undefined)message=text
  const value=snapshot()
  for(const fn of listeners)fn(value)
 }
 function inspect(stored){
  if(stored===null)return {remote:initialReview(model,lookup).checks}
  const raw=strictJSON(stored)
  return {raw,remote:browserReview(raw,model,lookup)}
 }
 function read(){
  const stored=localStorage.getItem(key)
  let value
  try{value=inspect(stored)}catch(error){damaged=true;throw error}
  const {remote,raw}=value
  if(damaged){damaged=false;init=initialReview(model,lookup)}
  const stamp=raw?.commit
  observed=typeof stamp?.id==='string'&&Array.isArray(stamp.edits)?stamp:null
  // Two renderers may read the same parent before localStorage propagates.
  // Replay only IDs from our sibling write that the other tab did not edit.
  // A sequential replacement (including an import) must never resurrect data.
  if(own&&observed&&own.id!==observed.id&&own.parent===observed.parent){
   base={...base}
   const other=new Set(observed.edits)
   for(const id of own.edits){
    if(same(base[id],remote[id]))continue
    if(other.has(id)){
     if(!same(checks[id],remote[id]))conflicts={...conflicts,[id]:remote[id]??null}
     continue
    }
    dirty.add(id)
    assign(base,id,remote[id])
   }
  }
  if(own?.id!==observed?.id)own=null
  return remote
 }
 function reconcile(remote){
  const merged={...remote},pending={}
  for(const id of new Set([...dirty,...Object.keys(conflicts),focused])){
   if(!id||same(remote[id],checks[id]))continue
   if(!same(remote[id],base[id])||Object.hasOwn(conflicts,id))pending[id]=remote[id]??null
   if(dirty.has(id)||Object.hasOwn(pending,id))assign(merged,id,checks[id])
  }
  checks=merged
  conflicts=pending
  base=remote
 }
 function sync(){
  if(writing){refresh=true;return}
  if(failed)return
  try{
   const wasDamaged=damaged,remote=read()
   if(wasDamaged||dirty.size||Object.values(differences(base,remote)).some(Boolean)){
    reconcile(remote)
    notify('Draft updated in another tab.')
    if(dirty.size)flush()
   }
  }catch{notify('Unable to read the shared draft. Export your copy before leaving.')}
 }
 const onStorage=e=>{if(e.key===key||e.key===null)sync()}
 function subscribe(fn){
  listeners.add(fn)
  window.addEventListener('storage',onStorage)
  window.addEventListener('pageshow',sync)
  sync()
  fn(snapshot())
  return ()=>{
   listeners.delete(fn)
   window.removeEventListener('storage',onStorage)
   window.removeEventListener('pageshow',sync)
   focused=''
  }
 }
 function commit(){
  const remote=read()
  reconcile(remote)
  const next={...remote}
  let changed=false
  for(const id of dirty)if(!Object.hasOwn(conflicts,id)){
   assign(next,id,checks[id])
   changed=true
  }
  if(changed){
   // Storage-only metadata, never copied into portable schema-1 exports.
   const stamp={id:uniqueId(),
    parent:observed?.id??null,edits:[...dirty].filter(id=>!Object.hasOwn(conflicts,id))}
   const {indexed}=saveReview({...wrap(next),commit:stamp})
   own=stamp
   if(!globalThis.navigator?.locks?.request&&Object.values(differences(next,read())).some(Boolean))throw Error('Storage changed')
   if(!indexed)throw Error('Could not update latest pointer')
  }
  base=next
  dirty.clear()
  failed=false
 }
 function restore({original,before,incoming}){
  const next=reviewData(wrap(incoming),model,lookup)
  function guard(){
   if(before!==checks||localStorage.getItem(key)!==original)throw Error('Storage changed')
  }
  guard()
  // An isolated namespace keeps an unreadable copy out of draft discovery.
  // Reuse a verified backup on retry when only the replacement hit quota.
  if(!backupKey||localStorage.getItem(backupKey)!==original){
   backupKey='gw-review-backup:'+project+':'+revision+':'+uniqueId()
   if(localStorage.getItem(backupKey)!==null)throw Error('Backup key in use')
   localStorage.setItem(backupKey,original)
   if(localStorage.getItem(backupKey)!==original)throw Error('Backup unavailable')
  }
  guard()
  const stamp={id:uniqueId(),parent:null,edits:[...new Set([...Object.keys(before),...Object.keys(next)])]}
  const {text,indexed}=saveReview({...wrap(next),commit:stamp})
  const reloaded=initialReview(model,lookup)
  if(localStorage.getItem(key)!==text||reloaded.damaged||Object.values(differences(next,reloaded.checks)).some(Boolean))throw Error('Storage changed')
  init=reloaded
  own=stamp
  damaged=false
  base=checks=reloaded.checks
  dirty.clear()
  failed=false
  return indexed?'Draft restored. The damaged copy is backed up in this browser.':'Draft restored. Could not update the latest revision shortcut. Check browser storage space.'
 }
 async function flush(repair){
  if(writing)return
  writing=true
  notify('Saving…')
  let saved=false,result
  const write=()=>{result=repair?restore(repair):commit()}
  try{
   // A Web Lock serializes writers, but a previous tab's storage event may
   // still be queued in this renderer. Let that queue drain before reading,
   // and keep the lock until our own write has crossed a task boundary.
   if(globalThis.navigator?.locks?.request)await navigator.locks.request(key,async()=>{
    await new Promise(done=>setTimeout(done,0))
    write()
    await new Promise(done=>setTimeout(done,0))
   })
   else write()
   saved=true
  }catch(error){
   failed=true
   if(repair)result=error.message==='Storage changed'?'The draft changed or could not be verified. Export this copy and reload before comparing again.':
    'Recovery failed. Check browser storage space and permissions, then compare again. Export your draft before leaving.'
   else if(error.name==='QuotaExceededError')result='Browser storage is full. Export the JSON before leaving this page.'
  }
  writing=false
  notify(result||(failed?'Could not save. Export the JSON before leaving this page.':'Draft saved in this browser'))
  if(saved&&dirty.size)return flush()
  if(refresh){refresh=false;sync()}
 }
 function edit(id,patch){
  const item=changeNote(checks[id],patch,revision)
  if(!item)return false
  checks={...checks,[id]:item}
  dirty.add(id)
  if(writing)notify()
  else flush()
  return true
 }
 function resolve(id,mine){
  if(writing||!Object.hasOwn(conflicts,id))return
  if(!mine){
   checks={...checks}
   assign(checks,id,conflicts[id])
  }
  conflicts={...conflicts}
  delete conflicts[id]
  focused=''
  dirty.add(id)
  flush()
 }
 function compare(incoming,source,currentOnly=false){
  let original=null
  try{
   const stored=localStorage.getItem(key)
   try{inspect(stored)}catch{original=stored;damaged=true}
  }catch{/* Storage may be inaccessible. A normal import can still be exported. */}
  if(currentOnly&&original===null){
   notify('The draft changed or could not be read. Export this copy and reload before comparing again.')
   return
  }
  preview={incoming,before:checks,delta:differences(checks,incoming),source,original}
  notify()
 }
 async function prepare(file){
  if(!file)return
  preview=null
  message=''
  try{
   const incoming=reviewData(strictJSON((await file.text()).replace(/^\uFEFF/,'')),model,lookup)
   compare(incoming)
  }catch(e){
   const reason=e instanceof SyntaxError?'Invalid JSON.':e.message
   notify('Import rejected. '+reason+' Your draft is unchanged. Choose Import JSON again and select a Review export for this project.')
  }
 }
 function confirm(){
  if(!preview||writing||Object.keys(conflicts).length)return
  const {before,incoming,original}=preview
  preview=null
  if(Object.values(differences(before,checks)).some(Boolean)){
   notify('The draft changed during preview. Reopen the file to compare again.')
   return
  }
  focused=''
  if(original!==null)return flush({before,incoming,original})
  for(const id of new Set([...Object.keys(incoming),...Object.keys(checks)]))dirty.add(id)
  checks=incoming
  flush()
 }
 function download(){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(wrap(checks),null,2)],{type:'application/json'}))
  a.download='review.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }
 const session={recover:item=>{if(init.recovery.includes(item))compare(item.checks,item)},snapshot,subscribe,edit,resolve,prepare,confirm,download,flush:()=>flush(),
  restoreCurrent:()=>{if(damaged&&!writing)compare(checks,null,true)},
  focus:id=>{focused=id},cancel:()=>{preview=null;notify()}}
 sessions.set(model,session)
 return session
}
