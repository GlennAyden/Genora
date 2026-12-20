import {operationsModel,recordHref} from './operations-model.mjs'
import {environments as compareEnvironments,technical} from './technical.mjs'
import {availability,groupIds,ids,list,page,pending,rows,safeText,uniqueIndex,validDate} from './workspace-data-shared.mjs'

const safeIds=(...values)=>ids(...values).filter(safeText)
const identity=x=>({id:x.id,name:safeText(x.name)||safeText(x.title)||x.id})
const levelOf=check=>['verified','review','issue'].includes(check?.level)?check.level:'unknown'

// Restrict both sides of a comparison to schema-approved key names. A saved
// diagnostic may contain private information, so never return its message.
function environmentRows(m,context){
 const inventory=[]
 for(const env of context.environments.values()){
  if(!safeText(env.id))continue
  const valid=Array.isArray(env.keys)&&env.keys.every(k=>typeof k==='string'&&/^[A-Za-z_][A-Za-z0-9_]{0,95}$/.test(k))
  inventory.push({...identity(env),platformId:safeText(env.platformId),compareTo:safeText(env.compareTo),
   keys:valid?ids(env.keys):undefined})
 }
 const byId=uniqueIndex(inventory)
 const recorded=context.technical.get(34)
 const checks=uniqueIndex(recorded??(pending(m,'technical')?[]:compareEnvironments({environments:inventory})))
 return inventory.map(env=>{
  const base=byId.get(env.compareTo)
  const check=checks.get(env.id)
  const diff=check?.comparison
  let comparison=null
  if(env.keys&&base?.keys&&base!==env&&diff?.baseline===base.id){
   const left=new Set(env.keys),right=new Set(base.keys)
   const same=env.keys.filter(k=>right.has(k))
   const missing=base.keys.filter(k=>!left.has(k))
   const extra=env.keys.filter(k=>!right.has(k))
   // A partial export must not recover hidden names from the full check.
   const equal=(a,b)=>Array.isArray(a)&&a.length===b.length&&a.every((k,i)=>k===b[i])
   if(equal(diff.same,same)&&equal(diff.missing,missing)&&equal(diff.extra,extra))
    comparison={baseline:base.id,same,missing,extra}
  }
  return {...env,keys:env.keys??[],keysAvailable:!!env.keys,comparison,level:comparison?levelOf(check):'unknown'}
 })
}

// Reconcile Technical 35 and 36 with the visible snapshot. A declaration
// alone never creates proof, even when it contains an evidence reference.
function evaluation(context){
 const operations=uniqueIndex(context.technical.get(35)??[])
 const controls=uniqueIndex(context.technical.get(36)??[])
 const evidence=uniqueIndex(context.evidence)
 return (item,control=false)=>{
  const check=(control?controls:operations).get(item.id)
  const evidenceIds=safeIds(item.evidenceIds)
  const declared=new Set(evidenceIds)
  const env=context.environments.get(item.environmentId)
  const candidates=ids(check?.matchingEvidence).filter(id=>{
   const proof=evidence.get(id)
   if(!declared.has(id)||proof?.status!=='Valid'||proof.stale||!item.at)return false
   const source=context.evidenceById.get(id)
   const path=safeText(source?.ref)?.split('#')[0].trim()
   if(!path||/^[\\/]|[:?%]/.test(path))return false
   if(item.revision&&item.revision!==proof.revision)return false
   if(item.build&&source.build!=null&&item.build!==source.build)return false
   if(item.platformId&&(!context.targetIds.has(item.platformId)||item.platformId!==proof.platformId))return false
   return !item.environmentId||env&&context.environmentFor(env.platformId,proof.environment)===item.environmentId
  })
  // Reuse the current technical rules for proof kind, target and dates. Only
  // reassess previously matched records, never promote an unassessed claim.
  const collection=control?'controls':item.state?'incidents':'monitors'
  const current=candidates.length?technical({
   content:{evidenceState:context.input.content.evidenceState},
   evidence:candidates.map(id=>context.evidenceById.get(id)),
   environments:env?[{id:env.id,name:env.name,platformId:env.platformId}]:[],
   [collection]:[{...item,evidenceIds:candidates}]
  }).find(g=>g.point===(control?36:35)).items.find(row=>row.id===item.id):null
  const matchingEvidence=ids(current?.matchingEvidence)
  const verified=levelOf(check)==='verified'&&levelOf(current)==='verified'&&matchingEvidence.length>0
  const level=levelOf(check)==='verified'&&!verified?'review':levelOf(check)
  return {id:item.id,level,verified,evidenceIds,matchingEvidence}
 }
}

