import {packageId} from './package-alias.mjs'
import {taskStatus} from './task-state.mjs'
import {applyTestNeeds} from './workflow-case-scope.mjs'
import {caseRows,afterInstant} from './target-evidence.mjs'

const rows=value=>Array.isArray(value)?value:[]
const valid=id=>typeof id==='string'&&/^[\w-]{1,160}$/.test(id)
const keys=ids=>Array.isArray(ids)&&ids.length>0&&ids.every(valid)&&new Set(ids).size===ids.length
const date=value=>typeof value==='string'&&/T.*(?:Z|[+-]\d\d:\d\d)$/i.test(value)?Date.parse(value):NaN
const byId=list=>new Map(rows(list).filter(x=>valid(x?.id)).map(x=>[x.id,x]))
const scope=r=>JSON.stringify([r.caseId,r.platformId,r.device,r.environment])
const declared=b=>valid(b?.id)&&keys(b.taskIds)&&keys(b.runIds)&&typeof b.revision==='string'&&b.revision.trim()&&
 Number.isFinite(date(b.completedAt))&&(b.changeId===undefined||packageId(b.changeId))
const remedy='Record a complete batch after implementation or repair, with the current revision and evidence for every required target.'

// The clock and grouping are author declarations. This check cannot observe
// an agent, infer a batch from isolated runs, or certify runtime behavior.
export function batchEvidence(m,inv,{taskIds,caseIds,featureIds,changeId,aliases=[],phase=false,separate=new Set()}={}){
 const ids=new Set([changeId,...aliases].filter(Boolean))
 const matches=id=>ids.has(id)||typeof id==='string'&&id.toLowerCase()===changeId?.toLowerCase()
 const tasks=byId(m.tasks),cases=byId(m.cases),runs=byId(m.runs)
 const features=new Set(rows(featureIds)),explicit=new Set(rows(taskIds))
 const selected=new Set(explicit),problems=new Set(),issues=new Set(),latest=new Map()
 let blocked=false,completedAt=0,lastRunAt=0
 const mark=(message,id,hard=false)=>{
  problems.add(message)
  if(valid(id))issues.add(id)
  if(hard)blocked=true
 }
 const summary=(status,message,action=remedy)=>({status,message,action,
  ids:[...(issues.size?issues:selected)].filter(valid).slice(0,48),
  batchIds:[...new Set([...latest.values()].map(b=>b.id))].slice(0,48),...(phase?{completedAt,lastRunAt}:{})})
 if(taskIds===undefined){
  const event=rows(m.events).find(e=>matches(e.id))
  for(const t of tasks.values())if(changeId?event?.affectedIds?.includes(t.id):
   !features.size||rows(t.featureIds).some(id=>features.has(id)))selected.add(t.id)
 }
 for(const id of selected){
  const t=tasks.get(id)
  if(!t)mark('Unknown task',id)
  else if(taskStatus(t)==='Cancelled')selected.delete(id)
  else{
   if(taskStatus(t)!=='Done')mark('Task completion pending',id,taskStatus(t)==='Blocked')
   for(const f of rows(t.featureIds))features.add(f)
  }
 }
 if(!selected.size)return summary('not applicable','No active task in this scope.','Review change-level evidence if applicable.')
 const batches=m.testing?.batches
 if(batches===undefined||Array.isArray(batches)&&!batches.length)
  return summary(blocked?'blocked':'unknown','No batch declaration is available for the selected work.')
 if(!Array.isArray(batches)||!batches.every(declared)||new Set(batches.map(b=>b.id)).size!==batches.length)
  return summary('review','Unrecognized or ambiguous batch records. Preserve the originals and inspect their format.')
 const revision=m.testing?.revision
 if(typeof revision!=='string'||!revision.trim())mark('Current revision not declared')
 const index=new Map(),runOwners=new Map()
 for(const b of batches){
  for(const id of b.taskIds)if(selected.has(id)){
   if(!index.has(id))index.set(id,[])
   index.get(id).push(b)
  }
  for(const id of b.runIds)runOwners.set(id,runOwners.has(id)?null:b.id)
 }
 const required=new Set(rows(caseIds))
 for(const id of selected){
  const all=index.get(id)||[]
  const conflicting=changeId&&(all.some(b=>b.changeId&&!matches(b.changeId))||
   rows(m.events).some(e=>!matches(e.id)&&e.affectedIds?.includes(id)))
  const history=all.filter(b=>!changeId||matches(b.changeId)||!b.changeId&&explicit.has(id)&&!conflicting)
   .sort((a,b)=>date(b.completedAt)-date(a.completedAt))
  const [batch,prior]=history
  if(!batch){mark('Missing task batch',id);continue}
  if(prior&&date(prior.completedAt)===date(batch.completedAt))mark('Ambiguous latest batch',id)
  latest.set(id,batch)
  completedAt=Math.max(completedAt,date(batch.completedAt))
  // A repair cannot silently drop the other tests from a failed batch.
  if(prior&&prior.runIds.some(key=>['failed','blocked'].includes(runs.get(key)?.result)))
   for(const key of prior.runIds){
    const r=runs.get(key)
    if(!r){mark('Missing prior run',id);continue}
    if(date(r.at)>=date(batch.completedAt))mark('Repair declaration overlaps the failed batch',id,true)
    if(prior.taskIds.length===1||prior.taskIds.every(t=>selected.has(t)))required.add(r.caseId)
   }
 }
 const content=m.content||{},testing=content.testing||{}
 applyTestNeeds(m,{testing,selected,tasks,cases,features,phase,required,separate,mark})
 const groups=new Map()
 for(const c of cases.values()){
  const direct=[c.targetId,...rows(c.relatedIds)].filter(id=>selected.has(id))
  const owners=rows(testing.caseInfo?.[c.id]?.featureIds)
  if(direct.length||caseIds===undefined&&owners.some(f=>features.has(f)))required.add(c.id)
  if(required.has(c.id)){
   const specific=[...selected].filter(id=>rows(tasks.get(id)?.criterionIds).some(ac=>rows(c.criterionIds).includes(ac)))
   const linked=direct.length?direct:specific.length||phase?specific:[...selected].filter(id=>tasks.get(id)?.featureIds?.some(f=>owners.includes(f)))
   groups.set(c.id,linked.length?linked:[...selected])
  }
 }
 if(!required.size)mark('Required test scope unknown')
 const results=new Map(rows(content.environmentResults).map(r=>[scope(r),r]))
 const forCase=caseRows(m),recorded=new Map(),proofs=byId(m.evidence)
 for(const b of new Set(latest.values())){
  if(revision!==b.revision)mark('Batch revision is not current')
  const covered=new Set()
  if(b.taskIds.some(id=>!tasks.has(id)))mark('Unrecognized task in batch')
  for(const id of b.runIds){
   const r=runs.get(id)
   if(!r||!cases.has(r.caseId)){mark('Missing run or case',id);continue}
   if(runOwners.get(id)!==b.id)mark('Run reused across batches',id)
   if(!Number.isFinite(date(r.at))||!afterInstant(r.at,b.completedAt))mark('Run not after declared completion',id,true)
   if(r.revision!==b.revision)mark('Mixed run revisions',id,true)
   // A historical reference may accompany a rerun, but cannot certify it alone.
   const currentArtifact=rows(r.evidenceIds).some(key=>{
    const e=proofs.get(key)
    return e&&afterInstant(e.at,b.completedAt)&&e.targetId===cases.get(r.caseId).targetId&&
     e.revision===r.revision&&e.environment===r.environment&&
     e.device===r.device&&e.platformId===r.platformId
   })
   if(!currentArtifact)mark('Missing fresh batch evidence for this target',id)
   if(r.result!=='passed')mark('Unsuccessful declared run',id,['failed','blocked'].includes(r.result))
   if(testing.runIssues?.[id]?.length||!rows(r.evidenceIds).length||!rows(r.evidenceIds).every(e=>content.evidenceState?.[e]==='Valid'))
    mark('Missing, stale or mismatched proof',id)
   if(required.has(r.caseId)){
    covered.add(scope(r))
    lastRunAt=Math.max(lastRunAt,date(r.at)||0)
   }
  }
  if(!covered.size)mark('No in-scope cases in batch')
  recorded.set(b,covered)
 }
 for(const id of required){
  const c=cases.get(id)
  if(!c){mark('Required case missing',id);continue}
  if(testing.caseInfo?.[id]?.sourceSignal==='empty'||testing.caseInfo?.[id]?.status==='Berkas belum terkonfirmasi')mark('Test source unavailable',id)
  const targets=forCase(c).filter(x=>x.required)
  if(!targets.length)mark('No required execution target',id)
  for(const target of targets){
   if(target.ambiguousRevisionIds){
    mark('Cannot identify the applicable revision for concurrent results',id)
    for(const runId of target.ambiguousRevisionIds)issues.add(runId)
    continue
   }
   if(target.conflictIds){
    mark('Conflicting results with the same timestamp',id,true)
    for(const runId of target.conflictIds)issues.add(runId)
    continue
   }
   const key=scope({...target,caseId:id}),observed=results.get(key)
   if(!target.run||!observed||observed.runId!==target.run.id||observed.result!=='passed'||!observed.required)
    mark('Required target result is not current and passing',id,['failed','blocked'].includes(target.run?.result))
   let current=false
   for(const task of groups.get(id)){
    const batch=latest.get(task)
    if(!recorded.get(batch)?.has(key))mark('Latest batch omits a required target',id)
    if(target.run&&batch?.runIds.includes(target.run.id))current=true
   }
   if(!current)mark('Latest result outside task batch',id)
  }
 }
 if(problems.size)return summary(blocked?'blocked':'review',[...problems].join('. ')+'.')
 return summary('ready','Current evidence covers the declared task batches and required targets after recorded completion.',
  'Keep the declarations and run history. This check compares recorded times only.')
}
