import {memory as deriveMemory} from './memory.mjs'
import {availability,ids,list,page,pending,rows,uniqueIndex} from './workspace-data-shared.mjs'
import {fields,label,libraryData,relativePath,references} from './workspace-data-knowledge-library.mjs'
import {exportData,handoffData} from './workspace-data-knowledge-sharing.mjs'

function registryData(m,architecture,quality,duplicates){
 const source=m.content.registry
 const {revision,previous}=fields(source,'revision previous')
 const stale=!!(revision&&m.content.revision&&revision!==m.content.revision)
 const entries=[],links=[],unresolved=[],issues=[]
 const data={entries,links,unresolved,issues,revision,previous,stale}
 if(!source)return {state:pending(m,'registry')?'pending':'unavailable',data}
 if(stale){
  issues.push({id:null,message:'Registry revision differs from project snapshot',level:'review'})
  return {state:'partial',data}
 }
 const integrity=quality.health.groups.find(g=>g.name==='Integrity')
 for(const item of integrity?.items||[])issues.push(fields(item,'id message level'))
 const seen=new Set(issues.map(x=>x.message))
 for(const message of references(quality.integrity.issues))if(!seen.has(message))issues.push({id:null,message,level:'review'})
 const valid=uniqueIndex(source.entries)
 for(const row of rows(source.entries)){
  const id=label(row.id)
  if(!id||duplicates.has(id)||!valid.has(id)){
   if(id)duplicates.add(id)
   valid.delete(row.id)
   issues.push({id,message:id?'Duplicate ID':'Missing ID',level:'issue'})
   continue
  }
  const name=row.type==='code'?relativePath(row.name):label(row.name)
  const path=m.sharing?.mode==='public'?null:relativePath(row.source)
  entries.push({id,name:name||id,source:path,...fields(row,'type platformId')})
 }
 for(const sourceLink of rows(source.links)){
  const link=fields(sourceLink,'from to field')
  if(valid.has(link.from)&&valid.has(link.to))links.push(link)
  else unresolved.push({...link,reason:duplicates.has(link.from)||duplicates.has(link.to)?'ambiguous':'missing'})
 }
 const incomplete=architecture.availability.registry==='partial'||entries.length!==list(source.entries).length||
  links.length!==list(source.links).length||entries.some(e=>!e.type)
 return {state:availability(entries,incomplete),data}
}

function memoryData(m,product,quality,duplicates){
 const records=[...product.decisions,...product.constraints,...rows(m.lessons)]
 const unique=uniqueIndex(records)
 const waiting=pending(m,'memory')
 // Reuse the official timeline and replacement rules for legacy snapshots.
 // Structured values are used only by the selector, never projected.
 const source=m.content.memory??(waiting?{}:deriveMemory({
  decisions:product.decisions.filter(d=>!duplicates.has(d.id)&&d.id),
  constraints:product.constraints.filter(d=>!duplicates.has(d.id)&&d.id),events:m.events
 }))
 const issues=rows(source.conflicts)
 const conflicts=issues.map(c=>({
  ...fields(c,'from to kind'),reason:c.kind==='values'?'Conflicting values require review':label(c.reason)
 }))
 const timeline=rows(source.timeline).map(event=>fields(event,'id name at status reason'))
 const decisions=product.decisions.map(d=>{
  const replacedBy=d.id&&source.replacements&&Object.hasOwn(source.replacements,d.id)?label(source.replacements[d.id]):null
  return {...fields(d,'id name status rationale reason at supersedes docId context considerations impact consequences'),
   affectedIds:references(d.affectedIds),replacedBy:duplicates.has(d.id)||duplicates.has(replacedBy)?null:replacedBy,
   history:rows(d.history).map(h=>fields(h,'at status reason'))}
 })
 const alternatives=product.decisions.flatMap(d=>rows(d.alternatives).map(a=>({
  decisionId:label(d.id),...fields(a,'id name reason context')
 })))
 const constraints=product.constraints.map(c=>({...fields(c,'id name kind status reason docId text'),affectedIds:references(c.affectedIds)}))
 const findings=uniqueIndex(quality.findings),cases=uniqueIndex(quality.cases)
 const lessons=rows(m.lessons).map(l=>{
  const finding=findings.get(l.findingId)
  const regressionCaseId=label(finding?.regressionCaseId)
  return {...fields(l,'id name findingId rootCause lesson docId'),regressionCaseId,fix:label(finding?.fix),
   evidenceIds:references(finding?.evidenceIds),missingFinding:!finding,missingTest:!!regressionCaseId&&!cases.has(regressionCaseId)}
 })
 const data={decisions,constraints,lessons,timeline,conflicts,alternatives}
 const known=[m.decisions,m.constraints,m.lessons,m.events].some(Array.isArray)||!!m.content.memory
 const partial=records.some(r=>!label(r.id)||duplicates.has(r.id))||lessons.some(l=>l.missingFinding||l.missingTest)||
  decisions.some(d=>d.supersedes&&!unique.has(d.supersedes)||d.replacedBy&&!unique.has(d.replacedBy))||
  conflicts.some(c=>!unique.has(c.from)||!unique.has(c.to))
 const items=Object.values(data).flat()
 const state=waiting&&!items.length?'pending':availability(known?items:null,partial||waiting)
 return {state,data}
}

export function knowledgeData(m,context,product,architecture,quality){
 const duplicates=new Set(ids(architecture.duplicateIds).filter(label))
 // The same document can appear in three projections. A different kind with
 // the same ID is ambiguous even if each individual collection is unique.
 const owners=new Map()
 function owner(id,kind){
  if(!label(id)||!label(kind))return
  if(owners.has(id)&&owners.get(id)!==kind)duplicates.add(id)
  else owners.set(id,kind)
 }
 for(const [kind,items] of [['documents',m.docs],['documents',m.content.documents],
  ['decisions',product.decisions],['constraints',product.constraints],['lessons',m.lessons]]){
  // Resolve duplicates before registry links and document URLs are joined.
  // Repetition across the published and inventory projections is expected.
  const seen=new Set()
  for(const row of rows(items)){
   owner(row.id,kind)
   if(seen.has(row.id)&&label(row.id))duplicates.add(row.id)
   seen.add(row.id)
  }
 }
 const registryRevision=m.content.registry?.revision
 if(!registryRevision||!m.content.revision||registryRevision===m.content.revision){
  for(const row of rows(m.content.registry?.entries))owner(row.id,row.type)
 }
 const memory=memoryData(m,product,quality,duplicates)
 const registry=registryData(m,architecture,quality,duplicates)
 const {state,index,documents,collections,domains}=libraryData(m,context,registry.data,quality,duplicates)
 const exportPlan=exportData(m,duplicates)
 const handoff=handoffData(documents,memory,registry,exportPlan,duplicates,state,m.content.revision)
 return page({documents:state,index,memory:memory.state,registry:registry.state,exportPlan:exportPlan.state,handoff:handoff.state},
  {documents,collections,domains,memory:memory.data,registry:registry.data,exportPlan:exportPlan.data,handoff:handoff.data})
}