// Only direct, identified relations are actionable. In particular a release
// in the same environment or near an incident in time is not a causal link.
function relatedRecords(m,context,releases,records){
 const cases=uniqueIndex(m.cases)
 const declared=new Set(rows(m.cases).map(x=>x.id))
 // Quality can expose case metadata without its full declaration. Keep its
 // direct links while excluding duplicate IDs in the original inventory.
 for(const [id,info] of Object.entries(m.content.testing?.caseInfo??{})){
  if(declared.has(id)&&!cases.has(id))continue
  const row=cases.get(id)
  cases.set(id,{id,targetId:row?.targetId,relatedIds:ids(row?.relatedIds,info?.relatedIds)})
 }
 // Release cards deliberately omit raw relationship fields. Read them from
 // the source, but only for an unambiguous, visible release.
 const visible=uniqueIndex(releases.items)
 const releaseRows=uniqueIndex(rows(m.releases).filter(r=>visible.has(r.id)))
 const targets={
  taskIds:context.tasks,releaseIds:releaseRows,
  caseIds:cases,findingIds:uniqueIndex(rows(m.content.findings))
 }
 const adjacent=new Map()
 function link(from,to){
  if(!records.has(from)||!safeText(to))return
  if(!adjacent.has(from))adjacent.set(from,new Set())
  adjacent.get(from).add(to)
 }
 for(const {from,to,confidence} of rows(m.content.registry?.links)){
  if(/pending|suggested|candidate|unknown/i.test(confidence))continue
  link(from,to)
  link(to,from)
 }
 for(const group of Object.values(targets))for(const x of group.values()){
  link(x.targetId,x.id)
  for(const id of ids(x.relatedIds))link(id,x.id)
 }
 return item=>{
  const links=[...(adjacent.get(item.id)??[])]
  return Object.fromEntries(Object.entries(targets).map(([key,group])=>
   [key,safeIds(item[key],item.relatedIds,links).filter(id=>group.has(id))]))
 }
}

function operationsSnapshot(m,context,releases){
 const all=uniqueIndex([...rows(m.monitors),...rows(m.incidents),...rows(m.controls)])
 const source=key=>rows(m[key]).filter(x=>safeText(x.id)&&all.has(x.id))
 const assess=evaluation(context)
 const related=relatedRecords(m,context,releases,all)
 const checks=[]
 function record(x,incident){
  const serviceId=safeText(x.serviceId),environmentId=safeText(x.environmentId)
  const item={...identity(x),serviceId,environmentId,monitorId:incident?safeText(x.monitorId):null,
   platformId:safeText(x.platformId)||safeText(context.environments.get(environmentId)?.platformId),
   revision:safeText(x.revision),build:safeText(x.build),
   owner:safeText(x.owner),runbook:safeText(x.runbook),recovery:incident?safeText(x.recovery):null,
   at:validDate(safeText(x.at)),evidenceIds:safeIds(x.evidenceIds),...related(x),
   ...(incident?{state:safeText(x.state),severity:safeText(x.severity)}:{health:safeText(x.health)})}
  checks.push(assess(item))
  return item
 }
 const monitors=source('monitors').map(x=>record(x,false))
 const byMonitor=uniqueIndex(monitors)
 const incidents=source('incidents').map(x=>record(x,true))
 const controls=source('controls').map(x=>{
  const item={...identity(x),area:safeText(x.area),affectedIds:safeIds(x.affectedIds),
   platformId:safeText(x.platformId),environmentId:safeText(x.environmentId),serviceId:safeText(x.serviceId),
   result:safeText(x.result),reason:safeText(x.reason),at:validDate(safeText(x.at)),evidenceIds:safeIds(x.evidenceIds)}
  return {...item,...assess(item,true)}
 })
 const model=operationsModel({monitors,incidents,content:{technical:[{point:35,items:checks}]}})
 const records=model.rows.map(({check,state,health,...item})=>{
  const env=context.environments.get(item.environmentId)
  const inherited=!!(item.inherited&&item.serviceId&&item.environmentId&&(env||!Array.isArray(m.environments))&&
   byMonitor.get(item.monitorId)?.platformId===item.platformId&&(!env?.platformId||env.platformId===item.platformId))
  return {...item,...check,inherited,runbook:item.inherited&&!inherited?null:item.runbook}
 })
 const attention=model.attention.map(x=>({id:x.id,title:x.name,detail:x.action,priority:x.priority,
  serviceId:x.serviceId,environmentId:x.environmentId,href:recordHref(x.id)}))
 return {monitors:records.filter(x=>!x.incident),incidents:records.filter(x=>x.incident),controls,attention,
  counts:new Map(model.metrics.map(item=>[item.id,item.count]))}
}

