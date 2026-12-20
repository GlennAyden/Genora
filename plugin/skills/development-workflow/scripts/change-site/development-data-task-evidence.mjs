import {availability,list,safeText,uniqueIndex,validDate} from './workspace-data-shared.mjs'
import {cleanIds,intent,ref} from './development-data-context.mjs'
import {taskAttempts} from './development-data-focus.mjs'
import {caseIntent} from './development-data-task-links.mjs'

export function attemptHistory(ctx,task,source,issues){
 const work=ctx.work.get(task.changeId)
 const valid=taskAttempts(source,task,work)
 const index=new Map(valid.map(a=>[a.id,a]))
 const reliable=valid.length===list(source.attempts).length
 if(!reliable)issues.push({code:'attempt-identity',refs:[ref('task',task.id)],
  reason:'Some attempts have ambiguous IDs or belong to a different task or development.'})
 // No array order, run timestamp or lexicographical ID determines a current attempt.
 const latestAttemptId=index.has(source.activeAttemptId)?source.activeAttemptId:
  source.activeAttemptId==null&&reliable&&valid.length===1?valid[0].id:null
 if((source.activeAttemptId!=null||valid.length)&&!latestAttemptId)
  issues.push({code:'attempt-current',refs:[],reason:'The current attempt cannot be determined.'})
 const requested=ctx.options.attempt??latestAttemptId
 const selected=index.get(requested)
 if(requested!=null&&!selected)issues.push({code:'attempt-selection',refs:[],
  reason:'That attempt is unavailable for this task.'})
 const attempts=valid.map(a=>{
  const prior=index.get(a.priorId)
  const priorId=prior&&prior!==a?prior.id:null
  if(a.priorId!=null&&!priorId)issues.push({code:'attempt-prior',reason:'The previous attempt is unavailable.',refs:[ref('attempt',a.id)]})
  return {id:a.id,taskId:task.id,at:validDate(a.at),revision:safeText(a.revision),status:safeText(a.status),
   cause:safeText(a.cause),repair:safeText(a.repair),summary:safeText(a.summary),priorId,current:a.id===latestAttemptId,
   proofs:[],destination:intent('task-detail',{...task.destination.params,attempt:a.id})}
 })
 return {attempts,selected,selectedAttemptId:selected?.id??null,latestAttemptId}
}

const denied=row=>row?.canReadEvidence===false||row?.evidenceAccess==='denied'
export function evidenceDenied(ctx,source){
 return denied(ctx.options)||denied(source)||denied(ctx.input.content?.development)
}

function runTarget(ctx,run){
 const platformId=safeText(run.platformId)
 if(platformId&&!ctx.targets.has(platformId))return null
 return {platformId,name:safeText(ctx.targets.get(platformId)?.name)||platformId,
  device:safeText(run.device),environment:safeText(run.environment),revision:safeText(run.revision)}
}

