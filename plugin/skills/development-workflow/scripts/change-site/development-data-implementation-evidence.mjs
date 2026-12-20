import {list,rows,safeText,uniqueIndex,validDate} from './workspace-data-shared.mjs'
import {cleanIds,ref} from './development-data-context.mjs'
import {batchEvidence} from './workflow-batch.mjs'
import {evidenceDenied} from './development-data-task-evidence.mjs'
import {taskAttempts} from './development-data-focus.mjs'
import {planText,check} from './development-data-planning-checks.mjs'

const restricted=row=>!row||row.private||row.shared===false||row.canReadEvidence===false||row.evidenceAccess==='denied'
const failed=r=>['failed','blocked'].includes(r.result)
const signature=r=>JSON.stringify([r.caseId,r.platformId??null,r.device??null,r.environment??null])

// Associate proofs by explicit task/run identity. Shared cases and isolated
// runs without an attempt stay inspectable in D03-B, outside the active result.
export function implementationLedger(ctx,work,tasks,proofs,issues){
 const ledger=new Map(),owners=new Map(),runOwners=new Map()
 const runs=uniqueIndex(ctx.input.runs),cases=uniqueIndex(ctx.input.cases),artifacts=uniqueIndex(ctx.input.evidence)
 const visible=new Map(),perRun=new Map(),byTask=new Map()
 const add=(map,key,value)=>map.set(key,map.has(key)?null:value)
 for(const task of ctx.tasks.values()){
  for(const id of task.caseIds)add(owners,id,task.id)
  for(const id of cleanIds(ctx.original.get(task.id)?.runIds))add(runOwners,id,task.id)
 }
 for(const task of tasks){
  const raw=ctx.original.get(task.id)
  if(evidenceDenied(ctx,raw)||restricted(raw))continue
  const history=taskAttempts(raw,task,work).filter(a=>!restricted(a))
  const current=raw.activeAttemptId??(history.length===1&&list(raw.attempts).length===1?history[0].id:null)
  ledger.set(task.id,{task,raw,attempts:uniqueIndex(history),current,proofs:[],latest:null})
 }
 for(const proof of proofs){
  const run=runs.get(proof.runId)
  if(restricted(run)||restricted(artifacts.get(proof.ref.id))||restricted(cases.get(run.caseId))||
   run.changeId!=null&&run.changeId!==work.id)continue
  if(!perRun.has(run.id))perRun.set(run.id,[])
  perRun.get(run.id).push(proof)
 }
 for(const [id,run] of runs){
  if(restricted(run)||restricted(cases.get(run.caseId))||run.changeId!=null&&run.changeId!==work.id)continue
  const taskId=run.taskId??(runOwners.has(id)?runOwners.get(id):owners.get(run.caseId))
  const entry=ledger.get(taskId)
  if(!entry||!entry.task.caseIds.includes(run.caseId))continue
  const attempt=entry.attempts.get(run.attemptId)
  if(run.attemptId!=null&&!attempt||attempt?.revision&&attempt.revision!==run.revision||
   attempt?.platformId&&attempt.platformId!==run.platformId||
   entry.task.targets.length&&!entry.task.targets.some(t=>t.platformId===run.platformId))continue
  visible.set(id,run)
  byTask.set(id,taskId)
  const compatible=run.attemptId===entry.current||!list(entry.raw.attempts).length&&run.attemptId==null
  const history=!compatible||!ctx.snapshot.testingRevision||ctx.snapshot.testingRevision!==run.revision
  const linked=perRun.get(id)??[]
  const fallback={ref:ref('run',id),runId:id,caseId:run.caseId,attemptId:safeText(run.attemptId),
   at:validDate(run.at),result:safeText(run.result),validity:'unverified',target:null}
  for(const p of linked.length?linked:[fallback]){
   const proof={...p,historical:history,contextOnly:history||p.validity!=='current'}
   entry.proofs.push(proof)
   if(!history&&p.at&&(!entry.latest||Date.parse(p.at)>Date.parse(entry.latest.at)||
    Date.parse(p.at)===Date.parse(entry.latest.at)&&failed(p)))entry.latest=proof
  }
 }
 const batch=projectBatches(ctx,work,ledger,visible,byTask,issues)
 const repairs=repairHistory(ctx,ledger,cases,batch)
 return {ledger,batch,repairs}
}

