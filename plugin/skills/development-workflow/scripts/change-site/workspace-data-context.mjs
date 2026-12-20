import {initialReview,reviewStats} from './review-state.mjs'
import {workspaceEvents} from './workspace-data-events.mjs'
import {taskStatus} from './task-state.mjs'
import {runtimeRows} from './runtime-proof.mjs'
import {ids,list,rows,safeHref,safeText,text,uniqueIndex,validDate} from './workspace-data-shared.mjs'

// The caller owns the snapshot. Normalize only the container shapes needed by
// Studio's selectors. An absent collection must not become a recorded empty one.
function collections(source,keys){
 const result={...source}
 for(const key of keys)if(Object.hasOwn(source,key)){
  result[key]=Array.isArray(source[key])?rows(source[key]):undefined
 }
 return result
}

function modelFor(input){
 const content=collections(input.content||{},['technical','environmentResults','findings','assets','phaseReviews'])
 const source=Array.isArray(content.features)?content.features:input.features
 const positions=new Map(),ambiguousFeatures=new Set(),features=[]
 for(const feature of rows(source)){
  const id=text(feature.id)
  if(id&&positions.has(id)){
   ambiguousFeatures.add(id)
   features[positions.get(id)]={id}
  }else{
   if(id)positions.set(id,features.length)
   features.push(feature)
  }
 }
 const m=collections(input,['targets','goals','modules','requirements','criteria','tasks','endpoints','bindings','implementations',
  'monitors','incidents','environments','controls','releases','evidence','events','runs','cases','services','entities','findings',
  'decisions','constraints','flows','components','docs'])
 if(m.tasks)m.tasks=m.tasks.map(t=>({...t,status:taskStatus(t),depends:ids(t.depends)}))
 if(m.runs)m.runs=m.runs.map(r=>({...r,evidenceIds:ids(r.evidenceIds)}))
 m.screens=rows(input.screens).map(s=>collections(s,['actions','operations','views','options']))
 m.roles=list(input.roles).filter(Boolean)
 m.features=content.features=features
 content.findings??=m.findings
 if(content.health?.groups)content.health={...content.health,groups:rows(content.health.groups).map(g=>({...g,items:rows(g.items)}))}
 if(content.changePages)content.changePages={...content.changePages,items:rows(content.changePages.items)}
 if(content.staleEvidence)content.staleEvidence=ids(content.staleEvidence)
 if(content.warnings)content.warnings=list(content.warnings).filter(safeText)
 if(content.memory)content.memory={...content.memory,timeline:rows(content.memory.timeline)}
 if(content.testing){
  const t=collections(content.testing,['files','matrix','reports'])
  if(t.caseInfo)t.caseInfo=Object.fromEntries(Object.entries(t.caseInfo).map(([id,value])=>[id,value&&typeof value==='object'?value:{}]))
  if(t.impact)t.impact={...t.impact,items:rows(t.impact.items)}
  content.testing=t
 }
 m.content=content
 return {m,source,features,ambiguousFeatures}
}

function savedReview(value){
 const domains=list(value?.domains)
 const review={...value,domains:[],groups:[],docs:rows(value?.docs)}
 for(const [i,domain] of domains.entries())if(text(domain)){
  review.domains.push(domain)
  review.groups.push(ids(value?.groups?.[i]))
 }
 const state=initialReview(review,new Set(review.groups.flat()),{browser:false})
 return {review,reviewState:state,reviewStats:reviewStats(review,state)}
}

// Environment names come from test and release records. Only the exact
// platform/name combination may resolve them, without a first-row fallback.
function environmentLookup(environments,targetIds){
 const index=new Map()
 for(const env of environments.values()){
  if(!text(env.name)||env.platformId&&!targetIds.has(env.platformId))continue
  const key=JSON.stringify([env.platformId??null,env.name])
  index.set(key,index.has(key)?null:env.id)
 }
 return (platformId,environment)=>index.get(JSON.stringify([platformId??null,environment]))??null
}
function evidenceRows(m,unique){
 const stale=new Set(list(m.content.staleEvidence))
 const states=m.content.evidenceState||{}
 return rows(m.evidence).map(e=>{
  const id=text(e.id)
  const ambiguous=!id||!unique.has(id)
  const status=ambiguous||!Object.hasOwn(states,id)?null:text(states[id])
  const current=status==='Valid'&&!stale.has(id)&&m.sharing?.mode!=='public'
  const url=current&&text(e.url)?.startsWith('assets/')?safeHref(e.url):null
  return {id,name:safeText(e.name)||id,kind:safeText(e.kind),targetId:text(e.targetId),platformId:text(e.platformId),
   device:safeText(e.device),environment:safeText(e.environment),revision:safeText(e.revision),at:validDate(e.at),
   status,stale:stale.has(id),ambiguous,url}
 })
}

