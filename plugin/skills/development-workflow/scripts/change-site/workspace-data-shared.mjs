import {privacyIssues} from './privacy-text.mjs'
import {progress} from './delivery-model.mjs'
import {caption} from './product-data.mjs'

export const list=value=>Array.isArray(value)?value:[]
export const rows=value=>list(value).filter(row=>row&&typeof row==='object'&&!Array.isArray(row))
export const visibleInProject=(row,projectId)=>!!row&&(!row.projectId||row.projectId===projectId)&&
 row.private!==true&&row.shared!==false&&row.visibility!=='private'&&row.restricted!==true
export const text=value=>typeof value==='string'&&value.trim()?value:null
export const ids=(...lists)=>[...new Set(lists.flatMap(list).filter(text))]
export const name=item=>text(caption(item))
export const validDate=at=>text(at)&&Number.isFinite(Date.parse(at))?at:null
export const count=value=>Array.isArray(value)?value.length:null
export const pending=(m,key)=>!!m.studioDetails?.[key]&&m.content?.[key]==null
export function availability(data,partial=false){
 if(data==null)return 'unavailable'
 if(partial)return 'partial'
 if(Array.isArray(data))return data.length?'ready':'empty'
 if(typeof data==='object')return Object.keys(data).length?'ready':'empty'
 return typeof data==='string'&&!data.trim()?'empty':'ready'
}
// Missing optional sections do not make a project with no such capability incomplete.
export function page(availability,fields){
 const states=Object.values(availability)
 const state=states.includes('partial')?'partial':states.includes('pending')?
  (states.includes('ready')?'partial':'pending'):states.includes('ready')?'ready':states.includes('empty')?'empty':'unavailable'
 return {state,availability,...fields}
}
export function statusOfTasks(tasks,missing=false){
 const counts=progress(list(tasks))
 const percent=counts.total&&!missing&&!counts.unknown?Math.round(counts.done*100/counts.total):null
 return {...counts,percent}
}
export function groupIds(items,keys){
 const groups=new Map()
 for(const item of items){
  if(!text(item.id))continue
  for(const key of keys(item)){
   if(!text(key))continue
   if(!groups.has(key))groups.set(key,[])
   groups.get(key).push(item.id)
  }
 }
 return groups
}
export const pick=(row,fields)=>Object.fromEntries(fields.filter(k=>Object.hasOwn(row,k)).map(k=>[k,row[k]]))
export function reference(item){
 return {id:text(item.id),name:name(item)}
}


// Unknown and ambiguous identities must not be joined to the last row with that ID.
export function uniqueIndex(items){
 const index=new Map(),ambiguous=new Set()
 for(const item of rows(items)){
  const id=text(item.id)
  if(!id||ambiguous.has(id))continue
  if(index.has(id)){index.delete(id);ambiguous.add(id)}
  else index.set(id,item)
 }
 return index
}

// The loader controls the disclosure scope. Do not turn a raw evidence path, a
// machine location or a private URL into a link while assembling UI records.
const privateLocation=/(?:[a-z][a-z\d+.-]*:\/\/|(?:^|[\s("'=])(?:[a-z]:[\\/]|[\\/]{2}|~[\\/]|\/(?:home|users|root|var|etc|private|tmp|opt|mnt|volumes|usr|srv|data|windows|appdata)[\\/])|(?:^|[\\/])\.\.(?:[\\/]|$))/i
const sensitive=/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]|(?:^|[\s?&;,])(?:[a-z0-9_-]*(?:password|secret|token|api[_-]?key|private[_-]?key|credential|connection[_-]?string|database[_-]?url))\s*[:=]\s*\S|(?:^|\s)(?:data|javascript|vbscript|file|mailto):/i
export function safeText(value){
 return text(value)&&!privateLocation.test(value)&&!sensitive.test(value)&&!privacyIssues(value).length?value:null
}
export function safeHref(value){
 if(!text(value)||!/^(?:[a-z0-9_-]+\.html(?:[?#]|$)|[?#]|assets\/[\w-]+\.(?:png|webp|jpe?g|txt|pdf)$)/i.test(value))return null
 if(/[\s\\\u0000-\u001f]/.test(value))return null
 try{
  const decoded=decodeURIComponent(value)
  return safeText(decoded)&&!/[\\\r\n]/.test(decoded)?value:null
 }catch{return null}
}
