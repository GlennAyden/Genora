import {routeKey} from './scan-operations.mjs'

// Refer to the existing discovery graph. Recommendations outside the selected
// model remain in the report and can never widen its scope or approve a test.
function collect(map,key,value){
 if(!key||!value)return
 if(!map.has(key))map.set(key,new Set())
 map.get(key).add(value)
}
const unique=items=>[...new Set([...items].filter(Boolean))].sort()
export function completeMetadata(next,scan,links){
 const suggestions=[],conflicts=[],seen=new Set()
 const known=new Map((next.features||[]).map(f=>[f.id,f]))
 const requirements=new Map((next.requirements||[]).map(r=>[r.id,r.featureId]))
 const criteria=new Map((next.criteria||[]).map(c=>[c.id,requirements.get(c.requirementId)]))
 const assignments=new Map(scan.relationships.filter(x=>x.id).map(x=>[x.id,x]))
 const inventory=scan.entityInventory
 const bindings=new Map(),entities=new Map(),components=new Map(),declarations=new Map(),paths=new Map()
 for(const b of next.bindings||[])collect(bindings,b.screenId,b.source)
 for(const item of inventory?.components||[])for(const ref of item.recorded?item.suggestedIds||[]:item.screenIds)collect(components,ref,item.id)
 for(const item of inventory?.entities||[])for(const ref of item.recorded?item.suggestedIds||[]:item.endpointIds)collect(entities,ref,item.id)
 for(const d of scan.declarations)if(d.status==='matched')collect(declarations,d.id,d.source)
 for(const page of scan.screens)collect(paths,routeKey(page.route),page.source)
 const byEndpoint=new Map((next.endpoints||[]).map(e=>[e.id,e]))
 const actions=new Map()
 for(const s of next.screens)for(const a of s.actions||[])if(a.endpointId)collect(actions,s.id,a.endpointId)
 // Array values that disagree are review items, not a union to write back.
 function offer(item,field,value,basis,confidence,copy=false){
  if(!item?.id||value==null||value===''||Array.isArray(value)&&!value.length)return
  const existing=item[field]
  if(existing!=null&&(!Array.isArray(existing)||existing.length)){
   if(Array.isArray(existing)&&Array.isArray(value)&&value.some(k=>!existing.includes(k)))
    conflicts.push({id:item.id,field,basis,alternatives:value})
   return
  }
  const key=JSON.stringify([item.id,field,value])
  if(seen.has(key))return
  seen.add(key)
  const disposition=copy?'stage only':'review'
  suggestions.push({id:item.id,field,value,basis,confidence,disposition})
  if(copy)item[field]=value
 }
 for(const link of links){
  if(link.docId&&link.basis!=='recorded')offer(known.get(link.id),'docId',link.docId,link.basis,
   link.basis==='product record'?'medium':'high',true)
  if(link.candidates?.length)offer(known.get(link.id),'docId',unique(link.candidates),'multiple document matches','low')
 }
 const reverse=new Map()
 for(const e of byEndpoint.values())for(const id of e.actionIds||[])collect(reverse,id,e.id)
 const blocked=new Set(scan.operationConflicts.map(r=>r.endpointId))
 // An action can consume a shared service. A criterion can constrain
 // several operations. Neither is an exclusive ownership declaration.
 const criterionUsers=new Map()
 for(const e of byEndpoint.values())for(const id of e.criterionIds||[])collect(criterionUsers,id,e.id)
 function linkFeatures(item,direct){
  const graph=assignments.get(item.id)
  const ids=unique(direct.filter(id=>known.has(id)))
  const derived=unique((graph?.featureIds||[]).filter(id=>known.has(id)))
  const confirmed=unique((graph?.confirmedFeatureIds||[]).filter(id=>known.has(id)))
  if(blocked.has(item.id))return
  if(item.featureIds?.length){
   // A previously assigned owner outranks a legacy requirement label or a
   // criterion supported by this operation. These links describe usage.
   // Keep evidence of explicit conflicting decisions available for review.
   if(graph?.basis==='recorded'&&graph.featureIds?.length){
    const other=confirmed.filter(id=>!item.featureIds.includes(id))
    if(other.length)conflicts.push({id:item.id,field:'featureIds',basis:'competing decisions',alternatives:unique([...item.featureIds,...other])})
    return
   }
   // A narrower set of references is compatible with a shared owner.
   // Flag only disjoint direct links, never fill over an explicit choice.
   if(ids.length&&!ids.some(id=>item.featureIds.includes(id)))
    conflicts.push({id:item.id,field:'featureIds',basis:'competing references',alternatives:unique([...item.featureIds,...ids])})
   return
  }
  if(ids.length&&derived.length&&derived.some(id=>!ids.includes(id))){
   conflicts.push({id:item.id,field:'featureIds',basis:'competing references',alternatives:unique([...ids,...derived])})
   return
  }
  if(ids.length)offer(item,'featureIds',ids,'recorded references','high',true)
  else if(derived.length)offer(item,'featureIds',derived,graph.basis,
   ['action ID','action'].includes(graph.basis)?'high':'medium',true)
  else if(confirmed.length)offer(item,'featureIds',confirmed,'accepted relationship','high',true)
  else if(graph?.candidateIds?.length)offer(item,'featureIds',unique(graph.candidateIds),graph.basis,'low')
 }
 for(const s of next.screens){
  const endpoints=unique([...(actions.get(s.id)||[]),...(s.actions||[]).flatMap(a=>[...reverse.get(a.id)||[]])])
  const direct=[...s.requirementIds||[],s.requirement].map(id=>requirements.get(id))
  if(!s.featureIds?.length&&!direct.some(id=>known.has(id))){
   const owners=unique(endpoints.filter(id=>!blocked.has(id)).flatMap(id=>byEndpoint.get(id)?.featureIds||[]))
   if(owners.length===1)direct.push(owners[0])
   else if(owners.length>1)offer(s,'featureIds',owners,'shared action consumers','low')
  }
  linkFeatures(s,direct)
  if(!s.source){
   const refs=bindings.get(s.id),hits=refs||s.route&&paths.get(routeKey(s.route))
   if(hits?.size===1)offer(s,'source',[...hits][0],refs?'screen binding':'unique route',refs?'high':'medium',!!refs)
   else if(hits?.size>1)offer(s,'source',unique(hits),'multiple sources','low')
  }
  if(!s.componentIds?.length)offer(s,'componentIds',unique(components.get(s.id)||[]),'rendered components','medium')
 }
 for(const e of byEndpoint.values()){
  const exclusive=(e.criterionIds||[]).filter(id=>criterionUsers.get(id)?.size===1)
  linkFeatures(e,exclusive.map(id=>criteria.get(id)))
  const sources=declarations.get(e.id)
  if(!e.source&&sources?.size===1)offer(e,'source',[...sources][0],'unique method and path','high',true)
  if(!e.entityIds?.length)offer(e,'entityIds',unique(entities.get(e.id)||[]),'reachable data operations','medium')
 }
 return {suggestions,conflicts}
}
