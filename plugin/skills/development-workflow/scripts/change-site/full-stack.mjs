const targets={entityId:'entities',serviceId:'services',operationId:'endpoints'}
const actions={query:['create','read','update','delete'],transaction:['begin','commit','rollback'],event:['publish','consume']}
export function indexSteps(operation,nodes,links,warnings){
 const {id,executionPath:steps}=operation
 if(!steps?.length)return
 if(steps.length>256)throw Error(id+' · executionPath exceeds the 256 step limit')
 const seen=new Set([operation.serviceId,...operation.entityIds||[]])
 let open=false
 for(const step of steps){
  if(step.action&&!actions[step.kind]?.includes(step.action))throw Error(id+' · incompatible action for '+step.kind)
  for(const [key,kind] of Object.entries(targets)){
   const target=step[key]
   if(!target)continue
   if(nodes.get(target)?.type!==kind)throw Error(id+' · invalid '+key+' '+target)
   if(!seen.has(target)){links.push({from:id,to:target,field:'executionPath.'+key});seen.add(target)}
  }
  if(step.kind==='query'&&(!step.action||!step.entityId))warnings.push(id+' · incomplete data operation')
  if(step.kind==='transform'&&(!step.from||!step.to))warnings.push(id+' · incomplete data lineage')
  if(step.kind==='transaction'){
   if(!step.action||step.action==='begin'&&open||step.action!=='begin'&&!open)warnings.push(id+' · check transaction boundary')
   open=step.action==='begin'
  }
 }
 if(open)warnings.push(id+' · transaction outcome not documented')
}

// Walk the operation links in one direction at a time. Shared consumers
// and table siblings are context, not evidence of a call between them.
export function stackTrace(m,inv,id){
 const records=new Map(inv.entries.map(r=>[r.id,r]))
 const sources=new Map(['screens','bindings','services','entities','implementations','endpoints'].flatMap(k=>
  (m[k]||[]).map(x=>[x.id,x])))
 if(!records.has(id))throw Error('Unknown project record ID')
 const selected=new Set([id]),edges=[],operations=new Map(),ids=new Set(),limits=new Set()
 const outgoing=new Map(),incoming=new Map(),graph=new Map()
 const connect=(map,from,to)=>{if(!map.has(from))map.set(from,new Set());map.get(from).add(to)}
 for(const op of m.endpoints||[])operations.set(op.id,op)
 const allowed=new Set(['actions','actionIds','featureId','featureIds','serviceId','serviceIds','entityIds','screenId','screenIds','endpointId','endpointIds','actionId','targetId','relatedIds','criterionIds','requirementId','evidenceIds','foreignKey','caseId','regressionCaseId','executionPath.entityId','executionPath.serviceId','executionPath.operationId'])
 for(const edge of inv.links){
  const {from,to,field}=edge
  if(!allowed.has(field))continue
  connect(graph,from,to);connect(graph,to,from)
  if(field==='executionPath.operationId'){connect(outgoing,from,to);connect(incoming,to,from)}
 }
 function add(k){
  if(selected.size>=1200){limits.add('Record limit reached.');return}
  if(records.has(k))selected.add(k)
  if(operations.has(k))ids.add(k)
 }
 add(id)
 for(const ref of graph.get(id)||[])add(ref)
 for(const key of [...selected]){
  if(!['actions','bindings','cases','implementations','criteria'].includes(records.get(key)?.type))continue
  for(const n of graph.get(key)||[])add(n)
 }
 const seeds=[...ids]
 for(const map of [outgoing,incoming]){
  const queue=[...seeds],seen=new Set(queue)
  for(let i=0;i<queue.length&&i<1200;i++)for(const next of map.get(queue[i])||[]){
   if(seen.has(next))continue
   seen.add(next);add(next);queue.push(next)
  }
 }
 for(const op of [...ids])for(const ref of graph.get(op)||[]){
  if(!operations.has(ref))add(ref)
 }
 for(const key of [...selected]){
  const type=records.get(key)?.type
  for(const ref of graph.get(key)||[]){
   const related=records.get(ref)?.type
   if(type==='actions'&&['screens','bindings'].includes(related)||type==='entities'&&related==='entities'||
     ['runs','cases','evidence','findings'].includes(related))add(ref)
  }
 }
 for(const edge of inv.links)if(selected.has(edge.from)&&selected.has(edge.to)&&allowed.has(edge.field)){
  if(edges.length===4800){limits.add('Edge limit reached.');break}
  edges.push({from:edge.from,to:edge.to,field:edge.field})
 }
 return {id,scope:'Documented relationships. Ordered steps reflect the author’s model. No runtime execution.',nodes:[...selected].map(key=>{
  const {type,name,code,codeFiles}=records.get(key)
  const item=sources.get(key)
  const source=code||item?.source
  return {id:key,type,name,...(source?{source}:{}),...(codeFiles?.length?{codeFiles}:{}),
   ...(item?.handler?{handler:item.handler}:{}),...(item?.route?{route:item.route}:{})}
 }),edges,operations:[...ids].map(k=>{
  const op=operations.get(k)
  return {id:k,kind:op.kind,method:op.method,path:op.path,handler:op.handler,source:op.source,
   ...(op.trigger?{trigger:op.trigger}:{}),...(op.operation?{operation:op.operation}:{}),steps:Array.isArray(op.executionPath)?op.executionPath:[]}
 }),limits:[...limits]}
}
