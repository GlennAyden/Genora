import {rows,safeText,statusOfTasks,uniqueIndex} from './workspace-data-shared.mjs'
import {cleanIds,ref,intent} from './development-data-context.mjs'
import {refs} from './development-data-path-stages.mjs'
import {planningExample} from './development-data-planning-demo.mjs'
import {taskAssignments,planPhases,planStreams,selectPlanning} from './development-data-planning-structure.mjs'
import {planText,check,plannedReplacements,readinessFor} from './development-data-planning-checks.mjs'

function diffFor(record,ctx,work,example,issues){
 const diff=record.diff
 if(!diff||diff.private||diff.shared===false)return null
 const baseRevision=safeText(diff.baseRevision),candidateRevision=safeText(diff.candidateRevision)
 if(!baseRevision||!candidateRevision||baseRevision===candidateRevision||baseRevision!==record.revision||
  !example&&(!ctx.project.id||!ctx.snapshot.revision||diff.projectId!==ctx.project.id||diff.changeId!==work.id||diff.sourceRevision!==ctx.snapshot.revision)){
  issues.push(check('comparison-scope','The plan versions lack a matching scope and revision.'))
  return null
 }
 return {baseRevision,candidateRevision,added:refs(diff.added),removed:refs(diff.removed),changed:refs(diff.changed),
  retest:refs(diff.retest),reason:planText(diff.reason),testSummary:planText(diff.testSummary)}
}
function planSources(ctx,group,work){
 const documents=uniqueIndex(ctx.input.docs)
 return refs(rows(group.parts).filter(p=>(p.section==='plan'||p.planned)&&!p.private&&p.shared!==false&&work.source.some(r=>r.id===p.docId)&&
  documents.has(p.docId)&&!documents.get(p.docId).private&&documents.get(p.docId).shared!==false)
  .map(p=>({kind:'document',id:p.docId,section:p.anchor})))
}

function results(ctx,work,assignments,actions){
 const outcomes=ctx.workspace.quality.scope.outcomes.filter(o=>o.changeId===work.id&&o.revision&&o.revision===ctx.snapshot.testingRevision)
 const planned=assignments.filter(t=>t.status!=='Cancelled').map(t=>ref('task',t.taskId))
 const actual=assignments.filter(t=>t.status==='Done').map(t=>ref('task',t.taskId))
 const unknown=outcomes.length?[]:[check('outcomes','No matching outcome is recorded for this revision. Task progress is not validation.')]
 return {planned,actual,unknown,next:actions.implementation,outcomes:outcomes.map(o=>({
  revision:o.revision,stage:planText(o.stage),verdict:planText(o.verdict),caseIds:cleanIds(o.caseIds)}))}
}

