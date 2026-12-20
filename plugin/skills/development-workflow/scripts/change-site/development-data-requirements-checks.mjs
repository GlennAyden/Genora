import {groupIds,rows,safeText,uniqueIndex} from './workspace-data-shared.mjs'
import {cleanIds,intent,targetFor} from './development-data-context.mjs'
import {caseIntent} from './development-data-task-links.mjs'

export const validationIntent=(change,criterion,target)=>change?
 intent('final-validation',{change,criterion,target}):null
const severity=['Failed','Blocked','Needs review','Unknown','Not run','Test needed','Passed']
const aggregate=checks=>severity.find(state=>checks.some(c=>c.status===state))??'Unknown'
export {aggregate as criterionStatus}
const matches=(row,target)=>['platformId','device','environment'].every(k=>target?.[k]==null||row?.[k]===target[k])
const title=value=>value?value[0].toUpperCase()+value.slice(1):null
function bucket(items,key){
 const buckets=new Map()
 for(const item of items){
  const k=item[key]
  if(!buckets.has(k))buckets.set(k,[])
  buckets.get(k).push(item)
 }
 return k=>buckets.get(k)??[]
}

function outcome(ctx,run,required,proofs){
 if(!run)return required?.missingRun||required?.runId||proofs.length?'Needs review':
  Array.isArray(ctx.input.runs)&&ctx.workspace.quality.availability.runs!=='partial'?'Not run':'Unknown'
 if(!ctx.snapshot.testingRevision||run.revision!==ctx.snapshot.testingRevision||!run.at||run.issues.length||
  required?.revision&&required.revision!==run.revision||required?.runId&&required.runId!==run.id||
  required?.missingRun||required?.missingPlatform||required?.issues?.length||required?.ambiguousRevisionIds?.length||
  required?.conflictIds?.length)return 'Needs review'
 if(run.result==='failed')return 'Failed'
 if(run.result==='blocked')return 'Blocked'
 if(run.result!=='passed'||required?.result&&required.result!=='passed')return 'Needs review'
 const current=proofs.filter(p=>p.runId===run.id)
 return current.length&&current.length===run.evidenceIds.length&&current.every(p=>p.validity==='current')?'Passed':'Needs review'
}

// Index the shared Quality projection once per change. A target is an explicit
// platform and, when required, a particular device and environment.
export function assessmentIndex(ctx,road,proofs,work,issues){
 const quality=ctx.workspace.quality
 const byCase=bucket(proofs,'caseId'),runs=bucket(quality.runs,'caseId')
 const results=bucket(quality.results.filter(r=>r.required),'caseId')
 const cases=uniqueIndex(ctx.input.cases),rawRuns=uniqueIndex(ctx.input.runs),evidence=uniqueIndex(ctx.input.evidence)
 const own=new Set(work.taskIds)
 const linkedTasks=road.tasks.filter(t=>own.has(t.id))
 const tasks=uniqueIndex(linkedTasks)
 const byCriterion=groupIds(linkedTasks,t=>t.criterionIds)
 const permitted=row=>!!row&&row.private!==true&&row.shared!==false&&row.canReadEvidence!==false
 const canRead=ctx.options.canReadEvidence!==false&&ctx.input.content?.development?.canReadEvidence!==false
 function check(id,caseId,platform,required){
  const platformId=platform?.platformId
  const target={...platform,device:safeText(required?.device),environment:safeText(required?.environment)}
  const history=runs(caseId).filter(r=>matches(r,target))
  const available=canRead&&permitted(cases.get(caseId))&&history.every(r=>permitted(rawRuns.get(r.id)))
  const proof=available?byCase(caseId).filter(p=>matches(p.target,target)&&permitted(evidence.get(p.ref.id))):[]
  // Quality already sorts newest first. Ties cannot be resolved by array order.
  const latest=history[0]
  const ambiguous=history.length>1&&(!latest.at||history.some((r,i)=>i&&(!r.at||Date.parse(r.at)===Date.parse(latest.at))))
  const known=(!platformId||ctx.targets.has(platformId))&&(!latest?.platformId||ctx.targets.has(latest.platformId))
  const run=available&&known&&!ambiguous?latest:null
  const status=!available||!known||ambiguous?'Needs review':outcome(ctx,run,required,proof)
  const kind=title(safeText(cases.get(caseId)?.kind))
  const destination=available&&known?caseIntent(caseId,platformId,target.environment):null
  return {caseId,kind,target,status,proofs:proof,destination,runId:run?.id??null,
   result:run?.result??null,at:run?.at??null,revision:run?.revision??null,build:safeText(rawRuns.get(run?.id)?.build),
   validation:validationIntent(work.id,id,known?platformId:null)}
 }
 return function assess(c,raw,gap){
  const caseIds=c.caseIds.filter(id=>cases.has(id)&&permitted(cases.get(id)))
  const missing=caseIds.length!==c.caseIds.length
  if(missing)issues.push({code:'case-link',reason:'A test case is missing or ambiguous.',refs:[{kind:'criterion',id:c.id}]})
  const taskIds=cleanIds(byCriterion.get(c.id),raw.taskIds).filter(id=>tasks.has(id))
  const linked=taskIds.map(id=>tasks.get(id)).map(t=>({id:t.id,title:t.title,status:t.status,destination:t.destination}))
  const explicit=cleanIds(raw.targetIds,raw.platformIds,[raw.platformId],rows(raw.targets).map(t=>t.platformId??t.targetId))
  const environments=caseIds.flatMap(id=>results(id))
  const platforms=explicit.length?explicit:cleanIds(environments.map(r=>r.platformId),
   caseIds.flatMap(id=>runs(id).map(r=>r.platformId)))
  const targets=platforms.map(id=>targetFor(ctx.targets,id)||{platformId:id,targetId:id,name:id,unavailable:true})
  const checks=[]
  for(const caseId of caseIds){
   for(const target of targets.length?targets:[null]){
    const required=results(caseId).filter(r=>!r.platformId||r.platformId===target?.platformId)
    if(required.length)for(const result of required)checks.push(check(c.id,caseId,target,result))
    else checks.push(check(c.id,caseId,target,null))
   }
  }
  const target=targets.length===1&&!targets[0].unavailable?targets[0].platformId:null
  const status=gap?'Test needed':missing?'Unknown':aggregate(checks)
  const kinds=cleanIds(checks.map(c=>c.kind))
  const kind=gap?'Coverage':kinds.length===1?kinds[0]:null
  const single=checks.length===1?checks[0].destination:null
  const actions={task:linked.length===1?linked[0].destination:null,
   quality:gap?intent('Quality',{tab:'Coverage',item:c.id},'workspace'):single,
   validation:validationIntent(work.id,c.id,target)}
  return {taskIds,tasks:linked,caseIds,targets,checks,status,kind,actions,proofs:checks.flatMap(c=>c.proofs)}
 }
}
