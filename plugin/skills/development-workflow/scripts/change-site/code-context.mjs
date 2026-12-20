import {tokens,hash} from './context-lib.mjs'
import {featureHandoff} from './project-handoff.mjs'
import {asEvidence} from './local-privacy.mjs'

// Budget the actual serialized result including the optional untrusted-data envelope.
export function codeContext(result,scan,loaded,options){
 const budget=Number(options.budget||1200)
 if(!Number.isSafeInteger(budget)||budget<384||budget>8192)throw Error('Use --budget 384 to 8192 tokens.')
 const packet={revision:result.revision,status:result.status,scope:result.scope,
  budget,usedTokens:0,omitted:0,needsExpansion:false,
  expand:'Repeat this page without --budget for omissions. Continue via --cursor and pin --revision.',
  records:[]}
 if(result.lookup)packet.lookup={source:result.lookup.source}
 if(result.analysis){
  const {selected,inspected,scope,partial}=result.analysis
  packet.analysis={selected,inspected,scope,partial,limits:result.limits.length}
 }
 if(result.nextCursor){packet.nextCursor=result.nextCursor;packet.needsExpansion=true}
 const measure=()=>tokens(JSON.stringify(options['for-ai']?asEvidence('code','project',packet):packet))
 const rows=[]
 const add=(priority,data)=>rows.push({priority,data})
 const selected=result.selected,impact=result.impact
 if(selected){
  const {id,label,path,line,kind,origin,confidence}=selected
  add(0,{selected:{id,label,path,line,kind,origin,confidence}})
  if(selected.schemaRevision)add(1,{schema:selected.schemaRevision,type:selected.type})
  if(selected.lineage)add(2,{lineage:selected.lineage})
 }
 else for(const match of result.matches)add(1,{match})
 if(result.unresolvedOmitted)packet.needsExpansion=true
 for(const issue of result.unresolved||[])add(1,{unresolved:issue})
 if(result.next||result.incomingOmitted||result.outgoingOmitted){
  packet.more={offset:result.next,incoming:result.incomingOmitted,outgoing:result.outgoingOmitted}
  packet.needsExpansion=true
 }
 if(!loaded)add(0,{gap:'No recorded project evidence. Confirm criteria, blockers and test results.'})
 else{
  packet.projectRevision=loaded.inv.revision
  const available=[...new Set([selected?.id,...impact?.features||[]].filter(x=>loaded.inv.nodes.has(x)))]
  const id=available[0]
  if(available.length>1){packet.needsExpansion=true;add(0,{otherHandoffs:available.slice(1,9),total:available.length})}
  if(id)try{
   const handoff=featureHandoff(loaded.m,loaded.inv,{id,budget:4096,goal:'review'})
   if(handoff.continuation)add(0,{continuation:handoff.continuation})
   for(const r of handoff.records)add(['criteria','findings','requirements','cases','runs','evidence'].includes(r.type)||r.open?0:2,r)
   if(handoff.omitted||handoff.indexReview){packet.needsExpansion=true;add(0,{handoff:id,remaining:handoff.omitted,indexReview:handoff.indexReview})}
  }catch{packet.needsExpansion=true;add(0,{gap:'Check project handoff and integrity.',id})}
  else if(selected)add(1,{gap:'No unique recorded handoff. Check project mapping.'})
 }
 for(const reason of new Set([...result.limits,...impact?.limits||[],...impact?.plan.limits||[]]))add(1,{limit:reason})
 if(result.target)packet.needsExpansion=true
 if(result.target)add(0,{target:result.target.status,choices:result.target.matches.slice(0,3).map(n=>n.id)})
 if(result.trace){
  const t=result.trace
  if(t.truncated)packet.needsExpansion=true
  add(0,{path:t.status,mode:t.mode,direction:t.direction,truncated:t.truncated,...t.reasons&&{reasons:t.reasons}})
  for(const p of t.paths)add(1,{steps:p.nodes.map(n=>[n.guard||n.label,n.path,n.line]),branches:p.alternatives.map(a=>[a.label,a.target]),via:p.steps.map(e=>e.label||e.kind),weakest:p.weakest})
 }
 if(impact){
  add(0,{tests:impact.plan.status,risks:impact.plan.risks.length,consumers:impact.total,execution:impact.execution})
  for(const r of impact.plan.risks)add(0,r)
  for(const r of impact.plan.cases)add(0,{rerun:r.caseId,status:r.status,priority:r.priority,orderReason:r.orderReason,findingIds:r.findingIds,reason:r.reason,targets:r.targets?.map(({platformId,device,environment,required,result,evidence})=>({platformId,device,environment,required,result,evidence}))})
  for(const r of impact.branchReruns||[])add(0,{branchRerun:r})
  for(const [i,r] of impact.suites.entries())add(i===0?0:1,{suite:r})
  for(const r of impact.plan.gaps)add(1,{gap:r})
 }
 const names=new Map((scan.flow?.nodes||[]).map(n=>[n.id,n.label]))
 for(const r of scan.relationships||[])for(const p of r.proposals||[])if(p.journey&&
  (r.id===selected?.id||p.featureId===selected?.id||p.journey.journeys.some(j=>j.steps.includes(selected?.id)))){
  const review=scan.relationshipReview.items.find(i=>i.featureId===p.featureId&&i.id===r.id)
  add(1,{proposal:p.featureId,api:r.id,operation:names.get(r.id),evidence:p.journey.journeys[0]?.steps.map(id=>names.get(id)),data:p.journey.data.map(id=>names.get(id)),reason:p.journey.reason,status:review?.status,alternative:p.journey.alternative})
 }
 for(const [direction,links] of [['to',result.outgoing],['from',result.incoming]])for(const e of links||[]){
  const n=e.peer
  add(e.kind==='contains'?3:1,{[direction]:n.label,id:n.id,path:n.path,line:n.line,kind:e.kind,confidence:e.confidence,at:e.evidence?.[0]?.line})
 }
 for(const n of impact?.reached||[])add(2,{consumer:n.node.label,id:n.id,via:n.via,distance:n.distance,relation:n.relation,confidence:n.confidence})
 // A revision identifies the product. The baseline binds the precise
 // question, response budget and evidence, including any mapped handoff.
 const scope=[options.query,options.product||[],options.to,options.direction,options.mode,options.kind,options.depth,
  options.offset,options.cursor,options.location,options.language,options.entity,options['in-product'],!!options.impact,!!options['for-ai'],budget,result.revision,packet.projectRevision,packet.status,rows]
 packet.baseline=hash(JSON.stringify(scope))
 if(options.delta){
  const same=options.revision===result.revision&&!!result.revision
  const exact=same&&options.baseline===packet.baseline&&!!options.query
  packet.delta=!options.revision?'No baseline':!same?'Changed. Refresh scope.':
   exact?'Same evidence':options.baseline?'Changed query or scope':'Same revision only. No scoped baseline.'
  packet.reused=exact
 }
 let remaining=budget-measure()-12
 for(const {priority,data} of rows.sort((a,b)=>a.priority-b.priority)){
  const cost=remaining<6?Infinity:tokens(JSON.stringify(data))+1
  if(cost>remaining){
   packet.omitted++;packet.needsExpansion=true
   if(data.selected?.id){
    const compact={selected:{id:data.selected.id}}
    const size=tokens(JSON.stringify(compact))+1
    if(size<=remaining){packet.records.push(compact);remaining-=size}
   }
   continue
  }
  packet.records.push(data);remaining-=cost
 }
 if(packet.reused){
  if(packet.omitted)packet.needsExpansion=true
  packet.records.length=0
 }
 for(let i=0;i<6;i++){
  const size=measure()
  if(size===packet.usedTokens&&size<=budget)return packet
  if(size>budget){packet.records.pop();packet.omitted++;packet.needsExpansion=true}
  packet.usedTokens=size
 }
 throw Error('Increase --budget for this selection.')
}
