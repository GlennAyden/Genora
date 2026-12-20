import {taskAvailable} from './task-state.mjs'
import {replacementRecords} from './replacement-records.mjs'
import {changeCompliance} from './workflow-change.mjs'
import {taskStatus,taskSteps} from './delivery-model.mjs'
import {isTaskTarget,taskTargetScope} from './task-target-scope.mjs'

const list=x=>Array.isArray(x)?x:[]
const ids=x=>[...new Set(x.filter(Boolean))]
const index=x=>new Map(list(x).map(a=>[a.id,a]))
// Preflight only. No inferred user consent, execution or run status from a document.
export function planningReadiness(m,inv,{feature,changeId,scale}={}){
 if(scale&&!['small','substantial'].includes(scale))throw Error('Invalid change scale.')
 const change=changeCompliance(m,inv,{featureIds:feature?[feature]:[],changeId,scale,planning:true})
 const checks=[...change.checks]
 const check=(code,ok,ref,message,action)=>checks.push({code,status:ok?'ready':'review',ids:ids(ref),message:ok?message:action,action})
 const tasks=index(m.tasks),criteria=index(m.criteria),requirements=index(m.requirements),cases=index(m.cases)
 const active=change.taskIds.map(id=>tasks.get(id)).filter(t=>t&&taskStatus(t)!=='Cancelled')
 const small=change.scale==='small'
 const explicit=new Set(list(change.directIds))
 const features=new Set([...change.featureIds,...active.flatMap(t=>list(t.featureIds)),feature].filter(Boolean))
 const inScope=c=>features.has(requirements.get(c.requirementId)?.featureId)
 const scoped=[...criteria.values()].filter(inScope)
 const selected=scoped.filter(c=>explicit.has(c.id)||explicit.has(c.requirementId))
 const mapped=new Set(active.flatMap(t=>list(t.criterionIds)))
 const wanted=selected.length?selected:scoped.filter(c=>mapped.has(c.id)||!mapped.size)
 const scopeOk=small&&!change.stage||/^(agreed|planned|in development|in progress)$/i.test(change.stage)
 check('recorded-scope',!!scopeOk,change.changeIds,'Recorded planning stage.','Check scope agreement and proposal status. Never infer authorization.')
 const unplanned=wanted.filter(c=>!mapped.has(c.id)).map(c=>c.id)
 const gaps=[],maps=[],prerequisites=[],tests=[]
 const isRelevant=taskTargetScope(inv)
 const rows=active.map(t=>{
  const declared=list(t.relatedIds).filter(id=>isTaskTarget(inv.nodes.get(id)))
  const refs=declared.filter(id=>isRelevant(t,id))
  const steps=taskSteps(t).filter(step=>step.status!=='Cancelled')
  const goals=list(t.criterionIds)
  const invalid=goals.some(id=>{
   const c=criteria.get(id),r=requirements.get(c?.requirementId)
   return !c?.text?.trim()||!r?.text?.trim()||!list(t.featureIds).includes(r.featureId)
  })
  if(!small&&(!t.milestone?.trim()||!goals.length||!steps.length||steps.some(step=>!step.name?.trim()))||invalid)gaps.push(t.id)
  if(!small&&!refs.length||refs.length!==declared.length||inv.compatibility?.includes(t.id))maps.push(t.id)
  if(list(t.depends).some(id=>!tasks.has(id)||taskStatus(tasks.get(id))==='Cancelled'))prerequisites.push(t.id)
  for(const r of replacementRecords(t)){
   if(r.problem||r.caseIds.some(id=>!cases.has(id)||!list(cases.get(id).criterionIds).some(k=>goals.includes(k))))tests.push(t.id)
  }
  return {id:t.id,phase:t.milestone,criteria:goals,relatedIds:refs,depends:list(t.depends),steps}
 })
 const entry=active.some(t=>taskAvailable(t,tasks))
 check('roadmap',small&&!active.length||active.length&&!gaps.length&&!prerequisites.length&&entry,[...gaps,...prerequisites],'Task structure has an available entry point.','Check phase, task steps, criterion ownership and prerequisites.')
 check('criteria-mapping',wanted.length&&(small||!unplanned.length),unplanned,'Criteria located in the selected scope.','Map agreed acceptance criteria to tasks in this change.')
 check('visual-mapping',(small||!!active.length)&&!maps.length,maps,'Feature-owned or explicitly linked records found. Inspect rendered views separately.','Connect each task to records owned by the criterion’s feature or a declared dependency.')
 if(tests.length)check('replacement-tests',false,tests,'','Check distinct source locations, a remove or retain decision, its compatibility reason and linked cases.')
 const outstanding=checks.filter(c=>!['ready','not applicable'].includes(c.status)).map(c=>c.code)
 const status=checks.some(c=>c.status==='blocked')?'blocked':outstanding.length?'review':'ready'
 return {status,checks,outstanding,roadmap:rows,featureIds:[...features],changeIds:change.changeIds,
  scope:'Plan structure only. Confirm the agreed scope, rendered views, target and authorization separately. No completion evidence required.'}
}