export function planningData(ctx,discovery,requirements,road,map){
 const {work,active,title,revision}=requirements
 const change=work?.id
 const actions={workspace:map.actions.workspace,history:map.actions.history,handoff:map.actions.handoff,task:requirements.actions.task,
  implementation:null,requirements:work?intent('requirements',{change}):null,design:work?intent('design',{change}):null,
  roadmap:work?intent('roadmap',{change}):null,validation:work?intent('final-validation',{change}):null}
 const empty={title,work,active,revision,actions,plan:null,phases:[],assignments:[],ungrouped:[],milestones:[],chain:[],
  blocked:[],blocker:null,workstreams:[],baseline:[],replacement:[],readiness:null,preview:false,diff:null,
  selection:{phaseId:null},canRevise:false,example:false,issues:[],comparison:{planned:[],actual:[],unknown:[],next:null}}
 if(!work)return {...empty,state:requirements.state,reason:requirements.reason||'Choose a recorded development.'}
 if(road.state==='pending')return {...empty,state:'pending',reason:'The task index has not loaded yet.'}
 const group=ctx.groups.get(change)
 const memberIds=new Set(work.taskIds)
 const scopedGroups=road.groups.filter(g=>g.kind==='milestone'&&g.taskIds.some(id=>memberIds.has(id)))
 const demo=planningExample(ctx,work,scopedGroups)
 const declared=group.planning??group.plan
 const record=demo??(declared&&typeof declared==='object'&&!Array.isArray(declared)?declared:{})
 if(record.private||record.shared===false||record.changeId!=null&&record.changeId!==change||
  record.projectId!=null&&record.projectId!==ctx.project.id||record.sourceRevision!=null&&record.sourceRevision!==revision)
  return {...empty,state:'unavailable',reason:'The plan is restricted or belongs to another scope or revision.'}
 const checks=[]
 const assignments=taskAssignments(ctx,work,road,record,checks,!!demo)
 const index=new Map(assignments.map(t=>[t.taskId,t]))
 const milestones=scopedGroups.map(g=>{
  const taskIds=g.taskIds.filter(id=>index.has(id))
  return {id:g.id,name:g.name,taskIds,progress:statusOfTasks(taskIds.map(id=>index.get(id))),orderConflict:g.orderConflict}
 })
 const phases=planPhases(record,assignments,milestones,active,checks)
 const ungrouped=assignments.filter(t=>!t.phaseId&&!t.milestoneId)
 const blocked=assignments.filter(t=>t.label==='Blocked'&&t.status!=='Cancelled')
 const hold=blocked[0]
 const chainIds=demo?record.chain:hold?cleanIds(hold.depends.flatMap(id=>index.get(id)?.depends??[]),hold.depends,[hold.taskId]):[]
 const chain=chainIds.map(id=>index.get(id)).filter(Boolean)
 const blocker=hold?{taskId:hold.taskId,label:hold.taskId+' on hold',title:'Why '+hold.taskId+' is blocked',
  reason:planText(record.blockerReason)??hold.blockedReason}:null
 const orderConflict=milestones.some(m=>m.orderConflict)||road.edges.some(e=>e.issue==='Dependency cycle'&&index.has(e.to))
 if(orderConflict)checks.push(check('order-conflict','A dependency cycle prevents confirmation of the execution order.'))
 if(road.issues.some(i=>i.code==='unresolved-task'))checks.push(check('missing-task','Some referenced tasks cannot be resolved.'))
 const baseline=planStreams(record,assignments,checks)
 const replacement=plannedReplacements(ctx,assignments,checks)
 const supported=discovery.decisions.find(r=>r.id===record.scopeDecisionId&&['approved','accepted'].includes(r.status?.toLowerCase()))
 const decision=supported&&!discovery.issues.some(i=>i.code==='decision-conflict')?ref('decision',supported.id):null
 const source=planSources(ctx,group,work)
 const planRevision=safeText(record.revision)
 const state=demo?demo.state:decision&&record.approval?.decisionId===decision.id&&planRevision&&
  record.approval.revision===planRevision?'Approved':source.length||assignments.length||planRevision?'Recorded':'Proposed'
 const known=source.length||assignments.length||phases.length||baseline.length||planRevision
 const plan=known?{changeId:change,revision:planRevision,activeRevision:planRevision,source,scopeDecision:decision,
  state,targets:work.targets}:null
 const diff=diffFor(record,ctx,work,!!demo,checks)
 const readiness=readinessFor(ctx,work,group,record,assignments,baseline,requirements.criteria,checks,decision)
 const canRevise=!!(demo&&diff&&!ctx.snapshot.offline&&!ctx.options.readOnly&&ctx.options.canEdit!==false&&!ctx.input.readOnly)
 // This intent inspects already-active implementation, never starts a task.
 if(road.plan?.changeId===change&&road.plan.implementation&&work.progressBasis==='direct'&&!orderConflict)
  actions.implementation=road.plan.implementation
 const comparison=results(ctx,work,assignments,actions)
 const current=phases.find(p=>p.current)
 const page={...empty,plan,example:!!demo,state:known?checks.length?'partial':'ready':'empty',
  reason:known?null:'No plan or task mapping has been recorded for this development.',
  summary:planText(record.summary)||planText(work.goal),phases,assignments,milestones,ungrouped,orderConflict,blocked,chain,
  blocker,holdReason:blocker?.reason??null,holdShort:hold?planText(record.blockerShort)??hold.blockedReason:null,issues:checks,baseline,workstreams:baseline,
  replacement,readiness,diff,canRevise,comparison,selection:{phaseId:current?.id??null}}
 return selectPlanning(page,ctx.options.planningSelection)
}
