import {rows,safeText,uniqueIndex,list} from './workspace-data-shared.mjs'
import {taskAvailable,taskStatus} from './task-state.mjs'
import {intent,ref,cleanIds} from './development-data-context.mjs'
import {stagePage} from './development-data-path-stages.mjs'

export function workIntent(work){
 const change=work.id,stage=stagePage(work.stage)
 if(work.bucket==='completed'||work.bucket==='cancelled'||!stage)return work.destination
 return intent(stage,{change})
}

// The register and the focus card share the same task/attempt eligibility rules.
export function nextWorkIntent(ctx,item,task,detail){
 if(!item)return task?intent('task-detail',{task:task.id,attempt:detail?.attempt}):null
 if(item.conflict||['cancelled','completed','other'].includes(item.bucket))return null
 const group=ctx.groups.get(item.id)
 const change=item.id
 if(group.decisionRequired===true||['decision','design decision'].includes(item.stage?.toLowerCase()))
  return intent('design-decision',{change})
 if(group.evidenceRequired===true&&item.bucket!=='blocked')return intent('final-validation',{change})
 if(task===undefined&&!detail)task=selectedTask(ctx,item)
 if(task&&!detail)detail=peek(ctx,item,task)
 if(task&&!detail)return null
 const params={change,task:task?.id,attempt:detail?.attempt}
 const blocked=item.bucket==='blocked'||task?.status==='Blocked'||task?.depends.some(key=>ctx.tasks.get(key)?.status!=='Done')
 if(blocked)return task?intent('task-detail',params):item.destination
 const canContinue=item.progressBasis==='direct'&&item.bucket==='active'&&task&&taskAvailable(task,ctx.tasks)&&
  !ctx.issues.some(i=>i.code==='unresolved-task'&&i.refs[0]?.id===change)&&
  (!item.stage||item.stage.toLowerCase()==='implementation')
 if(canContinue)return intent('implementation',params)
 const destination=workIntent(item)
 return destination.page==='implementation'?item.destination:destination
}

function selectedTask(ctx,work,taskId){
 const {tasks,groups}=ctx
 if(taskId)return tasks.get(taskId)
 if(!work||work.progressBasis!=='direct')return null
 const explicit=groups.get(work.id).activeTaskId
 if(explicit)return work.taskIds.includes(explicit)?tasks.get(explicit):null
 const members=work.taskIds.map(id=>tasks.get(id))
 const active=members.filter(t=>t.status==='In progress')
 if(active.length===1)return active[0]
 if(work.bucket==='blocked')return members.find(t=>t.status==='Blocked')
 return members.find(t=>taskAvailable(t,tasks))
}

// An attempt belongs to its containing task. An explicit foreign task or
// change, or an ambiguous ID, cannot be selected by either overview or detail.
export function taskAttempts(source,task,work){
 const candidates=uniqueIndex(source?.attempts)
 return [...candidates.values()].filter(a=>cleanIds([a.id]).length&&
  (a.taskId==null||a.taskId===task?.id)&&(a.changeId==null||a.changeId===work?.id))
}

export function peek(ctx,work,task,attemptId){
 const source=ctx.original.get(task?.id),group=ctx.groups.get(work?.id)
 const valid=taskAttempts(source,task,work)
 const selected=source?.activeAttemptId
 const attempt=valid.find(a=>a.id===selected)
 if((selected!=null&&!attempt)||(attemptId!=null&&!valid.some(a=>a.id===attemptId)))return null
 const attempts=valid.map(a=>({id:a.id,status:safeText(a.status),revision:safeText(a.revision),current:a===attempt}))
 const steps=list(attempt?.steps??source?.steps)
 const stepId=attempt?.activeStepId??source?.activeStepId
 const running=rows(steps).filter(s=>taskStatus(s)==='In progress')
 const step=stepId?uniqueIndex(steps).get(stepId):running.length===1?running[0]:null
 const stepPosition=step?steps.indexOf(step)+1:null
 return {task:task??null,attempt:attempt?.id??null,attempts,attemptStatus:safeText(attempt?.status),
  stepId:safeText(step?.id),step:safeText(step?.name)||safeText(step?.text)||safeText(step?.title),
  stepPosition,stepTotal:steps.length||null,requirements:cleanIds(group?.requirementIds).map(id=>ref('requirement',id)),
  decisionOwner:safeText(group?.decisionOwner),requestExcerpt:safeText(group?.requestExcerpt)}
}

