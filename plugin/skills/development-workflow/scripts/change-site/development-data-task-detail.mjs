import {taskSteps} from './delivery-model.mjs'
import {taskStatus} from './task-state.mjs'
import {availability,list,pending,safeText,uniqueIndex} from './workspace-data-shared.mjs'
import {cleanIds,intent,ref} from './development-data-context.mjs'
import {attemptHistory,evidenceDenied,remainingCases,taskBatch,taskEvidence} from './development-data-task-evidence.mjs'
import {caseIntent,reproduce,taskLinks,taskRelations} from './development-data-task-links.mjs'

function unavailable(state,reason,back){
 return {state,reason,availability:{task:state,steps:state,attempts:state,evidence:state,links:state},
  task:null,detail:null,steps:[],attempts:[],links:[],unassignedProofs:[],completion:null,
  selectedAttemptId:null,latestAttemptId:null,reproduction:null,issues:[],
  actions:{back,implementation:null,history:null,repair:null,quality:null}}
}

function stepData(record,links,issues){
 const raw=list(record?.steps)
 const byId=uniqueIndex(raw)
 const byLink=new Map(links.map(row=>[row.id,row]))
 const steps=[]
 for(const [i,step] of taskSteps({steps:raw}).entries()){
  const row=raw[i],title=safeText(step.name)
  if(!title){
   issues.push({code:'step-title',reason:'A step has no shareable title.',refs:[]})
   continue
  }
  const id=byId.get(row?.id)===row?cleanIds([row?.id])[0]??null:null
  const status=safeText(row?.status)?taskStatus(row):null
  const link=byLink.get(row?.sourceId??row?.source?.id)
  const source=link&&(!row?.source?.kind||link.kind===row.source.kind)?ref(link.kind,link.id):null
  if(row?.id!=null&&!id)issues.push({code:'step-id',reason:'A step has an ambiguous ID.',refs:[]})
  steps.push({id,title,status,source,result:safeText(row?.result),note:safeText(row?.note),
   current:false,repair:row?.repair===true})
 }
 const running=steps.filter(s=>s.status==='In progress')
 const current=record?.activeStepId!=null?steps.find(s=>s.id===record.activeStepId):running.length===1?running[0]:null
 if(current)current.current=true
 else if(record?.activeStepId!=null||running.length>1)
  issues.push({code:'step-current',reason:'The current step cannot be determined.',refs:[]})
 return {steps,stepId:current?.id??null,stepPosition:current?steps.indexOf(current)+1:null,stepTotal:steps.length||null,
  state:availability(Array.isArray(record?.steps)?steps:null,issues.some(i=>i.code.startsWith('step-')))}
}

// This panel reports recorded requirements. It cannot execute a batch, change
// a status or grant release approval. The demo button only previews blockers.
function completionData(ctx,task,source,current,steps,history,proofState,issues){
 const checks=[],remaining=[]
 function add(code,reason,refs=[],action=null){
  checks.push({code,reason,refs,action})
  remaining.push(...refs)
 }
 const closed=['Done','Cancelled'].includes(task.status)
 if(task.status==='Cancelled')add('cancelled','This task is archived.')
 if(task.blockedReason)add('dependency',task.blockedReason,task.depends.map(id=>ref('task',id)))
 if(issues.some(i=>i.code.startsWith('attempt-')||i.code.startsWith('step-')))
  add('context','Resolve the task history or step identity first.')
 const open=steps.filter(s=>!['Done','Cancelled'].includes(s.status))
 if(open.length)add('steps','Finish the remaining steps.',open.filter(s=>s.id).map(s=>ref('step',s.id)))
 // Only the selected current source record can declare a batch. Keep the
 // unverified identifier out of both the attempt list and the public checks.
 const declaredBatch=history.selected?.batchId
 const batchId=proofState==='denied'?null:taskBatch(ctx,task,current,declaredBatch)
 if(proofState==='denied')add('restricted','Evidence access is restricted.')
 else if(proofState==='pending')add('loading','The evidence has not loaded yet.')
 else{
  if(list(source.caseIds).length!==task.caseIds.length)add('case','A test case cannot be resolved.')
  for(const gap of remainingCases(ctx,task,current)){
   const platform=safeText(ctx.targets.get(gap.platformId)?.name)||safeText(gap.platformId)
   add('proof','A current passing '+(platform?platform+' ':'')+'result is required.',
    [ref('case',gap.caseId)],caseIntent(gap.caseId,gap.platformId,gap.environment))
  }
  if((source.batchRequired===true||declaredBatch!=null)&&!batchId)
   add('batch','The recorded validation batch cannot be confirmed.')
 }
 const allowedInDemo=ctx.snapshot.mode==='demo'&&ctx.input.id==='development-demo'&&!ctx.snapshot.offline&&
  !closed&&proofState!=='denied'&&history.selectedAttemptId===history.latestAttemptId&&!issues.some(i=>i.code.startsWith('attempt-'))
 return {checks,remaining,batchId,allowedInDemo}
}

