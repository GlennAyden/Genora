import {list,safeText,statusOfTasks} from './workspace-data-shared.mjs'
import {intent,ref} from './development-data-context.mjs'
import {taskDetailData} from './development-data-task-detail.mjs'
import {evidenceDenied} from './development-data-task-evidence.mjs'
import {check,planText} from './development-data-planning-checks.mjs'
import {implementationPhases} from './development-data-implementation-phases.mjs'
import {attemptComparison,bindImplementation,implementationSession} from './development-data-implementation-demo.mjs'

function executionRows(ctx,road,ledger){
 const blocked=new Map()
 for(const edge of road.edges)if(edge.blocking){
  if(!blocked.has(edge.to))blocked.set(edge.to,[])
  blocked.get(edge.to).push(ref('task',edge.from))
 }
 return road.tasks.map(t=>{
  const source=ctx.original.get(t.id),record=ledger.get(t.id)
  const state=source.paused===true?'Paused':t.label
  return {taskId:t.id,id:t.id,title:t.title,status:t.status,state,label:t.label,
   reason:planText(t.blockedReason),blockedBy:blocked.get(t.id)??[],depends:t.depends,
   workingOn:record?list(source.relatedIds).filter(safeText).map(id=>ref('record',id)):[],
   lastResult:record?.latest??null,reopenedBy:t.reopened,available:!source.paused&&t.available,
   target:t.target,targets:t.targets,milestoneId:t.milestoneId,attemptId:t.attemptId,destination:t.destination}
 })
}

function preview(road,detail,revision,canSimulate){
 const task=detail.task,group=road.groups.find(g=>g.taskIds.includes(task.id))
 const blockers=detail.completion?.checks.slice()??[]
 if(!canSimulate||!detail.completion?.allowedInDemo)blockers.push(check('permission','Review is unavailable for this attempt.'))
 const statuses=new Map(road.tasks.map(t=>[t.id,t.id===task.id?{...t,status:'Done'}:t]))
 const affected=road.tasks.filter(t=>t.status==='Planned'&&t.depends.includes(task.id)&&
  t.depends.every(id=>statuses.get(id)?.status==='Done')&&!t.available)
 return {taskId:task.id,attemptId:detail.latestAttemptId,baseRevision:revision,blockers,canConfirm:!blockers.length,
  changes:[ref('task',task.id),ref('milestone',group.id),...affected.map(t=>ref('task',t.id))],
  progress:statusOfTasks([...statuses.values()]),milestoneProgress:statusOfTasks(group.taskIds.map(id=>statuses.get(id))),
  readyTaskIds:affected.map(t=>t.id)}
}

function taskSelection(ctx,work,road,requirements,session,existing,proofs){
 const explicit=ctx.options.task!=null
 const id=explicit?ctx.options.task:requirements.active?.taskId??road.plan?.activeTask
 const attempt=ctx.options.attempt??(session&&id==='T07'?session.selection.selectedAttemptId:undefined)
 const task=road.tasks.find(t=>t.id===id)
 if(!task||ctx.options.attempt!=null&&!explicit)return {reason:id!=null||ctx.options.attempt!=null?
  'The requested task or attempt is outside this development.':null}
 const source=ctx.original.get(id)
 if(source.private||source.shared===false)return {reason:'The selected task is restricted.'}
 const resolved=explicit&&attempt===ctx.options.attempt?existing:
  taskDetailData({...ctx,options:{...ctx.options,change:work.id,task:id,attempt}},road,proofs)
 const hidden=new Set(list(source.attempts).filter(a=>a&&(a.private||a.shared===false||
  a.platformId&&task.targets.length&&!task.targets.some(t=>t.platformId===a.platformId))).map(a=>a.id))
 const detail={...resolved,attempts:resolved.attempts.filter(a=>!hidden.has(a.id)).map(a=>({...a,
  cause:planText(a.cause),summary:planText(a.summary),repair:planText(a.repair)})),
  steps:resolved.steps.map(s=>({...s,title:planText(s.title),note:planText(s.note),result:planText(s.result)}))}
 const selected=detail.attempts.find(a=>a.id===detail.selectedAttemptId)
 if(!detail.task||(attempt!=null||detail.selectedAttemptId!=null)&&!selected)
  return {reason:'The selected attempt does not match this task and target.'}
 const step=detail.steps.find(s=>s.current)
 const focus={taskId:id,title:task.title,stepId:detail.detail.stepId,stepLabel:step?.title??null,
  stepPosition:detail.detail.stepPosition,stepTotal:detail.detail.stepTotal,attemptId:detail.selectedAttemptId,
  target:task.targets.length===1?task.targets[0]:null}
 return {detail,focus,selected,reason:null}
}

