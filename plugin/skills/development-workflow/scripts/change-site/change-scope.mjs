import {collections} from './validate.mjs'
import {owners} from './project.mjs'

// Do not walk the graph as an undirected component. A shared service, target,
// prerequisite or release is context, not evidence of another change.
const types=[...collections,'actions','views','documents']
const domains=Object.entries(owners).filter(([key])=>!['index','changes'].includes(key))
const branch=new Set(['relatedIds','endpointIds','screenIds','serviceIds','featureId','featureIds','requirementId','criterionIds','screenId','actionId','actionIds','targetId','caseId','regressionCaseId'])
const detail=new Set(['relatedIds','platformId','endpointIds','screenIds','serviceIds','featureIds','featureId','moduleIds','roleIds','roleId','goalIds','requirementId','criterionIds','componentIds','layerIds','screenId','serviceId','entityIds','actionId','actionIds','targetId','caseId','docId'])

function sourcePath(value){
 if(typeof value!=='string')return
 const path=value.split('#')[0].replaceAll('\\','/').replace(/^\.\//,'')
 if(path&&!/^(?:\/|[a-z]+:)|(?:^|\/)(?:\.\.|\.env[^/]*|\.git|secrets|credentials)(?:\/|$)/i.test(path))return path
}

export function changeScope(m,inv,ids=[]){
 const {nodes,links}=inv
 const scope=Object.fromEntries(types.map(k=>[k,[]]))
 const incoming=new Map(),outgoing=new Map()
 for(const link of links){
  if(!incoming.has(link.to))incoming.set(link.to,[])
  if(!outgoing.has(link.from))outgoing.set(link.from,[])
  incoming.get(link.to).push(link)
  outgoing.get(link.from).push(link)
 }
 const type=id=>nodes.get(id)?.type
 const roots=new Set([...ids].filter(id=>nodes.has(id)))
 for(const id of roots){
  if(type(id)==='events')for(const x of outgoing.get(id)||[])if(x.field==='affectedIds')roots.add(x.to)
  if(type(id)==='documents')for(const x of incoming.get(id)||[])if(x.field==='docId')roots.add(x.from)
 }
 const tasks=[...roots].some(id=>type(id)==='tasks')
 const sharedService=[...roots].some(k=>type(k)==='services')
 const features=new Set([...roots].filter(id=>type(id)==='features'))
 const steps=new Set([...roots].filter(id=>type(id)==='flows').flatMap(id=>nodes.get(id).item.actionIds))
 const focus=new Set(roots),context=new Set()
 for(const id of focus){
  for(const {from,field} of incoming.get(id)||[]){
   // Reviewing one flow does not change a shared step in every other flow.
   // Selecting the step itself still reaches all its consumers.
   if(field==='actionIds'&&type(from)==='flows'&&steps.has(id)&&!roots.has(id)&&!roots.has(nodes.get(id).parent))continue
   if(type(from)==='implementations'&&type(id)!=='features'&&!roots.has(id)&&!roots.has(from)&&!features.size&&!sharedService)continue
   if(field==='taskIds'){context.add(from);continue}
   if(field==='evidenceIds'&&roots.has(id)){context.add(from);continue}
   if(!branch.has(field)&&!(roots.has(id)&&['platformId','serviceId','entityIds','componentIds','moduleIds'].includes(field)))continue
   if(tasks&&type(from)==='tasks'&&!roots.has(from))continue
   const owner=nodes.get(from).item.featureIds
   if(features.size&&Array.isArray(owner)&&owner.length&&!owner.some(x=>features.has(x)))continue
   // A test target may have many unrelated test runs. Take evidence only
   // from the selected runs and explicit references, not all target proofs.
   if(type(from)==='evidence'&&field==='targetId'&&!roots.has(id))continue
   focus.add(from)
  }
  for(const {to,field} of outgoing.get(id)||[]){
   if(type(id)==='implementations'&&['screenIds','endpointIds','serviceIds'].includes(field))focus.add(to)
   if(['views','actions','regressionCaseId'].includes(field)||
      (field==='taskIds'&&!tasks)||(field==='actionIds'&&type(id)==='flows'&&roots.has(id)))focus.add(to)
   if(field==='evidenceIds')context.add(to)
  }
 }
 // Include parent records and contracts for display, without fan-out back
 // into their other consumers or sibling cases.
 const selected=new Set([...focus,...context])
 for(const id of selected){
  if(type(id)==='actions')for(const {from,field} of incoming.get(id)||[]){
   if(field==='actionId'&&type(from)==='bindings')selected.add(from)
  }
  const parent=nodes.get(id)?.parent
  if(parent)selected.add(parent)
  for(const {to,field} of outgoing.get(id)||[]){
   if(!detail.has(field)||type(id)==='flows'&&!roots.has(id))continue
   if(type(to)==='features'&&features.size&&!features.has(to))continue
   selected.add(to)
  }
 }
 for(const id of selected)scope[type(id)]?.push(id)
 const code=new Set()
 function add(value){
  const path=sourcePath(value)
  if(path)code.add(path)
 }

 for(const entry of inv.entries||[])if(selected.has(entry.id)){
  add(entry.code)
  for(const path of entry.codeFiles||[])add(path)
 }
 for(const id of selected){
  const record=nodes.get(id)
  if(['bindings','screens','endpoints','services','entities','implementations'].includes(record?.type))add(record.item.source)
  if(m?.architectureVersion&&record?.type==='cases')add(record.item.testFile)
 }
 scope.code=[...code]
 scope.domains=domains.filter(([key,fields])=>{
  if(key==='experience'&&scope.screens.length)return true
  return fields.some(k=>scope[k]?.length)||scope.documents.some(id=>{
   const path=nodes.get(id).item.path?.toLowerCase()||''
   return path===key+'.md'||path.startsWith(key+'/')
  })
 }).map(([key])=>key[0].toUpperCase()+key.slice(1))
 return scope
}
