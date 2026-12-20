import {taskAvailable} from './task-state.mjs'
import {caseScope} from './workflow-case-scope.mjs'
import {replacementRecords} from './replacement-records.mjs'
import {taskTargetScope,isTaskTarget,scopedFindings,taskClosure} from './task-target-scope.mjs'
import {changeProjection,changeCompliance,taskChecks} from './workflow-change.mjs'
import {taskStatus,milestones} from './delivery-model.mjs'
import {batchEvidence} from './workflow-batch.mjs'
import {reviewResult,resultScope,reviewOutcome,scopedOutcome} from './outcome-review.mjs'

const list=x=>Array.isArray(x)?x:[]
const unique=values=>[...new Set(values.filter(Boolean))]
const idsFor=(tasks,key)=>unique(tasks.flatMap(t=>list(t[key])))
const scoped=t=>typeof t.milestone==='string'&&t.milestone.trim()&&taskStatus(t)!=='Cancelled'
// A legacy milestone is a grouping label unless the scope opts into assessment.
export function phaseRequired(m,tasks,{changeId,featureIds=[]}={}){
 const active=tasks.filter(t=>taskStatus(t)!=='Cancelled')
 if(!m.schemaVersion||!active.length)return false
 if(active.some(t=>scoped(t)&&list(t.criterionIds).length&&list(t.relatedIds).length))return true
 const owners=new Set([...featureIds,...idsFor(active,'featureIds')])
 const names=new Set(active.filter(scoped).map(t=>t.milestone))
 return list(m.testing?.outcomes).some(r=>scopedOutcome(r)&&(r.stage==='goal'||r.stage==='phase'&&names.has(r.milestone))&&
  (changeId?r.changeId===changeId:!r.changeId&&owners.has(r.featureId)))
}
function evaluatePhase(m,inv,context,scope,phase){
 const {quality,contracts,allTasks,results,goals}=context
 const {items:tasks,name:milestone}=phase
 const taskIds=tasks.map(t=>t.id),featureIds=idsFor(tasks,'featureIds')
 const criterionIds=idsFor(tasks,'criterionIds'),related=idsFor(tasks,'relatedIds')
 const touched=new Set([...taskIds,...criterionIds,...related])
 const checks=[]
 const add=(code,status,ids,message,action)=>checks.push({code,status,ids:unique(ids),message,action})
 const missing=tasks.filter(t=>!list(t.criterionIds).length||t.criterionIds.some(id=>!list(t.featureIds).includes(goals.get(id)))).map(t=>t.id)
 add('phase-goal',missing.length?'review':'ready',missing.length?missing:criterionIds,
  missing.length?'Some tasks need an owned acceptance criterion.':'Criteria belong to the selected features.','Review task and criterion IDs in Delivery.')
 if(phase.orderConflict)add('phase-order','review',taskIds,'Phase dependencies conflict.','Review the dependencies and milestone assignments.')
 taskChecks(tasks,true,add)
 const prerequisites=idsFor(tasks,'depends').filter(id=>!allTasks.has(id)||taskStatus(allTasks.get(id))!=='Done')
 if(prerequisites.length)add('prerequisites','blocked',prerequisites,'Dependencies are incomplete.','Resolve the prerequisite tasks.')
 const targets=new Set(taskIds)
 const {required:tests,separate}=caseScope(m,{taskIds,featureIds,milestone,featureId:scope.featureId,changeId:scope.changeId,aliases:scope.aliases})
 const declared=tasks.flatMap(t=>replacementRecords(t).map(row=>({t,row})))
 const replacements=list(quality?.replacements?.items).filter(r=>targets.has(r.taskId))
 if(declared.length){
  const invalid=declared.filter(({row,t})=>row.problem||row.caseIds.some(id=>
   !list(results.tests.get(id)?.criterionIds).some(ac=>list(t.criterionIds).includes(ac))))
  for(const {row} of declared)for(const id of list(row.caseIds))tests.add(id)
  const open=replacements.filter(x=>x.status!=='ready')
  const remaining=Math.max(0,declared.length-replacements.length)
  const unreviewed=remaining?taskIds.filter(id=>quality?.replacements?.omitted?.[id]):[]
  add('replacement',open.some(x=>x.status==='blocked')?'blocked':
   open.length||invalid.length||replacements.length!==declared.length?'review':'ready',
   [...unreviewed,...open.map(x=>x.taskId),...invalid.map(x=>x.t.id)],
   remaining?replacements.length+' replacements inspected. '+remaining+' remaining.':open[0]?.reason||(invalid.length?'Replacement tests need a criterion on this task.':'Review the declared transition scope.'),
   'Verify consumers, remove obsolete code and rerun replacement and compatibility cases.')
 }
 const dependencies=[...taskClosure(allTasks,taskIds)].filter(id=>!targets.has(id))
 const pending=dependencies.filter(id=>{
  const count=quality?.replacements?.counts?.[id]
  const expected=replacementRecords(allTasks.get(id)||{}).length
  return count?.remaining||expected>0&&count?.inspected!==expected
 })
 const unresolvedSources=list(quality?.replacements?.items).filter(r=>dependencies.includes(r.taskId)&&r.status!=='ready')
 if(pending.length||unresolvedSources.length)add('replacement-dependency',
  unresolvedSources.some(r=>r.status==='blocked')?'blocked':'review',
  [...pending,...unresolvedSources.map(r=>r.taskId)],'A prerequisite has an incomplete replacement review.',
  'Inspect the remaining source transitions in the dependency.')
 const defects=scopedFindings(m,inv,{tasks,featureIds,caseIds:tests,matches:context.isRelevant})
 const unresolved=defects.filter(f=>f.blocking&&f.state==='Open'||!['Accepted','Rejected'].includes(f.state)&&
  (!f.regressionCaseId||f.regression?.missing?.length))
 for(const f of defects)if(f.regressionCaseId)tests.add(f.regressionCaseId)
 if(unresolved.length)add('regression','blocked',unresolved.map(f=>f.id),'Defect or regression proof is missing.','Review the permanent regression coverage.')
 const batch=batchEvidence(m,inv,{taskIds,caseIds:[...tests],featureIds,changeId:scope.changeId,aliases:scope.aliases,phase:true,separate})
 checks.push({...batch,code:'validation-batch'})
 if(!scope.changeId&&!scope.featureId)
  add('phase-integration','review',scope.featureIds,'The assessment owner is ambiguous.',
   'Use a single feature owner or an explicit change for a shared phase.')
 else checks.push(reviewOutcome(m,results,{stage:'phase',changeId:scope.changeId,featureId:scope.featureId,milestone,
  criterionIds,after:batch.lastRunAt,completedAt:batch.completedAt}))
 const mismatch=tasks.filter(t=>{
  const refs=list(t.relatedIds).filter(id=>isTaskTarget(inv.nodes.get(id)))
  return !refs.length||refs.some(id=>!context.isRelevant(t,id))
 }).map(t=>t.id)
 for(const c of scope.checks)if(['plan-flow','plan-mapping','change-package','change-coverage','change-scope'].includes(c.code)&&
   !['ready','not applicable'].includes(c.status))checks.push(c)
 const links=list(quality?.issues).filter(i=>i.ids.some(id=>touched.has(id)))
 const conflicts=list(contracts?.findings).filter(f=>f.level==='conflict'&&f.ids?.some(id=>touched.has(id)))
 const stale=idsFor(tasks,'evidenceIds').filter(id=>m.content?.evidenceState?.[id]!=='Valid')
 const gaps=unique([...list(inv.compatibility).filter(id=>touched.has(id)),...mismatch,...stale,...links.flatMap(i=>i.ids),...conflicts.flatMap(f=>f.ids)])
 add('phase-records',conflicts.length?'blocked':gaps.length?'review':'ready',gaps,
  gaps.length?'Phase references or evidence need attention.':'Phase references are recorded.',
  'Compare the rendered map with implementation, contracts and evidence.')
 return {milestone,changeId:scope.changeId,taskIds,criterionIds,featureIds,caseIds:[...tests],...reviewResult(checks)}
}

