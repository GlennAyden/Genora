import {list,rows,safeText,uniqueIndex,validDate} from './workspace-data-shared.mjs'
import {cleanIds,intent,ref,targetFor} from './development-data-context.mjs'
import {criterionStatus} from './development-data-requirements-checks.mjs'
import {planText,check} from './development-data-planning-checks.mjs'
import {evidenceDenied} from './development-data-task-evidence.mjs'
import {caseIntent} from './development-data-task-links.mjs'

const allowed=r=>r&&!r.private&&r.shared!==false&&r.canReadEvidence!==false&&r.evidenceAccess!=='denied'
const matches=(a,b)=>['platformId','device','environment'].every(k=>b[k]==null||a?.[k]===b[k])
const typeOf=test=>test?.kind==='manual'?'manual':test?.kind==='contract'?'contract':
 test?.runtime===true||test?.kind==='runtime'?'runtime':'test'
const reasons={
 Passed:'Current evidence supports this check.',Failed:'A required result failed.',Blocked:'A required check is blocked.',
 'Needs review':'Review the result and its supporting evidence.','Not run':'No matching run is recorded.',
 'Test needed':'No test is mapped to this criterion.',Unknown:'The available records do not establish coverage.'
}
const indexed=records=>{
 const map=new Map()
 for(const r of rows(records)){
  if(!map.has(r.caseId))map.set(r.caseId,[])
  map.get(r.caseId).push(r)
 }
 return key=>map.get(key)??[]
}

