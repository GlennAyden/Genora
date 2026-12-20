import {rows,list,safeText,uniqueIndex,statusOfTasks} from './workspace-data-shared.mjs'
import {cleanIds,ref,intent} from './development-data-context.mjs'
import {refs} from './development-data-path-stages.mjs'
import {taskSteps} from './delivery-model.mjs'
import {check,planText} from './development-data-planning-checks.mjs'

export function taskAssignments(ctx,work,road,record,checks,example){
 const scope=new Set(work.taskIds)
 const result=[]
 for(const t of road.tasks){
  if(!scope.has(t.id))continue
  const source=ctx.original.get(t.id)
  const active=uniqueIndex(source.attempts).get(t.attemptId)
  const steps=active?.steps!=null?active:source
  const stepNames=taskSteps(steps).map(s=>planText(s.name)).filter(Boolean)
  const suggested=example?cleanIds(record.suggestedAfter?.[t.id]):[]
  const depends=cleanIds(t.depends,suggested)
  const related=cleanIds(source.relatedIds).map(id=>ref('record',id))
  const milestoneId=t.groupKind==='milestone'?t.milestoneId:null
  const outside=t.depends.some(id=>!scope.has(id)&&!ctx.tasks.has(id))
  if(outside)checks.push(check('missing-task','A prerequisite cannot be resolved.',[ref('task',t.id)]))
  result.push({taskId:t.id,title:t.title,status:t.status,label:t.label,owner:planText(source.owner),depends,
   suggestedAfter:suggested,criterionIds:t.criterionIds,caseIds:t.caseIds,stepNames,
   incompleteSteps:stepNames.length!==list(steps.steps).length,related,phaseId:null,milestoneId,
   attemptId:t.attemptId,blockedReason:planText(t.blockedReason),available:t.available,
   destination:t.changeId===work.id?t.destination:intent('task-detail',{change:work.id,task:t.id,attempt:t.attemptId})})
 }
 return result
}

export function planPhases(record,assignments,groups,active,checks){
 const phases=[],index=new Map(assignments.map(a=>[a.taskId,a]))
 const occupied=new Map(),declared=rows(record.phases)
 const known=uniqueIndex(declared)
 const milestones=uniqueIndex(groups)
 const current=active?.taskId
 for(const phase of declared){
  const name=planText(phase.name??phase.title)
  const id=known.has(phase.id)?safeText(phase.id):null
  if(!name||phase.private||phase.shared===false)continue
  if(phase.id!=null&&!id)checks.push(check('phase-id','The phase ID is ambiguous.'))
  const keys=cleanIds(phase.milestones,phase.milestoneIds)
  const requested=Array.isArray(phase.taskIds)?cleanIds(phase.taskIds):
   cleanIds(keys.flatMap(k=>milestones.get(k)?.taskIds??[]))
  const taskIds=requested.filter(k=>index.has(k))
  if(taskIds.length!==requested.length||keys.some(k=>!milestones.has(k)))
   checks.push(check('phase-scope','A phase refers to an unknown task or milestone.',id?[ref('phase',id)]:[]))
  for(const key of taskIds){
   if(occupied.has(key)){
    checks.push(check('phase-overlap','A task is assigned to more than one phase.',[ref('task',key)]))
    index.get(key).phaseId=null
   }else{occupied.set(key,id);index.get(key).phaseId=id}
  }
  const members=taskIds.map(k=>index.get(k))
  const entryIds=Array.isArray(phase.entryIds)?cleanIds(phase.entryIds).filter(k=>taskIds.includes(k)):
   members.filter(t=>t.status!=='Cancelled'&&t.depends.every(k=>!taskIds.includes(k))).map(t=>t.taskId)
  phases.push({id,name,kind:'phase',order:Number.isSafeInteger(phase.order)?phase.order:null,
   source:refs([phase.source])[0]??null,milestones:keys.filter(k=>milestones.has(k)),taskIds,entryIds,
   goal:planText(phase.goal),entry:planText(phase.entry),exit:planText(phase.exit),
   progress:statusOfTasks(members),current:taskIds.includes(current)})
 }
 if(phases.every(p=>Number.isInteger(p.order)))phases.sort((a,b)=>a.order-b.order)
 return phases
}

const names={start:'Start conditions',integration:'Integration',migration:'Migration',testing:'Test plan',
 recovery:'Recovery',documentation:'Documentation',compatibility:'Compatibility',visual:'Visual review'}
export function planStreams(record,assignments,checks){
 const tasks=new Set(assignments.map(t=>t.taskId))
 return rows(record.workstreams).filter(r=>planText(r.kind)&&!r.private&&r.shared!==false).map(r=>{
  const kind=r.kind,reason=planText(r.reason)
  const applies=r.applies===true?true:r.applies===false&&reason?false:null
  if(r.applies===false&&!reason)checks.push(check('exclusion','Explain why '+kind+' does not apply.'))
  const ids=cleanIds(r.taskIds),taskIds=ids.filter(id=>tasks.has(id))
  if(taskIds.length!==ids.length)checks.push(check('stream-scope','A workstream refers to an unavailable task.'))
  return {kind,title:planText(r.title)||(Object.hasOwn(names,kind)?names[kind]:kind),summary:planText(r.summary)??reason,
   reason,applies,taskIds,caseIds:cleanIds(r.caseIds),refs:refs(r.refs),action:null}
 })
}

export function selectPlanning(page,{action,phaseId,baseRevision}={}){
 const conflict=baseRevision!=null&&baseRevision!==page.revision&&baseRevision!==page.plan?.activeRevision
 const preview=!!(page.canRevise&&!conflict&&(action==='preview'||page.preview&&!['cancel','reset'].includes(action)))
 const chosen=action==='reset'?null:phaseId===undefined?page.selection.phaseId:phaseId
 const phase=chosen?uniqueIndex(page.phases).get(chosen):null
 const selection={phaseId:phase?.id??null,reason:chosen&&!phase?'The requested phase is unavailable.':null}
 const workstreams=!preview?page.baseline:page.baseline.map(r=>r.kind==='testing'?{...r,
  caseIds:cleanIds(r.caseIds,page.diff.added.filter(x=>x.kind==='case').map(x=>x.id)),
  summary:page.diff.testSummary??r.summary,reason:page.diff.reason}:r)
 const revision=preview?page.diff.candidateRevision:page.plan?.activeRevision
 return {...page,plan:page.plan?{...page.plan,revision}:null,selection,preview,workstreams,
  previewReason:conflict?'The plan changed. Review the current revision before previewing again.':
   action==='preview'&&!preview?'A revision preview is unavailable in this context.':null}
}