// Never upgrade a prior finding. A cropped export, conflicting scope or
// contract-only run cannot certify an actual device for any page.
function reconcileRuntimes(m,context){
 const previous=context.technical.get(32)
 if(!previous?.some(check=>check.level==='verified'))return
 const runs=uniqueIndex(m.runs)
 const cases=uniqueIndex(m.cases)
 const declared=new Set(rows(m.cases).map(c=>c.id))
 const knownCases=new Set(context.caseIds)
 const runIssues=m.content.testing?.runIssues
 const reports=uniqueIndex(previous)
 const resultIndex=new Map()
 for(const result of rows(m.content.environmentResults)){
  if(result.runId)resultIndex.set(result.runId,resultIndex.has(result.runId)?null:result)
 }
 const actual=uniqueIndex(runtimeRows({...m,runs:[...runs.values()],evidence:[...context.evidenceById.values()]}))
 context.technical.set(32,previous.map(check=>{
  if(check.level!=='verified')return check
  const run=runs.get(check.id),result=resultIndex.get(check.id)
  const matches=reports.has(check.id)&&run&&result&&knownCases.has(run.caseId)&&context.targetIds.has(result.platformId)&&
   result.caseId===run.caseId&&run.result==='passed'&&result.result==='passed'&&
   ['platformId','device','environment','revision'].every(k=>result[k]==null||result[k]===run[k])
  if(!matches)return {id:check.id,level:'unknown',reason:'Run identity or target scope unavailable'}
  // Equal device and environment do not make another screen's evidence
  // transferable. Retain the case-ID convention of metadata-only snapshots.
  const test=cases.get(run.caseId)
  const target=text(test?.targetId)||run.caseId
  const proofMatches=run.evidenceIds.some(id=>context.evidenceById.get(id)?.targetId===target)
  const disputed=runIssues&&Object.hasOwn(runIssues,run.id)&&list(runIssues[run.id]).length
  if(!proofMatches||disputed||declared.has(run.caseId)&&!test||list(result.conflictIds).length||list(result.ambiguousRevisionIds).length)
   return {id:check.id,level:'review',reason:'Case identity, target evidence or run result requires review'}
  return actual.get(check.id)??{id:check.id,level:'unknown',reason:'No matching execution evidence'}
 }))
}

export function workspaceContext(model,options={}){
 const input=model&&typeof model==='object'&&!Array.isArray(model)?model:{}
 const {m,source,features,ambiguousFeatures}=modelFor(input)
 const c=m.content
 // Keep the recorded revision visible for diagnosis, but never let edges or
 // a previous integrity verdict leak into projections of another snapshot.
 // modelFor copied the content container, so the loader retains its index.
 const registryRevision=text(c.registry?.revision)
 const revision=text(c.revision)||registryRevision
 const registryMismatch=!!registryRevision&&registryRevision!==revision
 if(registryMismatch)c.registry={
  revision:registryRevision,previous:text(c.registry.previous),
  integrity:{state:'Stale'},issues:['Registry revision differs from project snapshot']
 }
 // A caller may already have loaded Studio's local document catalog. Do not
 // mix a foreign or outdated catalog with the current project's metadata.
 const supplied=options?.documentIndex??input.documentIndex??c.documentIndex
 const catalogMismatch=!!supplied&&(
  supplied.projectId!=null&&supplied.projectId!==text(input.id)||
  supplied.revision!=null&&supplied.revision!==revision)
 const documentIndex=catalogMismatch?undefined:supplied
 const targets=uniqueIndex(m.targets),targetIds=new Set(targets.keys())
 const environments=uniqueIndex(m.environments),evidenceById=uniqueIndex(m.evidence)
 const technical=new Map()
 for(const group of rows(c.technical)){
  if(group.point==null)continue
  if(!technical.has(group.point))technical.set(group.point,[])
  const bucket=technical.get(group.point)
  for(const row of rows(group.items))bucket.push(row)
 }
 const runIds=new Set(uniqueIndex(m.runs).keys())
 const caseIds=ids(rows(m.cases).map(t=>t.id),Object.keys(c.testing?.caseInfo||{}))
 const context={input,source,features,ambiguousFeatures,documentIndex,catalogMismatch,registryMismatch,
  eventIndex:workspaceEvents(input,m),
  duplicates:list(source).length!==features.length,
  tasks:uniqueIndex(m.tasks),targets,targetIds,environments,environmentFor:environmentLookup(environments,targetIds),
  caseIds,runIds,evidenceById,evidence:evidenceRows(m,evidenceById),technical,...savedReview(m.review)}
 reconcileRuntimes(m,context)
 return {m,context}
}
