const targets=new Set(['screens','actions','bindings','endpoints','entities','services','modules','implementations','components','documents','jobs'])
export const isTaskTarget=node=>targets.has(node?.type)
const list=value=>Array.isArray(value)?value:[]
const forward=new Set(['actions','screenIds','endpointIds','serviceIds','moduleIds','componentIds',
 'serviceId','entityIds','executionPath.entityId','executionPath.serviceId','executionPath.operationId','docId'])
const reverse=new Set(['featureId','featureIds','screenId','actionId','actionIds'])

// Trace declared ownership from each feature toward its dependencies. Starting
// from a task or an undirected component would let the mapping prove itself
// or leak from a shared service into every other consuming feature.
export function taskTargetScope({nodes,links}){
 const edges=new Map(),cache=new Map()
 function connect(from,to){
  if(!edges.has(from))edges.set(from,new Set())
  edges.get(from).add(to)
 }
 for(const {from,to,field} of links||[]){
  const kind=nodes.get(from)?.type
  if(kind!=='features'&&!targets.has(kind))continue
  if(forward.has(field))connect(from,to)
  if(reverse.has(field))connect(to,from)
 }
 function scope(feature){
  if(cache.has(feature))return cache.get(feature)
  const owner=nodes.get(feature)?.item
  const reached=new Set([feature,...list(owner?.dependsOn)])
  for(const id of reached)for(const related of edges.get(id)||[])reached.add(related)
  cache.set(feature,reached)
  return reached
 }
 return (task,id)=>{
  const target=nodes.get(id)
  if(!isTaskTarget(target))return false
  const goals=list(task.criterionIds)
  const owners=list(task.featureIds).filter(f=>!goals.length||goals.some(ac=>{
   const req=nodes.get(ac)?.item?.requirementId
   return nodes.get(req)?.item?.featureId===f
  }))
  if(!owners.length)return false
  if(target.type==='documents'&&task.docId===id)return true
  if(target.type==='endpoints'&&list(target.item?.criterionIds).some(ac=>goals.includes(ac)))return true
  return owners.some(f=>scope(f).has(id))
 }
}

export function taskClosure(byId,ids){
 const scope=new Set(ids)
 for(const id of scope)for(const dep of list(byId.get(id)?.depends))scope.add(dep)
 return scope
}

// Walk prerequisites only. Other consumers of the same dependency are not owners.
export function scopedFindings(m,inv,{tasks,featureIds,caseIds,related=new Set(),matches=taskTargetScope(inv)}){
 const features=new Set(featureIds),direct=new Set(caseIds),tests=new Set(caseIds)
 const all=new Map(list(m.tasks).map(t=>[t.id,t]))
 const taskIds=taskClosure(all,tasks.map(t=>t.id))
 for(const id of taskIds){
  const t=all.get(id)
  if(!t||t.status==='Cancelled')continue
  direct.add(id)
  for(const f of list(t.featureIds))features.add(f)
  for(const ac of list(t.criterionIds)){
   direct.add(ac)
   const req=inv.nodes.get(ac)?.item?.requirementId
   if(req)direct.add(req)
  }
  for(const target of list(t.relatedIds))direct.add(target)
 }
 for(const id of features){
  direct.add(id)
  for(const dep of list(inv.nodes.get(id)?.item?.dependsOn))features.add(dep)
 }
 const owner={featureIds:[...features]}
 return list(m.content?.findings||m.findings).filter(f=>related.has(f.id)||direct.has(f.targetId)||
  tests.has(f.regressionCaseId)||f.state==='Open'&&f.blocking&&matches(owner,f.targetId))
}