function servicesFor(m,monitors,incidents){
 const byMonitor=groupIds(monitors,x=>[x.serviceId]),byIncident=groupIds(incidents,x=>[x.serviceId])
 const environments=groupIds([...monitors,...incidents].map(x=>({id:x.environmentId,serviceId:x.serviceId})),x=>[x.serviceId])
 return [...uniqueIndex(rows(m.services)).values()].filter(x=>safeText(x.id)).map(x=>({
  ...identity(x),monitorIds:byMonitor.get(x.id)??[],incidentIds:byIncident.get(x.id)??[],
  environmentIds:ids(environments.get(x.id))
 }))
}

function recoveryFor(source,incidents){
 const guidance=typeof source==='string'?{runbook:safeText(source)}:
  {health:safeText(source?.health),alerts:safeText(source?.alerts),runbook:safeText(source?.runbook)}
 return {guidance:Object.values(guidance).some(Boolean)?guidance:null,
  items:incidents.filter(x=>x.recovery||x.status==='Recovered')}
}

export function operationsData(m,context,releases){
 const {monitors,incidents,controls,attention,counts}=operationsSnapshot(m,context,releases)
 const services=servicesFor(m,monitors,incidents)
 const environments=environmentRows(m,context)
 const recovery=recoveryFor(m.recovery,incidents)
 const activity=[...monitors,...incidents,...controls].filter(x=>x.at).map(x=>({
  ...identity(x),kind:x.incident==null?'control':x.incident?'incident':'monitor',
  at:x.at,status:x.status??x.result,serviceId:x.serviceId??null,environmentId:x.environmentId??null
 })).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))
 const metric=(key,count)=>Array.isArray(m[key])?m[key].length?count:0:null
 const metrics={services:metric('services',services.length||null),monitors:metric('monitors',counts.get('monitors')),
  degraded:metric('monitors',counts.get('issues')),openIncidents:metric('incidents',counts.get('open')),
  recoveryPending:metric('incidents',counts.get('pending')),liveAlerts:null}
 const serviceIds=new Set(services.map(x=>x.id)),byMonitor=uniqueIndex(monitors)
 const incomplete=x=>{
  const monitor=byMonitor.get(x.monitorId)
  return !x.at||!serviceIds.has(x.serviceId)||x.status==='Unknown'||
   x.environmentId&&!context.environments.has(x.environmentId)||
   x.monitorId&&(!monitor||monitor.serviceId!==x.serviceId||monitor.environmentId!==x.environmentId||monitor.platformId!==x.platformId)||
   x.evidenceIds.some(id=>!context.evidenceById.has(id))||
   (x.status==='Recovered'||x.status==='Healthy')&&!x.verified
 }
 function section(key,data,partial=false){
  if(!Array.isArray(m[key]))return pending(m,key)?'pending':'unavailable'
  return availability(data,partial||data.length!==m[key].length)
 }
 const available=Array.isArray(m.monitors)||Array.isArray(m.incidents)||Array.isArray(m.controls)
 return page({
  services:section('services',services),monitors:section('monitors',monitors,monitors.some(incomplete)),
  incidents:section('incidents',incidents,incidents.some(incomplete)),
  controls:section('controls',controls,controls.some(x=>x.result==='exempt'&&!x.reason||x.result==='pass'&&!x.verified)),
  environments:section('environments',environments,environments.some(x=>!x.keysAvailable||x.compareTo&&!x.comparison)),
  recovery:availability(recovery.guidance??(Array.isArray(m.incidents)?recovery.items:m.recovery)),
  activity:availability(available?activity:null,activity.length<monitors.length+incidents.length+controls.length),
  technical:pending(m,'technical')?'pending':availability(m.content.technical==null?null:
   [34,35,36].flatMap(point=>list(context.technical.get(point))).filter(x=>x?.id))
 },{metrics,services,monitors,incidents,environments,controls,recovery,attention,activity,
  telemetry:null,polling:false,latestVerified:releases.latestVerified})
}
