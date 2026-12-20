import {sourceAllowed} from './source-policy.mjs'
const id=v=>typeof v==='string'&&v.length>0&&v.length<=256
const file=v=>v==null||sourceAllowed(v,'checkpoint')
const list=Array.isArray
const ids=v=>list(v)&&v.every(id)
const only=(x,keys)=>x&&typeof x==='object'&&!list(x)&&Object.keys(x).every(k=>keys.includes(k))
function validTest(t){
 return only(t,['path','caseIds','featureIds','candidateIds','basis','assertionsTruncated','assertionLimit','assertions'])&&
  typeof t.path==='string'&&file(t.path)&&[t.caseIds,t.featureIds,t.candidateIds].every(a=>a===undefined||ids(a))&&
  list(t.assertions)&&t.assertions.every(a=>only(a,['source','symbol','status','basis','assertionLine'])&&
   typeof a.source==='string'&&file(a.source)&&id(a.symbol)&&id(a.basis)&&Number.isInteger(a.assertionLine)&&
   Number.isInteger(a.status)&&a.status>=100&&a.status<=599)
}
function validJourney(row){
 const j=row?.journey
 return only(row,['featureId','journey'])&&id(row.featureId)&&only(j,['journeys','data','reason','alternative'])&&
  ids(j.data)&&list(j.journeys)&&j.journeys.every(item=>only(item,['screen','steps'])&&ids(item.steps))
}
// Reject inconsistent graph sections before first use. Cross-references
// are always checked against the catalog of this same authenticated envelope.
export function validateGraph(name,part,nodes,coverage){
 const fail=()=>{throw Error('Invalid graph '+name+'. Run a fresh scan.')}
 if(!part||typeof part!=='object')fail()
 if(name==='catalog'){
  if(!list(part.nodes)||!list(part.limits)||!part.limits.every(x=>typeof x==='string')||
     !part.analysis||['selected','inspected','partial'].some(k=>part.analysis[k]!==coverage[k]))fail()
  for(const n of part.nodes){
   if(!n||!id(n.id)||nodes.has(n.id)||!id(n.kind)||typeof n.label!=='string'||!file(n.path))fail()
   nodes.add(n.id)
  }
 }else if(name==='relations'){
  if(part.pages){
   if(!list(part.pages)||part.pages.some(p=>!(p?.bytes instanceof Uint8Array)||!ids(p.owners)||
      p.owners.length>384||p.owners.some(k=>!nodes.has(k))))fail()
   return
  }
  if(!list(part.edges)||!list(part.unresolved))fail()
  for(const e of part.edges)if(!e||!nodes.has(e.from)||!nodes.has(e.to)||!id(e.kind)||typeof e.directed!=='boolean')fail()
  for(const e of part.unresolved)if(!e||!nodes.has(e.from)||e.candidateIds?.some(i=>!nodes.has(i)))fail()
 }else if(name==='impact'){
  if(!list(part.tests)||!list(part.relationships)||!list(part.flow?.nodes)||!list(part.relationshipReview?.items)||
    !only(part,['tests','relationships','flow','relationshipReview','syntax'])||
    !part.tests.every(validTest)||!part.flow.nodes.every(n=>only(n,['id','label'])&&id(n.id)&&typeof n.label==='string')||
    !part.relationships.every(r=>only(r,['id','proposals'])&&id(r.id)&&list(r.proposals)&&r.proposals.every(validJourney))||
    !part.relationshipReview.items.every(r=>only(r,['featureId','id','status'])&&r.status==='pending'&&id(r.featureId)))fail()
 }else fail()
}