export function phaseReviews(m,inv,{quality,contracts,changeId,feature}={}){
 const tasks=list(m.tasks)
 if(!m.schemaVersion||!tasks.some(scoped))return []
 const projection=changeProjection(m,inv)
 const allTasks=new Map(tasks.map(t=>[t.id,t])),results=resultScope(m)
 const reqs=new Map(list(m.requirements).filter(r=>r.text?.trim()).map(r=>[r.id,r.featureId]))
 const goals=new Map(list(m.criteria).filter(c=>c.text?.trim()).map(c=>[c.id,reqs.get(c.requirementId)]))
 const context={quality,contracts,allTasks,results,goals,isRelevant:taskTargetScope(inv)}
 const assigned=new Set(),scopes=[],reports=[]
 const groups=changeId?[{id:changeId}]:projection.groups
 for(const group of groups){
  const declared=new Set(group.directIds||[])
  if(!changeId&&!tasks.some(t=>scoped(t)&&(declared.has(t.id)||group.docs?.includes(t.docId)||t.changeId===group.id)))continue
  const record=changeCompliance(m,inv,{changeId:group.id,planning:true,projection})
  if(!record.changeIds.length)continue
  const owners=new Set(record.directIds)
  const docs=new Set(projection.groups.find(g=>g.id===record.changeIds[0])?.docs)
  const selected=record.taskIds.map(id=>allTasks.get(id)).filter(t=>t&&scoped(t)&&
   (owners.has(t.id)||docs.has(t.docId)||t.changeId===record.changeIds[0]))
  for(const t of selected)assigned.add(t.id)
  const criteria=list(m.criteria).filter(c=>owners.has(c.id)||owners.has(c.requirementId)).map(c=>c.id)
  scopes.push({changeId:record.changeIds[0],aliases:record.aliases,tasks:selected,checks:record.checks,criteria})
 }
 if(!changeId){
  const standalone=new Map()
  for(const t of tasks)if(scoped(t)&&!assigned.has(t.id)){
   const featureIds=unique(list(t.featureIds)).sort(),key=featureIds.join(',')
   if(!standalone.has(key))standalone.set(key,{featureIds,featureId:featureIds.length===1?featureIds[0]:undefined,tasks:[],checks:[]})
   standalone.get(key).tasks.push(t)
  }
  scopes.push(...standalone.values())
 }
 for(const scope of scopes){
  if(!phaseRequired(m,scope.tasks,scope))continue
  const phases=milestones(scope.tasks)
  const group=phases.map(p=>evaluatePhase(m,inv,context,scope,p))
  for(const [i,row] of group.entries()){
   const next=group[i+1]
   const prior=group.slice(0,i).find(r=>r.status!=='ready')
   if(prior){
    row.checks.push({code:'prior-phase',status:'review',ids:prior.taskIds,message:'A prior phase remains open.',action:'Review '+prior.milestone+'.'})
    Object.assign(row,reviewResult(row.checks))
   }
   const available=(next?.taskIds||[]).filter(id=>taskAvailable(allTasks.get(id),allTasks))
   const canStart=available.length>0
   const status=row.status!=='ready'?'review':!next?'final':canStart?'ready':'blocked'
   row.next={status,milestone:next?.milestone,taskIds:next?.taskIds||[],
    ...(status==='ready'?{availableTaskIds:available}:{}),reason:({
    review:'Resolve the current phase checks first.',final:'Review the complete user goal.',ready:'Dependencies permit the next phase. Confirm authorization and access.',
    blocked:'The next phase is waiting for access or prerequisites.'})[status]}
   if(status==='final'){
    const criterionIds=unique([...group.flatMap(r=>r.criterionIds),...list(scope.criteria)])
    const after=Math.max(0,...group.map(r=>Date.parse(r.checks.find(c=>c.code==='phase-integration')?.at)||0))
    row.goal=reviewOutcome(m,results,{stage:'goal',changeId:scope.changeId,featureId:scope.featureId,criterionIds,after})
    row.next.reason=row.goal.message
   }
   if(!feature||row.featureIds.includes(feature))reports.push(row)
  }
 }
 return reports
}