function selection(ctx){
 const {input,options,snapshot,workspace,work,tasks,owners,related}=ctx
 const saved=input.content?.development?.focus
 const explicit=options.change!=null||options.task!=null||options.attempt!=null
 const chosen=explicit?options:saved
 const change=chosen?.change??chosen?.changeId,task=chosen?.task??chosen?.taskId
 const attempt=chosen?.attempt??chosen?.attemptId
 const source=explicit?'selected':chosen?'recorded':'recommended'
 if(chosen?.projectId&&chosen.projectId!==snapshot.projectId||chosen?.revision&&chosen.revision!==snapshot.revision)
  return {issue:'Focus belongs to another project or revision.'}
 if(change!=null&&!work.has(change)||task!=null&&!tasks.has(task)||attempt!=null&&!task)
  return {issue:'The selected work or task is unavailable.'}
 let item=work.get(change)
 const recorded=task||ctx.workspace.overview.activeTasks.find(t=>tasks.has(t.id))?.id
 const ownerIds=owners.get(recorded)??related.get(recorded)
 if(!item&&recorded){
  if(ownerIds?.size>1)return {issue:'Select a change for this shared task.'}
  if(ownerIds?.size===1)item=work.get([...ownerIds][0])
 }
 if(!item&&!task&&!recorded){
  const recommended=workspace.overview.focus.find(x=>x.href?.startsWith('?view=Changes&')&&work.has(x.id))
  item=work.get(recommended?.id)??[...work.values()].find(w=>['active','blocked'].includes(w.bucket))
 }
 if(item?.conflict)return {issue:'Review the conflicting transitions before continuing.'}
 if(task&&item&&!item.taskIds.includes(task))return {issue:'The selected task is outside this change.'}
 const taskId=task??(!item?recorded:item.progressBasis==='direct'&&item.taskIds.includes(recorded)?recorded:null)
 if(item&&ctx.groups.get(item.id).activeTaskId&&!task&&!item.taskIds.includes(ctx.groups.get(item.id).activeTaskId))
  return {issue:'The recorded active task is outside this change.'}
 const selected=selectedTask(ctx,item,taskId)
 if(!explicit&&selected&&(owners.get(selected.id)??related.get(selected.id))?.size>1&&!change)
  return {issue:'Select a change for this shared task.'}
 if(selected&&!item&&(owners.get(selected.id)?.size>1||related.get(selected.id)?.size>1))
  return {issue:'Select a change for this shared task.'}
 if(!item&&!selected)return {}
 const detail=peek(ctx,item,selected,attempt)
 if(!detail)return {issue:'The selected attempt does not belong to this task.'}
 return {item,selected,detail,source}
}

export function focusData(ctx,proofs){
 const {item,selected,detail,source,issue}=selection(ctx)
 const actions={all:intent('all-developments'),quality:intent('Quality',{tab:'Health'},'workspace'),
  releases:intent('Releases',{},'workspace'),continue:null,plan:null,detail:null,request:null,roadmap:null}
 if(!detail){
  if(issue)ctx.issues.push({code:'focus-conflict',refs:[],reason:issue})
  return {focus:null,taskPeek:null,actions,focusState:{kind:issue?'conflict':'none',
   reason:issue||'No active focus is recorded.',actions:[actions.all]}}
 }
 const group=ctx.groups.get(item?.id)
 const change=item?.id??null,task=selected?.id??null,attempt=detail.attempt
 const explicitDecision=group?.decisionRequired===true||['decision','design decision'].includes(item?.stage?.toLowerCase())
 const blocked=item?.bucket==='blocked'||selected?.status==='Blocked'||
  selected?.depends.some(id=>ctx.tasks.get(id)?.status!=='Done')
 const kind=explicitDecision?'decision':blocked?'blocked':group?.evidenceRequired?'evidence':
  item?.bucket==='planned'?'planned':selected?.status==='In progress'?'active':'review'
 const reason=safeText(group?.blockReason)||safeText(ctx.original.get(task)?.blockedReason)||
  (blocked?'Check unmet prerequisites.':explicitDecision?'A decision is needed.':null)
 const applicable=proofs.filter(p=>p.validity==='current'&&selected?.caseIds.includes(p.caseId)&&
  (!selected.platformId||p.target?.platformId===selected.platformId)&&
  (!item?.targets.length||item.targets.some(t=>t.platformId===p.target?.platformId))&&
  (!attempt||p.attemptId===attempt))
 const focus={changeId:change,title:item?.title??selected.title,status:item?.status??selected?.status??null,
  stage:item?.stage??null,goal:item?.goal??null,targets:item?.targets??[],taskId:task,stepId:detail.stepId,
  attemptId:attempt,progress:item?.progress??null,progressBasis:item?.progressBasis??null,
  request:detail.requestExcerpt&&change?ref('change',change):null,lastProof:applicable[0]??null,source}
 if(change){
  actions.roadmap=intent('roadmap',{change})
  actions.plan=intent('planning',{change})
  actions.request=focus.request?intent('discovery',{change}):null
 }
 if(task)actions.detail=intent('task-detail',{change,task,attempt})
 actions.continue=nextWorkIntent(ctx,item,selected,detail)
 return {focus,taskPeek:detail,actions,focusState:{kind,reason,source,actions:[actions.continue,actions.roadmap].filter(Boolean)}}
}