// A run can document an outcome even if no usable artifact exists. It never
// creates an attempt. Test cases inherited only via a feature are excluded.
export function taskEvidence(ctx,task,source,history,proofs,issues){
 const unassignedProofs=[]
 if(evidenceDenied(ctx,source))return {unassignedProofs,state:'denied'}
 const {quality}=ctx.workspace
 const attempts=new Map(history.attempts.map(a=>[a.id,a]))
 const index=uniqueIndex(ctx.input.runs),cases=uniqueIndex(ctx.input.cases)
 const artifacts=uniqueIndex(ctx.input.evidence)
 const byRun=new Map()
 for(const p of proofs){
  if(!byRun.has(p.runId))byRun.set(p.runId,[])
  byRun.get(p.runId).push(p)
 }
 const required=new Set(task.caseIds)
 const ownsRun=new Set(cleanIds(source.runIds))
 const requested=new Set(cleanIds(source.evidenceIds))
 const shared=new Set()
 for(const other of ctx.tasks.values())if(other.id!==task.id)
  for(const key of other.caseIds)if(required.has(key))shared.add(key)
 let partial=false,restricted=false,count=0
 for(const run of quality.runs){
  const raw=index.get(run.id)
  if(!raw||!safeText(run.id)||!safeText(run.caseId)||!cases.has(run.caseId))continue
  if(raw.taskId!=null&&raw.taskId!==task.id||raw.changeId!=null&&raw.changeId!==task.changeId)continue
  const direct=raw.taskId===task.id||ownsRun.has(run.id)
  if(!direct&&!required.has(run.caseId)&&!run.evidenceIds.some(id=>requested.has(id)))continue
  const target=runTarget(ctx,run)
  if(denied(raw)){restricted=true;continue}
  const candidate=attempts.get(raw.attemptId)
  const bound=candidate&&(direct||required.has(run.caseId)&&!shared.has(run.caseId))
  const attempt=bound?candidate:null
  if(raw.attemptId!=null&&!attempt)partial=true
  const route=target?caseIntent(run.caseId,target.platformId,target.environment):null
  const available=byRun.get(run.id)||[]
  const missing=cleanIds(run.evidenceIds).filter(id=>!available.some(p=>p.ref.id===id))
  const incomplete=!available.length||missing.length>0
  if(incomplete)partial=true
  const entries=incomplete?[...available,{ref:ref('run',run.id),caseId:run.caseId,runId:run.id,
   result:safeText(run.result),target,at:validDate(run.at),validity:'unverified',
   reason:'The recorded result has no matching evidence.'}]:available
  for(const p of entries){
   if(p.ref.kind==='evidence'&&denied(artifacts.get(p.ref.id))){restricted=true;continue}
   const mismatch=!target||!!attempt?.revision&&attempt.revision!==target.revision||
    task.targets.length>0&&!task.targets.some(t=>t.platformId===target.platformId)
   const historical=!!attempt&&!attempt.current
   const contextOnly=!attempt||historical||mismatch||!required.has(run.caseId)
   const validity=mismatch?'mismatch':p.validity
   const proof={...p,attemptId:attempt?.id??null,validity,historical,contextOnly,destination:route,
    reason:mismatch?'The result belongs to a different revision or platform.':p.reason}
   if(attempt)attempt.proofs.push(proof)
   else unassignedProofs.push(proof)
   if(p.ref.kind==='evidence')requested.delete(p.ref.id)
   count++
  }
 }
 if(requested.size)partial=true
 if(partial)issues.push({code:'task-proof',reason:'Some results lack evidence or an unambiguous attempt.',refs:[]})
 const waiting=['cases','runs','evidence'].some(k=>quality.availability[k]==='pending')
 const state=restricted&&!count?'denied':waiting&&!count?'pending':partial||restricted||waiting?'partial':
  count?'ready':availability(Array.isArray(ctx.input.runs)?[]:null)
 return {unassignedProofs,state}
}

// Use only results from the latest recorded attempt. Each required environment
// must match separately. A newer failure or conflicting run blocks an old pass.
export function remainingCases(ctx,task,current){
 const out=[]
 for(const caseId of task.caseIds){
  const envs=ctx.workspace.quality.results.filter(r=>r.caseId===caseId&&r.required)
  const targets=envs.length?envs:task.targets.length?task.targets:[{}]
  for(const target of targets){
   const proofs=(current?.proofs||[]).filter(p=>p.caseId===caseId&&
    ['platformId','device','environment'].every(k=>target[k]==null||target[k]===p.target?.[k]))
   const latest=proofs.reduce((at,p)=>Math.max(at,Date.parse(p.at)),-Infinity)
   const recent=proofs.filter(p=>Date.parse(p.at)===latest)
   const ok=recent.length&&(!target.result||target.result==='passed')&&!target.missingRun&&!target.missingPlatform&&!target.issues?.length&&!target.conflictIds?.length&&
    !target.ambiguousRevisionIds?.length&&(!target.revision||target.revision===ctx.snapshot.testingRevision)&&
    recent.every(p=>!p.contextOnly&&p.validity==='current'&&p.result==='passed'&&(!target.runId||target.runId===p.runId))
   if(!ok)out.push({caseId,platformId:target.platformId??null,environment:target.environment??null})
  }
 }
 return out
}

export function taskBatch(ctx,task,current,declaredBatch){
 const [batchId]=cleanIds([declaredBatch])
 if(!batchId||!current?.current)return null
 const records=ctx.input.testing?.batches??ctx.input.content?.testing?.batches
 const batch=uniqueIndex(records).get(batchId)
 if(!batch||!ctx.snapshot.testingRevision||batch.revision!==ctx.snapshot.testingRevision||!list(batch.taskIds).includes(task.id)||
  batch.changeId!=null&&batch.changeId!==task.changeId||batch.attemptId!=null&&batch.attemptId!==current.id||
  !validDate(batch.completedAt))return null
 const runs=uniqueIndex(ctx.input.runs)
 const ids=cleanIds(batch.runIds)
 const tied=current.proofs.some(p=>ids.includes(p.runId)&&!p.contextOnly)
 return tied&&ids.length===list(batch.runIds).length&&ids.every(id=>{
  const run=runs.get(id)
  return run&&run.revision===batch.revision&&validDate(run.at)&&Date.parse(run.at)<=Date.parse(batch.completedAt)
 })?batch.id:null
}