function projectBatches(ctx,work,ledger,runs,byTask,issues){
 const m=ctx.input,testing=m.testing?.batches!=null?m.testing:m.content?.testing
 const raw=rows(testing?.batches)
 const known=uniqueIndex(raw),out=[],latest=new Map()
 for(const b of raw){
  if(restricted(b)||b.changeId!=null&&b.changeId!==work.id)continue
  const taskIds=cleanIds(b.taskIds),runIds=cleanIds(b.runIds)
  if(!taskIds.some(id=>ledger.has(id)))continue
  if(!safeText(b.id)||!known.has(b.id)||!taskIds.every(id=>ledger.has(id)&&
   (b.changeId===work.id||ctx.owners.get(id)?.size===1))||taskIds.length!==list(b.taskIds).length){
   issues.push(check('batch-scope','A batch is ambiguous or outside this development.'))
   continue
  }
  const revision=safeText(b.revision),completedAt=validDate(b.completedAt)
  const members=runIds.filter(id=>runs.has(id)&&taskIds.includes(byTask.get(id))&&
   (b.attemptId==null||runs.get(id).attemptId===b.attemptId)&&runs.get(id).revision===revision)
  const gaps=[]
  if(!revision||!completedAt||!members.length||members.length!==list(b.runIds).length)
   gaps.push(check('batch-context','A batch run, revision or completion declaration cannot be matched.'))
  const row={id:b.id,taskIds,runIds:members,revision,completedAt,issues:gaps,status:'review',
   failedRunIds:members.filter(id=>failed(runs.get(id))),current:false}
  out.push(row)
  for(const id of taskIds){
   const old=latest.get(id)
   if(!old||completedAt&&(!old.completedAt||Date.parse(completedAt)>Date.parse(old.completedAt)))latest.set(id,row)
  }
 }
 // Delegate the actual target and chronology check to the same browser-safe
 // validator as phase-review. Do not infer a batch from individual passes.
 const outstanding=new Map()
 out.sort((a,b)=>(Date.parse(a.completedAt)||0)-(Date.parse(b.completedAt)||0))
 for(const row of out){
  const needs=new Set(),covered=new Set()
  for(const id of row.taskIds)for(const key of outstanding.get(id)??[])needs.add(key)
  for(const id of row.runIds){
   const run=runs.get(id)
   if(run.result==='passed')covered.add(signature(run))
   const entry=ledger.get(byTask.get(id))
   if(list(entry.raw.attempts).length&&(!entry.current||run.attemptId!==entry.current))
    row.issues.push(check('batch-attempt','An earlier attempt cannot validate the active task.'))
  }
  if([...needs].some(key=>!covered.has(key)))row.issues.push(check('batch-rerun','Repeat every target from the failed batch.'))
  row.current=row.taskIds.every(id=>latest.get(id)===row)&&!!row.revision&&row.revision===ctx.snapshot.testingRevision
  if(row.failedRunIds.length){
   row.status='blocked'
   for(const id of row.taskIds)outstanding.set(id,new Set([...needs,...row.runIds.map(k=>signature(runs.get(k)))]))
  }else if(!row.current)row.status='historical'
  else if(!row.issues.length){
   const caseIds=cleanIds(row.taskIds.flatMap(id=>ledger.get(id).task.caseIds))
   const current=testing.revision===row.revision&&row.runIds.every(id=>ledger.get(byTask.get(id)).proofs.some(p=>
    p.runId===id&&!p.contextOnly&&p.result==='passed'))
   const result=current?batchEvidence({...m,testing,tasks:rows(m.tasks),runs:rows(m.runs),cases:rows(m.cases),
    targets:rows(m.targets),evidence:rows(m.evidence)},null,{taskIds:row.taskIds,changeId:work.id,caseIds}):null
   row.status=result?.status??'review'
   if(row.status!=='ready')row.issues.push(check('batch-evidence',planText(result?.message)||
    'The recorded runs do not establish current evidence for all required targets.'))
  }
 }
 return out
}

function repairHistory(ctx,ledger,cases,batch){
 const repairs=[]
 for(const [taskId,row] of ledger){
  const failures=row.proofs.filter(failed)
  const active=row.attempts.get(row.current)
  if(!failures.length&&!active?.repair&&!row.task.reopened)continue
  const prior=row.attempts.get(active?.priorId)
  const regressionCaseIds=cleanIds(row.raw.regressionCaseIds,active?.regressionCaseIds,
   list(row.raw.replacements).flatMap(r=>list(r?.caseIds)),
   rows(ctx.input.findings).filter(f=>!restricted(f)&&(f.taskId===taskId||list(f.taskIds).includes(taskId))).map(f=>f.regressionCaseId))
   .filter(id=>!restricted(cases.get(id))&&row.task.caseIds.includes(id))
  const rerun=batch.find(b=>b.current&&b.status==='ready'&&b.taskIds.includes(taskId)&&
   failures.length&&failures.every(p=>p.at&&Date.parse(p.at)<Date.parse(b.completedAt)))
  const review=ctx.workspace.quality.scope.phaseReviews.find(r=>r.changeId===row.task.changeId&&r.taskIds.includes(taskId))
  repairs.push({taskId,failed:failures,cause:planText(prior?.cause??row.raw.cause),repair:planText(active?.repair),
   changes:cleanIds(active?.relatedIds,row.raw.relatedIds).map(id=>ref('record',id)),regressionCaseIds,
   rerun:rerun?ref('batch',rerun.id):null,review:safeText(review?.milestone)?ref('milestone',review.milestone):null})
 }
 return repairs
}