export function implementationData(ctx,road,requirements,planning,existing,proofs,evidence,project){
 const {work,title}=requirements,change=work?.id,revision=ctx.snapshot.revision
 const actions={planning:planning.actions.roadmap?intent('planning',{change}):null,
  validation:planning.actions.validation,handoff:planning.actions.handoff,history:planning.actions.history,
  workspace:planning.actions.workspace,task:null,quality:null,allTasks:change?intent('board-list',{change,mode:'list'}):null}
 const empty={state:'empty',reason:null,work,title,actions,revision,example:false,stage:null,scope:null,focus:null,
  execution:[],groups:[],phases:[],batch:[],repairs:[],attempts:[],steps:[],issues:[],detail:null,goal:null,
  selectedAttemptId:null,latestAttemptId:null,canSimulate:false,reviewPreview:null,comparison:null,
  historical:false,selection:null,actionReason:null,offline:ctx.snapshot.offline}
 if(!work||road.scope.changeId!==change||!road.scope.valid)
  return {...empty,state:work?'unavailable':requirements.state,reason:requirements.reason||'Choose a recorded development.'}
 if(road.state==='pending')return {...empty,state:'pending',reason:'The task index is still loading.'}
 const scope={changeId:change,progress:road.summary.progress,remaining:road.summary.remaining,
  taskIds:road.tasks.map(t=>t.id),ungroupedIds:road.groups.filter(g=>g.kind==='ungrouped').flatMap(g=>g.taskIds)}
 if(!scope.taskIds.length)return {...empty,scope,state:road.state,reason:'There are no available tasks for this development.'}
 const issues=[...road.issues,...evidence.issues]
 const session=implementationSession(ctx,work)
 const choice=taskSelection(ctx,work,road,requirements,session,existing,proofs)
 const {detail,focus}=choice
 const selectedAttemptId=detail?.selectedAttemptId??null,latestAttemptId=detail?.latestAttemptId??null
 const historical=!!selectedAttemptId&&selectedAttemptId!==latestAttemptId
 const example=!!session&&focus?.taskId==='T07'
 const stage=example?session.selection.stage:null
 const denied=evidenceDenied(ctx,ctx.original.get(focus?.taskId))||detail?.availability.evidence==='denied'
 const {ledger,batch,repairs}=evidence
 const execution=executionRows(ctx,road,ledger)
 const phases=implementationPhases(ctx,work,road,batch,denied)
 const attempts=(detail?.attempts??[]).map(a=>({...a,comparison:example&&!denied?attemptComparison(a,stage):null}))
 const comparison=attempts.find(a=>a.id===selectedAttemptId)?.comparison??null
 const canSimulate=example&&!historical&&!denied&&!ctx.snapshot.offline&&!ctx.options.readOnly&&ctx.options.canEdit!==false&&
  !ctx.input.readOnly&&choice.selected?.revision===revision&&(detail.completion?.allowedInDemo||stage==='confirmed')
 const reviewPreview=stage==='review'&&!historical?preview(road,detail,revision,canSimulate):null
 const {coverage,criteria}=requirements
 const goal={passed:denied?null:coverage.passed,total:coverage.total,openIds:denied?[]:criteria.filter(c=>c.status!=='Passed').map(c=>c.id)}
 if(focus){
  actions.task=intent('task-detail',{change,task:focus.taskId,attempt:selectedAttemptId})
  actions.quality=detail.actions.quality
  if(detail.reproduction&&!denied)actions.validation=intent('final-validation',{
   change,criterion:detail.reproduction.criterionId,target:detail.reproduction.platformId})
 }
 if(choice.reason)issues.push(check('selection',choice.reason))
 const reason=choice.reason??(ctx.snapshot.offline?'Offline snapshot. Recorded progress may have changed.':null)
 const page={...empty,scope,groups:road.groups,execution,goal,phases,batch,repairs,example,stage,issues,reason,
  state:issues.length||detail?.state==='partial'?'partial':'ready',detail:detail??null,focus:focus??null,
  selectedAttemptId,latestAttemptId,historical,comparison,attempts,steps:detail?.steps??[],reviewPreview,
  canSimulate:!!canSimulate,selection:example?session.selection:null}
 return bindImplementation(page,session,project)
}
