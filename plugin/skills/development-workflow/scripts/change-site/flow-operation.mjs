import {routeKey} from './scan-operations.mjs'

// A shared implementation has one syntax symbol but can have different
// reachable effects per operation. Keep its operation-specific contexts
// separate rather than joining every caller to the union of its queries.
export function operationEvidence(scan,facts,{nodes,add,edge,identity,ref,by,one,pathOf,at,tableFor,extraSteps}){
 const functions=new Map((scan.callGraph?.functions||[]).map(x=>[x.path+'#'+x.symbol,x]))
 const paths=new Map((scan.backend?.operations||[]).map(x=>[x.id,x]))
 const registrationKey=(file,method,route)=>ref(file,method,routeKey(route))
 const registrations=by(facts.handlers||[],r=>registrationKey(r.path,r.method,r.route))
 const outcomes=by((scan.contracts?.http||[]).filter(r=>r.role==='handler'&&r.helperPath),r=>r.operationId)
 const storage=by((scan.contracts?.storage||[]).filter(q=>q.operationId&&q.entityId&&q.confidence!=='recorded'),
  q=>ref(q.operationId,at(q.path,q.line),q.action))
 function registration(file,method,route){
  return one(registrations.get(registrationKey(file,method,route)))
 }
 // An AST can resolve the route and still stop at a wrapper callback.
 // Read only this handler's existing execution edges. Never cross into a
 // second invocation, a table consumer or a documentation-only link.
 function complete(direct,edges,limits){
  if(!direct.length)return
  const local=by([...edges.values()].filter(e=>['query','branch','callback','call'].includes(e.kind)),e=>e.from)
  const shared=by(direct,d=>d.handler)
  let budget=40000
  for(const {op,id,trace,registration,handler} of direct){
   if(shared.get(handler).length!==1)continue
   const visited=new Set([handler]),known=new Set()
   for(const key of visited){
    for(const e of local.get(key)||[]){
     if(--budget<0){limits.add('Direct handler comparison limit reached.');return}
     if(visited.has(e.to))continue
     visited.add(e.to)
     const node=nodes.get(e.to)
     if(node?.kind==='query')known.add(ref(node.source,node.label))
    }
   }
   attach(op,id,trace,registration,{handler,known})
  }
 }
 function attach(op,id,trace,registration,existing){
  const path=paths.get(op.id),extra=extraSteps?.get(op.id)
  const steps=extra&&path?path.steps.concat(extra):path?.steps||[]
  const entry=steps.find(s=>s.kind==='handler'&&s.to===trace?.entry)
  if(!entry||!pathOf(entry.source))return false
  const conditional=registration?.confidence==='candidate'||trace.entryVia==='middleware'
  const level=conditional?'candidate':'observed'
  const parts=new Map(),root=trace.entry
  const label=key=>key.slice(key.lastIndexOf('#')+1)
  // Retain paths leading to a data operation. For handlers without queries,
  // keep the direct calls as evidence without claiming a storage effect.
  const calls=steps.filter(s=>s.kind==='service'&&s.from&&s.to)
  const target=q=>q.from===q.entity?q.to:q.from
  const queries=steps.filter(s=>s.kind==='query'&&s.entity&&target(s)&&
   !existing?.known.has(ref(s.source,s.label.replace(/^Conditional /,''))))
  if(existing){
   if(!queries.length)return false
   parts.set(root,existing.handler)
   if(op.kind==='job')nodes.get(id).detail='Scheduled job · Confirm which effects apply to this feature'
  }
  const needed=new Set(queries.map(target))
  const parents=by(calls,c=>c.to)
  for(const child of needed)for(const c of parents.get(child)||[])needed.add(c.from)
  const relevant=queries.length?calls.filter(c=>needed.has(c.to)):calls.filter(c=>c.from===root)
  function symbol(key){
   if(parts.has(key))return parts.get(key)
   const fn=functions.get(key)
   if(!fn||!pathOf(fn.path))return
   const initial=key===root
   const name=initial&&conditional?label(key)+' callback':label(key)
   const row=add(identity('operation',op.id,key),initial?'handler':'service',name,initial?level:'observed',{
    source:at(fn.path,fn.line),detail:initial?(conditional?'Guarded handler':'Operation handler'):'Call in '+op.id,
    ...(initial&&registration?.id?{symbolId:registration.id}:{})})
   if(row)parts.set(key,row)
   return row
  }
  const handler=symbol(root)
  if(!handler)return false
  if(!existing)edge(id,handler,'handle',level)
  for(const call of relevant){
   const from=symbol(call.from),to=symbol(call.to)
   if(!from||!to)continue
   const possible=/conditional|callback/i.test(call.label)
   edge(from,to,'call',possible?'candidate':'observed')
  }
  for(const q of queries){
   const actor=parts.get(target(q))
   if(!actor||!pathOf(q.source))continue
   const description=q.label.replace(/^Conditional /,'')
   const possible=q.conditional||q.label!==description
   const status=possible?'candidate':'observed'
   const query=add(identity('op-query',op.id,target(q),q.source,description),'query',description,status,{
    source:q.source,detail:q.action||'Data access',columns:q.columns||[],...q.action?{action:q.action}:{}})
   edge(actor,query,'query',status)
   const proof=one(storage.get(ref(op.id,q.source,q.action)))
   tableFor(query,q.entity,pathOf(q.source),q.action,status,proof?.entityId)
  }
  // Keep the original syntax branches and callback results on direct
  // handlers. The supplement fills storage paths only.
  if(existing)return true
  for(const s of steps)if((s.kind==='error'||s.kind==='response')&&parts.has(s.from)&&pathOf(s.source)){
   const outcome=s.kind==='error'?'error':'return'
   const result=add(identity('case',op.id,s.source,s.label),'branch',s.label,'observed',{source:s.source,outcome})
   edge(parts.get(s.from),result,'branch','candidate')
  }
  for(const s of outcomes.get(op.id)||[]){
   if(!s.status||!pathOf(s.helperPath))continue
   const outcome=s.status>=400?'error':s.status>=300?'redirect':'success'
   const result=add(identity('result',op.id,s.helperPath,s.helperLine,s.status),'branch','HTTP '+s.status,'candidate',
    {source:at(s.helperPath,s.helperLine),outcome,detail:'Returned JSON helper'})
   edge(handler,result,'branch','candidate')
  }
  if(nodes.has(handler)&&path.limits?.length)nodes.get(handler).detail+=' · Partial trace'
  return true
 }
 return {registration,attach,complete}
}
