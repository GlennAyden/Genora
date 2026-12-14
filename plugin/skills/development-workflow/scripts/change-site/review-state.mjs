import {strictJSON} from './strict-json.mjs'
// The envelope revision describes the export. Each item keeps the revision actually checked.
export const statuses=['Belum diperiksa','Sedang ditinjau','Lulus','Perlu perbaikan','Tidak berlaku']
export const pendingReview='Perlu ditinjau ulang'
const prefix='gw-review:'
const pointer=id=>prefix+id+':latest'
export const storageKey=(id,revision)=>prefix+id+':'+revision

export function reviewState(check,revision){
 if(!check)return statuses[0]
 if(check.revision!==revision&&check.state!==statuses[0])return pendingReview
 return check.state
}
export function reviewData(raw,m,lookup){
 if(!raw||raw.schema!==1||!raw.project||![m.id,m.legacyId].includes(raw.project)||
   !raw.checks||Array.isArray(raw.checks)||typeof raw.checks!=='object')throw Error('Incompatible format or project')
 const checks={}
 for(const [id,v] of Object.entries(raw.checks)){
  if(!lookup.has(id)||!v||!statuses.includes(v.state)||typeof v.note!=='string'||
     (statuses.indexOf(v.state)>=2&&!v.note.trim()))throw Error('Check status or evidence for '+id)
  const revision=v.revision??raw.revision??'tidak diketahui'
  if(typeof revision!=='string'||!revision.trim())throw Error('Invalid revision for '+id)
  checks[id]={state:v.state,note:v.note,revision}
 }
 return checks
}
const projectIds=m=>[...new Set([m.id,m.legacyId].filter(Boolean))]
// Browser keys are scoped more narrowly than portable exports.
export function browserReview(raw,m,lookup,owner=m.id,revision=m.revision){
 if(raw?.project!==owner||raw.revision&&raw.revision!==revision)throw Error('Unexpected draft identity')
 return reviewData(raw,m,lookup)
}
export function observeReview(m,refresh){
 const prefixes=projectIds(m).map(id=>prefix+id+':')
 function changed({key}){
  if(key===null||prefixes.some(p=>key.startsWith(p)))refresh()
 }
 function visible(){if(!document.hidden)refresh()}
 window.addEventListener('storage',changed)
 window.addEventListener('pageshow',refresh)
 window.addEventListener('focus',visible)
 document.addEventListener('visibilitychange',visible)
 refresh()
 return ()=>{
  window.removeEventListener('storage',changed)
  window.removeEventListener('pageshow',refresh)
  window.removeEventListener('focus',visible)
  document.removeEventListener('visibilitychange',visible)
 }
}
export function initialReview(m,lookup,{browser=true}={}){
 const revision=m.version??m.revision
 const issues=new Set(),options=[]
 let damaged=false
 if(m.warning)issues.add(m.warning)
 function candidate(source,value,owner,rev){
  try{
   const raw=owner?strictJSON(value):value
   const checks=owner?browserReview(raw,m,lookup,owner,rev):reviewData(raw,m,lookup)
   const stamp=raw.savedAt||raw.updatedAt
   const at=typeof stamp==='string'&&Number.isFinite(Date.parse(stamp))?new Date(stamp).toISOString():null
   const location=raw.project===m.legacyId
   const current=raw.project===m.id&&raw.revision===revision
   options.push({source,checks,at,location,current,revision:raw.revision||'unknown'})
  }catch{
   if(owner===m.id&&rev===revision)damaged=true
   issues.add('A saved review could not be verified. It was left unchanged.')
  }
 }
 if(m.saved)candidate('review.json',m.saved)
 if(browser)try{
  const ids=projectIds(m)
  const names=Object.keys(localStorage)
  for(const id of ids){
   const start=prefix+id+':'
   const revisions=new Set([revision,m.legacyRevision,localStorage.getItem(pointer(id))])
   for(const name of names)if(name.startsWith(start)&&/^[a-f0-9]{16}$/.test(name.slice(start.length)))revisions.add(name.slice(start.length))
   for(const rev of revisions)if(rev){
    const text=localStorage.getItem(storageKey(id,rev))
    if(text!==null)candidate('Browser',text,id,rev)
   }
  }
 }catch{issues.add('Could not read the local draft.')}
 // Never combine candidates. A saved current draft stays editable across reloads.
 const active=options.find(x=>x.source==='Browser'&&x.current)||
  options.find(x=>x.source==='review.json'&&(x.current||!x.location))||
  (options.length===1&&!options[0].location?options[0]:null)
 const checks=active?.checks||{}
 const stale=Object.values(checks).filter(x=>reviewState(x,revision)===pendingReview).length
 const recovery=damaged||options.length>1||options.some(x=>x.location||!x.current)?options:[]
 if(recovery.length)for(const x of recovery)x.active=x===active
 const notice=[...issues].join(' ')
 const warning=[notice,!active&&recovery.length?'Choose a saved draft in Review.':'',stale?stale===1?'1 note from an earlier revision needs review.':stale+' notes from an earlier revision need review.':''].filter(Boolean).join(' ')
 return {checks,warning,notice,stale,recovery,damaged}
}
export function saveReview(envelope){
 const {project,revision}=envelope
 const text=JSON.stringify({...envelope,savedAt:new Date().toISOString()})
 localStorage.setItem(storageKey(project,revision),text)
 // The latest pointer is a discovery hint. The active key is read directly.
 try{localStorage.setItem(pointer(project),revision)}
 catch{return {text,indexed:false}}
 return {text,indexed:true}
}

export function reviewStats(reviewModel,{checks:loaded,warning,stale}){
 const {groups,revision}=reviewModel
 const results=groups.map(ids=>{
 const checks=ids.map(id=>loaded[id]).filter(x=>x&&x.state!=='Belum diperiksa').map(x=>reviewState(x,revision))
 const passed=checks.filter(x=>x==='Lulus').length
 const total=ids.length-checks.filter(x=>x==='Tidak berlaku').length
 return {passed,total,inReview:checks.filter(x=>x==='Sedang ditinjau').length,unchecked:ids.length-checks.length,checked:checks.length,stale:checks.filter(x=>x===pendingReview).length,issues:checks.filter(x=>x==='Perlu perbaikan')}
 })
 return {results,warning,domainWarning:reviewModel.warning||(stale?null:warning)}
}
