import {rows,safeText,uniqueIndex} from './workspace-data-shared.mjs'
import {cleanIds,intent,ref,targetFor} from './development-data-context.mjs'
import {refs} from './development-data-path-stages.mjs'
import {shareable} from './development-data-discovery-sources.mjs'
import {caseIntent} from './development-data-task-links.mjs'

const apiIntent=id=>intent('Architecture',{tab:'Impact',item:id},'workspace')
const gap=(code,reason,refs=[])=>({code,reason,refs})
const usable=row=>row&&row.private!==true&&row.shared!==false
// A test targeting an operation documents coverage. Its upstream records
// must not acquire a runtime dependency through that verification link.
const contextKinds=new Set(['test','case','run','evidence','finding','task','criterion','requirement','document','target'])
function consumerPath(route,root){
 return route.at(-1).id===root&&route[0].id!==root&&
  route.every(r=>!contextKinds.has(r.kind.toLowerCase()))
}

// Reuse D06 routes, including reverse consumer lookups. Store each path
// in source order and do not connect unrelated siblings at a shared node.
export function impactChains(map,config){
 const nodes=uniqueIndex(map.nodes)
 const definitions=uniqueIndex(rows(config.impact).filter(usable).map(r=>({...r,id:r.root?.id??r.rootId})))
 const roots=cleanIds(map.roots.map(r=>r.id),[map.example?config.shared?.root:null],[...definitions.keys()])
 const paths=new Map(roots.map(id=>[id,new Map()]))
 function add(route){
  if(!route.every(r=>nodes.get(r.id)?.confirmed))return
  const key=JSON.stringify(route.map(r=>r.id))
  for(const id of new Set([route[0].id,route.at(-1).id]))paths.get(id)?.set(key,route)
 }
 for(const p of map.paths)if(p.confirmed){
  const route=[p.start,...p.via,p.end]
  add(p.direction==='incoming'?route.reverse():route)
 }
 for(const edge of map.edges)if(edge.directed&&edge.confirmed)add([edge.from,edge.to])
 const result=[]
 for(const id of roots){
  const root=nodes.get(id)
  if(!root?.confirmed)continue
  const definition=id===config.shared?.root&&map.example?config.shared:definitions.get(id)
  const routes=[...paths.get(id).values()]
  const consumers=refs(routes.filter(path=>consumerPath(path,id)).map(path=>path[0]))
  const features=refs([root.ref,...consumers]).filter(r=>r.kind==='feature').map(r=>{
   const n=nodes.get(r.id)
   return {id:n.id,title:n.label,direct:n.direct,confirmed:true,destination:n.destination}
  })
  if(map.example&&definition?.candidate&&features.some(f=>f.id===definition.candidate.via))
   features.push({...definition.candidate,direct:false,confirmed:false,destination:null})
  result.push({root:root.ref,consumers,features,paths:routes,
   versions:cleanIds(definition?.versions),compatibility:shareable(definition?.compatibility),
   destination:root.kind==='api'?apiIntent(root.sourceId):root.destination})
 }
 return result
}

export function riskRecords(ctx,map,config,impact,road,gaps){
 const nodes=uniqueIndex(map.nodes),tasks=uniqueIndex(road.tasks),tests=uniqueIndex(ctx.input.cases)
 const records=rows(config.risks).filter(usable)
 const declared=uniqueIndex(records)
 const risks=[],mitigation=[]
 // Shared use is a review candidate, never an automatically observed finding.
 if(!map.example)for(const row of impact){
  if(row.features.length<2||records.some(r=>cleanIds(r.objectIds).includes(row.root.id)))continue
  records.push({category:'Shared dependency',summary:row.features.length+' feature consumers',
   reason:'Multiple features reference the same mapped dependency.',objectIds:[row.root.id]})
 }
 for(const raw of records){
  const id=safeText(raw.id)
  if(id&&!declared.has(id)){
   gaps.push(gap('risk-id','A risk reference is ambiguous.'))
   continue
  }
  const keys=cleanIds(raw.objectIds,rows(raw.source).map(s=>s.id),[raw.rootId])
  const objects=keys.map(k=>nodes.get(k)).filter(Boolean)
  const basis=objects.filter(n=>n.confirmed)
  const source=refs([...basis.map(n=>n.ref),...(id?[ref(map.example?'demo':'risk',id)]:[])])
  const category=shareable(raw.category)
  if(!category)continue
  const summary=shareable(raw.summary)||category
  const reason=shareable(raw.reason)
  const limits=[]
  const missing=keys.filter(k=>!nodes.get(k)?.confirmed)
  if(missing.length)limits.push(gap('source-gap','Some dependencies do not have confirmed sources.',
   objects.filter(n=>!n.confirmed).map(n=>n.ref)))
  const targetIds=cleanIds(raw.targetIds,[raw.platformId],rows(raw.targets).map(t=>t.platformId))
  const targets=targetIds.length?targetIds.map(k=>targetFor(ctx.targets,k)).filter(Boolean):
   [...new Map(objects.flatMap(n=>n.targets).map(t=>[t.platformId,t])).values()]
  if(targetIds.length>targets.length)limits.push(gap('risk-target','A platform could not be confirmed.'))
  const unknown=raw.assessment==='Unknown'||!source.length||!reason||limits.length>0||
   map.coverage.staleRegistry||map.coverage.staleFlow
  const assessment=unknown?'Unknown':'Watch'
  const identity=id?ref(map.example?'demo':'risk',id):null
  const taskIds=cleanIds(raw.taskIds).filter(k=>tasks.has(k))
  const caseIds=cleanIds(raw.caseIds,[raw.caseId]).filter(k=>usable(tests.get(k))||map.example&&config.manual.some(r=>r.caseId===k))
  const action=shareable(raw.action)||shareable(raw.mitigation?.action)
  const steps=[]
  if(action&&(identity||source.length)){
   const step={source:identity||source[0],action,taskIds,state:safeText(raw.mitigation?.state),
    tasks:taskIds.map(key=>({id:key,title:tasks.get(key).title,destination:tasks.get(key).destination}))}
   steps.push(step)
   mitigation.push(step)
   if(!taskIds.length)limits.push(gap('mitigation-task','No task is linked to this proposed mitigation.',[step.source]))
  }
  if(unknown&&reason&&!limits.length)limits.push(gap('unknown',reason,source))
  const links=basis.map(n=>({title:n.label,destination:n.kind==='api'?apiIntent(n.sourceId):n.destination})).filter(l=>l.destination)
  for(const key of caseIds){
   if(ctx.options.canReadEvidence===false||ctx.input.content?.development?.canReadEvidence===false)continue
   const test=nodes.get(key),platform=test?.targets.length===1?test.targets[0].platformId:null
   links.push({title:key,destination:tests.has(key)?caseIntent(key,platform):null})
  }
  // A view key for an unnamed estimate is not a stored project reference.
  let key=id||'local-'+(risks.length+1)
  while(!id&&declared.has(key))key='local-'+key
  risks.push({id:key,ref:identity,category,assessment,summary,reason,source,targets,
   severity:unknown?null:shareable(raw.severity),impactIds:objects.map(n=>n.id),caseIds,taskIds,mitigation:steps,links,limits})
  gaps.push(...limits)
 }
 return {risks,mitigation}
}
