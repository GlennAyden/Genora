import {ids,rows,uniqueIndex,validDate,visibleInProject} from './workspace-data-shared.mjs'

// Filter before projecting either area. A derived timeline must not restore
// the original label of a hidden or redacted event.
export function workspaceEvents(input,m){
 const visible=row=>visibleInProject(row,input.id)
 const documents=[...rows(input.docs),...rows(input.content?.documents)]
 const restrictedDocs=new Set(documents.filter(d=>!visible(d)).map(d=>d.id))
 const sharedDocs=new Set(documents.map(d=>d.id).filter(id=>!restrictedDocs.has(id)))
 const owners=new Map()
 const groups=uniqueIndex(input.content?.changePages?.items)
 for(const [id,group] of groups)if(visible(group)){
  for(const key of ids(group.events))owners.set(key,owners.has(key)?null:id)
 }
 const hiddenEvents=new Set(),redacted=new Set()
 const filter=list=>rows(list).flatMap(event=>{
  const {id,changeId}=event
  if(!visible(event)){hiddenEvents.add(id);return []}
  const refs=ids(event.docIds,[event.docId])
  if(!refs.some(k=>restrictedDocs.has(k)))return [event]
  const linked=owners.get(id)&&(!changeId||owners.get(id)===changeId)
  const docIds=refs.filter(k=>sharedDocs.has(k))
  if(!linked&&!docIds.length){hiddenEvents.add(id);return []}
  redacted.add(id)
  return [{id,changeId,at:validDate(event.at),docIds}]
 })
 if(Array.isArray(m.events)){
  const filtered=filter(m.events)
  m.events=filtered.filter(e=>!hiddenEvents.has(e.id))
 }
 const memory=m.content.memory
 if(Array.isArray(memory?.timeline)){
  const timeline=filter(memory.timeline).filter(e=>!hiddenEvents.has(e.id)&&!redacted.has(e.id))
  m.content.memory={...memory,timeline}
 }
 return {groups,events:uniqueIndex(m.events),hiddenEvents,restrictedDocs}
}