export function taskDetailData(ctx,road,proofs){
 const {task:id,attempt}=ctx.options
 const back=intent('roadmap',{change:road.scope.valid?road.scope.changeId:null})
 if(id==null)return unavailable('empty','Choose a task from the roadmap.',back)
 if(road.state==='pending')return unavailable('pending','The task data has not loaded yet.',back)
 const task=road.tasks.find(t=>t.id===id)
 if(!task||!road.scope.valid)return unavailable('unavailable','This task is unavailable in the selected scope.',back)
 if(!road.scope.changeId&&task.changeIds.length>1)
  return unavailable('partial','Choose a development for this shared task.',back)
 const source=ctx.original.get(id),issues=[]
 const change=task.destination.params.change
 const history=attemptHistory(ctx,task,source,issues)
 const {attempts,selected,selectedAttemptId,latestAttemptId}=history
 const denied=evidenceDenied(ctx,source)
 if(denied){
  for(const a of attempts)Object.assign(a,{cause:null,summary:null,repair:null,destination:null})
 }
 const reproduction=denied?null:reproduce(ctx,task,source)
 const links=taskLinks(ctx,task,source,reproduction,issues).filter(l=>!denied||l.kind!=='case')
 const evidence=taskEvidence(ctx,task,source,history,proofs,issues)
 const requestedInvalid=attempt!=null&&!selected
 const now=selectedAttemptId===latestAttemptId
 // Historical steps must come from that attempt. Never copy current repair
 // steps onto the failed attempt, even when the older snapshot has no steps.
 const record=requestedInvalid?null:(selected?.steps!=null||!now?selected:source)
 const result=stepData(record,links,issues)
 const current=attempts.find(a=>a.current)
 const reopened=task.reopened?.kind==='attempt'?task.reopened.id:null
 const detail={goal:safeText(source.goal),owner:safeText(source.owner),available:task.available,
  blockReason:task.blockedReason,stepId:result.stepId,stepPosition:result.stepPosition,stepTotal:result.stepTotal,
  reopenedByAttemptId:reopened,prerequisites:taskRelations(ctx,road,task.depends),consumers:taskRelations(ctx,road,task.consumers)}
 const implementation=change&&!requestedInvalid?intent('implementation',{change,task:id,attempt:latestAttemptId}):null
 const actions={back,implementation,
  history:change?intent('change-history',{change}):null,repair:current?.repair&&now?implementation:null,
  quality:denied?null:reproduction?.destination??links.find(l=>l.kind==='case')?.destination??null}
 const completion=requestedInvalid||!now?null:completionData(ctx,task,source,current,result.steps,history,evidence.state,issues)
 const state=requestedInvalid||issues.length||['partial','denied'].includes(evidence.state)?'partial':'ready'
 const reason=issues.find(i=>i.code==='attempt-selection')?.reason??issues[0]?.reason??
  (denied?'Evidence access is restricted.':null)
 return {task,detail,steps:result.steps,attempts,latestAttemptId,selectedAttemptId,links,actions,reproduction,
  unassignedProofs:evidence.unassignedProofs,completion,state,reason,issues,
  availability:{task:'ready',steps:result.state,evidence:evidence.state,
   attempts:availability(Array.isArray(source.attempts)?attempts:null,issues.some(i=>i.code.startsWith('attempt-'))),
   links:pending(ctx.input,'flow')&&!links.length?'pending':availability(links,issues.some(i=>i.code==='task-link'))}}
}
