// Scope only the visible snapshot. A service and each of its monitors remain separate records.
export const sections={
 Overview:[], Monitoring:['Services','Performance','Logs','Alerts'],
 Environments:['Environments','Configuration','Infrastructure','Compare'],
 Incidents:['History','Investigation','Recovery','Post-incident'],
 Security:['Checks','Access control','Privacy','Audit history']
}
export const index=rows=>new Map(rows.map(x=>[x.id,x]))
export const choices=rows=>rows.map(x=>[x.id,x.name])
export const date=at=>at?new Date(at).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'}):'Time unknown'
export const recorded=x=>x.verified?'Verified':x.level==='issue'?'Needs review':'Unverified'
export const releaseName=r=>r.version||r.name||r.id

// A named environment may exist on several platforms. Keep ambiguous records unassigned.
export function sameEnvironment(all,env,record){
 if(!env)return false
 if(record.platformId&&env.platformId&&env.platformId!==record.platformId)return false
 if(record.environmentId)return record.environmentId===env.id&&(!record.environment||record.environment===env.name)
 if(!record.environment||env.name!==record.environment)return false
 return all.filter(e=>e.name===record.environment&&(!record.platformId||!e.platformId||e.platformId===record.platformId)).length===1
}
// A monitor can only lead to incidents in its own scope, even when a service spans targets.
export function monitorIncidents(incidents,m){
 if(!m?.serviceId)return []
 return incidents.filter(i=>i.serviceId===m.serviceId&&
  (i.environmentId||null)===(m.environmentId||null)&&(i.platformId||null)===(m.platformId||null)&&
  (!i.monitorId||i.monitorId===m.id)&&!!(m.environmentId||i.monitorId))
}

// Never infer an incident/release relationship from dates, a shared target or a URL alone.
export function recoveryScope({data,d,env,state},incident){
 const source=data.releases.items
 const counts=new Map()
 for(const r of source)counts.set(r.id,(counts.get(r.id)||0)+1)
 const envId=incident?.environmentId||state.op_env
 const environment=env.get(envId)
 const targets=new Set([state.target,incident?.platformId,environment?.platformId].filter(Boolean))
 const [target]=targets
 const conflict=targets.size>1||!!(state.op_env&&envId!==state.op_env)||!!(envId&&!environment)
 const candidates=conflict?[]:source.filter(r=>r.id&&!r.identityIssue&&counts.get(r.id)===1&&
  (!target||r.platformId===target)&&(!environment||sameEnvironment(d.environments,environment,r)))
 const ids=new Set(incident?.releaseIds)
 const linked=candidates.filter(r=>ids.has(r.id)&&(!incident?.build||incident.build===r.build)&&
  (!incident?.revision||incident.revision===r.revision))
 const exact=environment&&target&&incident?.environmentId&&linked.length===1&&ids.size===1&&
  (!state.release||state.release===linked[0].id)
 return {linked,candidates,selected:exact?linked[0]:null}
}

// Project only a documented service-to-table relationship or an explicit endpoint binding.
export function serviceGraph(architecture,services){
 const {edges,nodes,endpoints=[]}=architecture
 const ids=new Set(services.map(s=>s.id))
 const tables=new Map(nodes.filter(n=>!n.ambiguous&&['table','entity','entities'].includes(n.kind)).map(n=>[n.id,n]))
 const links=[],seen=new Set()
 function add(edge){
  const key=JSON.stringify([edge.from,edge.to].sort())
  if(!seen.has(key)){links.push(edge);seen.add(key)}
 }
 let table
 function attach(id,entity,confidence){
  if(!ids.has(id)||!tables.has(entity))return
  table??=tables.get(entity)
  if(entity===table.id)add({from:id,to:entity,confidence})
 }
 for(const edge of edges){
  if(ids.has(edge.from)&&ids.has(edge.to)&&edge.from!==edge.to)add(edge)
  attach(edge.from,edge.to,edge.confidence)
  attach(edge.to,edge.from,edge.confidence)
 }
 for(const op of endpoints)if(!op.ambiguous)for(const entity of op.entityIds||[])attach(op.serviceId,entity,'recorded')
 return {table,links}
}
export function operationsScope(data,state){
 const d=data.operations
 const env=index(d.environments),service=index(d.services),selected=env.get(state.op_env)
 const scoped=x=>(!state.op_env||x.environmentId===state.op_env)&&(!state.op_service||x.serviceId===state.op_service)
 const monitors=d.monitors.filter(scoped),incidents=d.incidents.filter(scoped).sort((a,b)=>
  (Date.parse(b.at)||0)-(Date.parse(a.at)||0))
 const byService=new Map()
 for(const m of monitors){
  if(!byService.has(m.serviceId))byService.set(m.serviceId,[])
  byService.get(m.serviceId).push(m)
 }
 const services=d.services.filter(s=>(!state.op_env||s.environmentIds.includes(state.op_env))&&(!state.op_service||s.id===state.op_service)).map(s=>{
  const rows=byService.get(s.id)||[]
  // An impairment in any environment survives an all-environments view.
  const status=['Down','Degraded','Unknown','Healthy'].find(k=>rows.some(x=>x.status===k))||'Unknown'
  const environments=[...new Set(rows.map(m=>env.get(m.environmentId)?.name).filter(Boolean))]
  return {...s,status,rows,environments}
 })
 const attention=d.attention.filter(scoped),activity=d.activity.filter(scoped)
 const associated=new Set([...monitors,...incidents].flatMap(r=>r.releaseIds||[]))
 const verified=d.latestVerified.filter(r=>(!state.op_env||sameEnvironment(d.environments,selected,r))&&
  (!state.op_service||associated.has(r.id)))
 const records=index([...monitors,...incidents,...d.controls.filter(scoped)])
 return {d,env,service,selected,services,incidents,monitors,attention,activity,verified,records}
}
export function operationHref(ctx,x){
 const {path,records}=ctx
 const record=records.get(x.id)
 if(!record)return null
 const scope={op_env:record.environmentId||ctx.state.op_env,op_group:null,op_status:null}
 if(record.incident)return path('Incidents','History',x.id,scope)
 if(x.kind==='control'||record.area)return path('Security','Checks',x.id,scope)
 return path('Monitoring','Services',x.id,scope)
}
