import {availability,list,rows,uniqueIndex} from './workspace-data-shared.mjs'
import {fields,label,references} from './workspace-data-knowledge-library.mjs'

const natural=value=>Number.isSafeInteger(value)&&value>=0?value:null
const flag=value=>typeof value==='boolean'?value:null

// This is the catalog before selection. Omit hostnames, query values, source
// paths and excerpts. Keep the exact issue counts used in export preflight.
export function exportData(m,duplicates){
 const mode=label(m.sharing?.mode)
 const source=m.sharing?.documents,known=Array.isArray(source)
 const unique=uniqueIndex(source)
 const items=rows(source)
 let blocked=0,findings=0,partial=items.length!==list(source).length
 const documents=items.map(d=>{
  const row=fields(d,'id title hash packageId')
  const external=flag(d.external)
  const issues=rows(d.issues).map(i=>({category:label(i.category),line:natural(i.line),blocking:flag(i.blocking)}))
  const assets=rows(d.assets).map(a=>({...fields(a,'id kind hash'),width:natural(a.width),height:natural(a.height)}))
  const links=rows(d.links).map(l=>({id:label(l.id),line:natural(l.line),query:flag(l.query)}))
  const incomplete=!row.id||duplicates.has(row.id)||!unique.has(row.id)||external===null||!row.hash||!Array.isArray(d.issues)||
   issues.length!==list(d.issues).length||issues.some(i=>i.blocking===null)
  const blockers=issues.filter(i=>i.blocking).length
  const restricted=incomplete||!!blockers||d.blocked===true||d.allowed===false||mode==='public'
  partial||=incomplete||assets.some(a=>!a.id||!a.hash)||links.some(l=>!l.id)||
   assets.length!==list(d.assets).length||links.length!==list(d.links).length
  findings+=issues.length
  blocked+=blockers||(restricted?1:0)
  return {...row,external,blocked:restricted,issues,assets,links}
 })
 const data={mode,documents,blocked:known?blocked:null,findings:known?findings:null}
 return {state:availability(known?documents:null,partial),data}
}

export function handoffData(documents,memory,registry,exportPlan,duplicates,docState,revision){
 const candidates=new Map(),unavailable=new Set(),excluded=new Set()
 const {decisions,constraints,lessons,conflicts}=memory.data
 const conflictIds=references(conflicts.flatMap(c=>[c.from,c.to]))
 // External documents have separate export and reader IDs. When a sharing
 // catalog exists, never infer a local permission from a missing ID or title.
 const permitted=exportPlan.state==='unavailable'?null:new Set(
  exportPlan.data.documents.filter(row=>!row.blocked&&row.external===false).map(row=>row.id))
 const stamp=label(revision)||registry.data.revision
 const add=(row,kind,version=stamp,url=null)=>{
  const {id,name}=row
  if(!id||duplicates.has(id)||excluded.has(id))return
  const current=candidates.get(id)
  if(!current)candidates.set(id,{id,name:name||id,kind,revision:version,url})
  else if(current.kind!==kind){duplicates.add(id);candidates.delete(id)}
 }
 for(const doc of documents){
  if(doc.external||permitted&&!permitted.has(doc.id))excluded.add(doc.id)
  else add(doc,'documents',doc.revision,doc.url)
 }
 for(const [items,kind] of [[decisions,'decisions'],[constraints,'constraints'],[lessons,'lessons']]){
  for(const item of items)add(item,kind)
 }
 for(const entry of registry.data.entries){
  if(entry.type==='documents'&&!candidates.has(entry.id)){unavailable.add(entry.id);continue}
  add(entry,entry.type)
 }
 for(const link of registry.data.unresolved){
  for(const id of [link.from,link.to])if(id&&!candidates.has(id))unavailable.add(id)
 }
 for(const lesson of lessons){
  if(lesson.missingFinding)unavailable.add(lesson.findingId)
  if(lesson.missingTest)unavailable.add(lesson.regressionCaseId)
 }
 for(const id of conflictIds)if(!candidates.has(id))unavailable.add(id)
 for(const row of decisions){
  for(const id of [row.supersedes,row.replacedBy])if(id&&!candidates.has(id))unavailable.add(id)
 }
 for(const doc of documents)for(const id of doc.referencedBy)if(!candidates.has(id))unavailable.add(id)
 const data={references:[...candidates.values()],duplicateIds:[...duplicates],conflictIds,
  unavailableIds:references([...unavailable],[...excluded])}
 const sources=[docState,memory.state,registry.state]
 const partial=sources.includes('partial')||!!duplicates.size||!!data.unavailableIds.length
 const state=sources.includes('pending')?(candidates.size?'partial':'pending'):
  availability(sources.every(x=>x==='unavailable')?null:data.references,partial)
 return {state,data}
}