export function validationCriteria(ctx,requirements,road,asOf){
 const m=ctx.input,{testingRevision:revision}=ctx.snapshot
 const source=uniqueIndex(m.criteria),cases=uniqueIndex(m.cases),tasks=uniqueIndex(road.tasks)
 const runs=uniqueIndex(m.runs),artifacts=uniqueIndex(m.evidence)
 const environments=indexed(m.content?.environmentResults),history=indexed(ctx.workspace.quality.runs)
 const denied=evidenceDenied(ctx)
 function assess(c,item,raw){
  const {caseId,target,runId}=item
  const test=cases.get(caseId),run=runs.get(runId)
  const limits=[]
  const add=(code,reason)=>limits.push(check(code,reason,[ref('criterion',c.id)]))
  const required=caseId?environments(caseId).filter(r=>r.required!==false&&matches(r,target)):[]
  const hidden=denied||caseId!=null&&(!allowed(test)||runId!=null&&!allowed(run))
  const proofs=hidden?[]:item.proofs.filter(p=>allowed(artifacts.get(p.ref.id))&&allowed(runs.get(p.runId)))
  const current=[],prior=[]
  const build=safeText(run?.build)
  const wanted=safeText(required[0]?.build??raw.requiredBuild??test?.requiredBuild)
  const stale=!!run&&(!revision||run.revision!==revision||asOf&&Date.parse(run.at)<Date.parse(asOf))
  const wrongOwner=run&&(run.changeId!=null&&run.changeId!==requirements.work.id||
   run.taskId!=null&&!c.taskIds.includes(run.taskId)||run.attemptId!=null&&run.taskId!=null&&
   ctx.original.get(run.taskId)?.activeAttemptId!=null&&ctx.original.get(run.taskId).activeAttemptId!==run.attemptId)
  const wrongBuild=wanted&&build!==wanted
  for(const p of proofs){
   const sourceRun=runs.get(p.runId)
   if(sourceRun.changeId!=null&&sourceRun.changeId!==requirements.work.id||
    sourceRun.taskId!=null&&!c.taskIds.includes(sourceRun.taskId))continue
   const e=artifacts.get(p.ref.id)
   const artifactBuild=safeText(e?.build)
   const wrong=wrongBuild||artifactBuild&&build&&artifactBuild!==build||wanted&&artifactBuild!==wanted
   const expired=stale||asOf&&Date.parse(e.at)<Date.parse(asOf)
   const valid=runId===p.runId&&!wrongOwner&&!wrong&&!expired&&p.validity==='current'&&matches(p.target,target)
   if(valid)current.push(p)
   else prior.push({...p,validity:wrong||wrongOwner?'mismatch':expired?'stale':p.validity,contextOnly:true})
  }
  let state=item.status
  if(hidden)add('restricted','Evidence is unavailable with the current access.')
  else if(caseId){
   if(wrongOwner)add('scope','The run belongs to another task, attempt or development.')
   if(wrongBuild)add('build','The required build is missing or differs from the tested build.')
   if(stale)add('expired','The run predates this revision or the latest phase review.')
   if(required.some(r=>r.result==='passed'&&!r.runId))add('missing-run','The reported outcome has no linked run.')
   if(!run&&required.some(r=>r.runId))add('missing-run','The declared run is missing or cannot be resolved.')
   if(!run&&history(caseId).some(r=>!matches(r,target)))add('wrong-target','Available results cover a different target, device or environment.')
   if(run&&!matches(run,target))add('wrong-target','The run is from another target or environment.')
   if(run&&!stale&&!wrongOwner&&(!current.length||current.length!==list(run.evidenceIds).length)){
    const mismatched=prior.some(p=>p.runId===runId&&p.validity==='mismatch')
    add(mismatched?'mismatch':'missing-proof',mismatched?'The evidence does not match the case, target or build.':
     'The result lacks complete, current evidence.')
   }
   if(state==='Passed'&&!current.length&&!limits.length)add('missing-proof','The passing result cannot be verified.')
  }
  if(hidden||wrongOwner||stale||wrongBuild||state==='Passed'&&limits.length)state='Needs review'
  if(state!=='Passed'&&!limits.length)add(caseId?'result':'mapping',reasons[state]||reasons.Unknown)
  const reason=limits[0]?.reason??reasons[state]
  return {criterionId:c.id,caseId,target,required:true,state,status:state,reason,current,prior,limits,
   runId:hidden?null:runId,result:hidden?null:item.result,build:hidden?null:build,revision:hidden?null:item.revision,
   at:hidden?null:validDate(item.at),kind:item.kind,method:typeOf(test),destination:hidden?null:item.destination}
 }

 return requirements.criteria.map(c=>{
  const raw=source.get(c.id)??{}
  const exemption=planText(raw.exclusionReason)
  const excluded=raw.required===false&&!!exemption
  const assessments=c.checks.map(item=>assess(c,item,raw))
  // Older catalogs may only declare device targets on the case. A missing
  // target must remain visible even before an environment result is loaded.
  for(const caseId of c.caseIds){
   const test=cases.get(caseId)
   for(const entry of rows(test?.targets)){
    const key=safeText(entry.targetId??entry.platformId)
    if(!key||entry.required===false||list(raw.targetIds).length&&!raw.targetIds.includes(key))continue
    const target={...targetFor(ctx.targets,key),platformId:key,device:safeText(entry.device),environment:safeText(entry.environment)}
    if(assessments.some(a=>a.caseId===caseId&&matches(a.target,target)))continue
    const item={caseId,target,proofs:[],status:'Not run',kind:safeText(test?.kind),runId:null,result:null,at:null,
     revision:null,destination:ctx.targets.has(key)?caseIntent(caseId,key,target.environment):null}
    assessments.push(assess(c,item,raw))
   }
  }
  if(!assessments.length){
   for(const target of c.targets.length?c.targets:[{}])assessments.push(assess(c,{caseId:null,target,
    proofs:[],kind:c.kind,status:c.status,runId:null,result:null,at:null,revision:null,destination:c.actions.quality},raw))
  }
  const state=excluded?'Excluded':raw.required===false?'Needs review':criterionStatus(assessments)
  const reason=excluded?exemption:raw.required===false?'Record the reason for the exclusion.':
   assessments.find(a=>a.state===state)?.reason??reasons[state]
  const links=c.taskIds.flatMap(id=>{
   const task=tasks.get(id)
   if(!task||task.changeId!==requirements.work.id||task.status==='Cancelled')return []
   const destinations=c.targets.length?c.targets:[null]
   return destinations.filter(t=>!t||!task.targets.length||task.targets.some(k=>k.platformId===t.platformId))
    .map(target=>({criterionId:c.id,taskId:id,attemptId:task.attemptId,target,reason,title:task.title,
     destination:task.destination,implementation:intent('implementation',task.destination.params)}))
  })
  const {checks:sourceChecks,proofs:sourceProofs,...criterion}=c
  return {...criterion,state,status:state,reason,required:!excluded,exclusionReason:excluded?exemption:null,
   assessments:assessments.map(a=>({...a,required:!excluded})),
   repairLinks:links,targets:cleanIds(c.targets.map(t=>t.platformId),assessments.map(a=>a.target.platformId))
    .map(id=>targetFor(ctx.targets,id)||{platformId:id,name:id,unavailable:true})}
 })
}
