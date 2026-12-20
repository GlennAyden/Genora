import {scopedFindings} from './task-target-scope.mjs'
import {packageId} from './package-alias.mjs'
import {caseScope} from './workflow-case-scope.mjs'
import {replacementRecords} from './replacement-records.mjs'
import {phaseReviews,phaseRequired} from './phase-review.mjs'
import {reviewResult} from './outcome-review.mjs'
import {changeCompliance} from './workflow-change.mjs'
import {batchEvidence} from './workflow-batch.mjs'
import {designCompliance} from './workflow-design.mjs'
import {regression} from './regression.mjs'
import {prioritize} from './testing-model.mjs'
import {regressionPlan} from './regression-plan.mjs'

const list=items=>[...new Set(items.filter(Boolean))]
const scope='Recorded project evidence for the selected work. Timing is declared, not observed. No agent monitoring, test execution or release approval.'
export function workflowCompliance(m,inv,{quality,impact,contracts,feature,scale,changeId,kind}={}){
 if(scale&&!['small','substantial'].includes(scale))throw Error('Use --scale small or substantial.')
 if(changeId&&!packageId(changeId))throw Error('Use the recorded change ID.')
 const checks=[]
 function add(code,status,ids,message,action){
  checks.push({code,status,ids:list(ids).slice(0,64),message,action})
 }
 if(!m.schemaVersion){
  add('legacy','unknown',[],'Legacy evidence is incomplete for automatic workflow assessment.','Review recorded links in place. A format conversion is optional.')
  return {status:'unknown',scope,checks,featureIds:[],changeIds:[]}
 }
 const current=feature?[feature]:changeId?[]:list([...(impact?.featureIds||[]),...quality?.files?.flatMap(f=>f.featureIds)||[]])
 const change=changeCompliance(m,inv,{featureIds:current,changeId,scale})
 const featureIds=list([...current,...change.featureIds||[]])
 const taskIds=change.taskIds||[]
 const canonical=change.changeIds?.[0]||changeId
 const selected=new Set(featureIds)
 const requirements=(m.requirements||[]).filter(r=>selected.has(r.featureId))
 const recorded=new Map((m.features||[]).map(f=>[f.id,f]))
 const missing=featureIds.filter(id=>!recorded.has(id))
 const c=m.content||{},testing=c.testing||{}
 const ids=changeId?[...featureIds,...taskIds]:[]
 if(ids.length){
  impact=prioritize(m,inv,ids,[],testing.caseInfo||{})
  impact.regression=regressionPlan(m,inv,impact,{contracts})
 }
 const plan=impact?.regression
 const cases=plan?.cases||[]
 const mapped=caseScope(m,{taskIds,featureIds,changeId:canonical,aliases:change.aliases,featureId:feature})
 const transitions=(m.tasks||[]).filter(t=>taskIds.includes(t.id)&&t.status!=='Cancelled')
  .flatMap(t=>replacementRecords(t).map(record=>({task:t,record})))
 const requiredTests=list(transitions.flatMap(({record})=>record.caseIds))
 const caseIds=list([...cases.map(row=>row.caseId).filter(id=>!mapped.separate.has(id)),...mapped.required,...requiredTests])
 if(transitions.length){
  const catalog=new Map((m.cases||[]).map(c=>[c.id,c]))
  const invalid=transitions.filter(({task,record})=>record.problem||record.caseIds.some(id=>{
   const c=catalog.get(id)
   return !c||!mapped.tested.has(id)||task.criterionIds?.length&&!c.criterionIds?.some(ac=>task.criterionIds.includes(ac))
  }))
  add('replacement-tests',invalid.length?'review':'ready',invalid.map(x=>x.task.id),
   invalid.length?'Review replacement records and their test mappings.':'Replacement test runs are recorded.',
   'Check source paths, remove or retain decisions, compatibility reasons and regression runs.')
 }
 const registration=missing.length||!featureIds.length&&kind==='feature'?'blocked':featureIds.length?'ready':'unknown'
 add('feature-registration',registration,missing.length?missing:featureIds,
  registration==='ready'?'Selected features have registered IDs.':'A feature owner is missing or unconfirmed.',
  'Review Product and link each changed behavior to an existing feature ID.')
 const covered=new Set((m.criteria||[]).filter(x=>x.text?.trim()).map(x=>x.requirementId))
 const missingNeeds=featureIds.filter(id=>!requirements.some(r=>r.featureId===id&&r.text?.trim()))
 const incomplete=requirements.filter(r=>!covered.has(r.id)).map(r=>r.id)
 const needs=[...missingNeeds,...incomplete]
 add('acceptance-criteria',!featureIds.length?'unknown':needs.length?'review':'ready',needs,
  !needs.length&&featureIds.length?'Requirements link to acceptance criteria.':'Requirements or measurable criteria are incomplete.',
  'Connect the affected requirements to acceptance criteria in Product.')
 checks.push(...designCompliance(m,inv,{featureIds,screenIds:change.screenIds,changeId:canonical,scale:change.scale||scale}))
 checks.push(...change.checks)
 const batch=batchEvidence(m,inv,{taskIds,caseIds,featureIds,changeId:canonical,aliases:change.aliases,separate:mapped.separate})
 checks.push({...batch,code:'validation-batch'})
 const related=new Set([...(impact?.findingIds||[]),...plan?.risks?.map(x=>x.findingId)||[]])
 const verified=new Set(cases.filter(x=>x.status==='ready').map(x=>x.caseId))
 const bugs=scopedFindings(m,inv,{tasks:(m.tasks||[]).filter(t=>taskIds.includes(t.id)),featureIds,caseIds,related})
 const open=bugs.filter(f=>f.blocking&&f.state==='Open')
 const incompleteBugs=bugs.filter(f=>f.state!=='Accepted'&&f.state!=='Rejected'&&
  (!f.regressionCaseId||!verified.has(f.regressionCaseId)||
   (f.regression||regression(f,inv,verified,c.environmentResults)).missing.length))
 const regressionStatus=open.length?'blocked':incompleteBugs.length?'review':bugs.length?'ready':kind==='fix'?'unknown':'not applicable'
 add('permanent-regression',regressionStatus,[...open,...incompleteBugs].map(f=>f.id),
  regressionStatus==='ready'?'Relevant defects have permanent regression cases and current evidence.':
   regressionStatus==='not applicable'?'No related defect is recorded.':'The defect record, permanent regression or current proof needs review.',
  'Record the trigger, permanent test, command and result. Explain a cross-component test when a unit test is insufficient.')
 add('documentation',quality?.status||'unknown',quality?.issues?.flatMap(x=>x.ids)||[],
  quality?.status==='ready'?'Documentation is traceable in the reviewed scope.':'Documentation checks require attention.',
  'Review the documentation findings and the recorded contract changes.')
 const touched=new Set([...featureIds,...impact?.ids||[],...change.screenIds||[]])
 // Contract discrepancies and open defects have their own checks. A
 // blocked retest plan does not mean a specific run failed.
 const evidence=!cases.length?'unknown':cases.some(x=>x.status==='blocked')?'blocked':
  plan?.gaps?.some(g=>!g.code.startsWith('contract-'))||cases.some(x=>x.status!=='ready')?'review':'ready'
 add('test-evidence',evidence,cases.filter(x=>x.status!=='ready').map(x=>x.caseId),
  evidence==='ready'?'Current evidence covers the mapped retest scope.':'Some required outcomes or mappings are unverified.',
  'Check the retest plan by case, platform, device and environment.')
 const unresolved=(contracts?.findings||[]).filter(r=>r.ids?.some(id=>touched.has(id))||
   r.path&&impact?.paths?.includes(r.path))
 if(unresolved.length)add('contract-review',unresolved.some(f=>f.level==='conflict')?'blocked':'review',
  unresolved.flatMap(f=>f.ids),'Some contract observations need review.','Review source locations and confirm the intended contract.')
 // Legacy records remain on their original completion policy. New scoped tasks
 // opt into phase and goal checks through the documented trace or an assessment.
 const active=(m.tasks||[]).filter(t=>taskIds.includes(t.id)&&t.status!=='Cancelled')
 if(phaseRequired(m,active,{changeId:canonical,featureIds})){
  const reports=c.phaseReviews||phaseReviews(m,inv,{quality,contracts,changeId:canonical})
  const applicable=reports.filter(r=>(!canonical||r.changeId===canonical)&&r.taskIds.some(id=>taskIds.includes(id)))
  const closed=new Set(applicable.filter(p=>p.status==='ready').flatMap(p=>p.taskIds))
  const open=active.filter(t=>!closed.has(t.id))
  const finals=applicable.filter(p=>p.goal)
  if(open.length||!finals.length)add('goal-outcome',applicable.some(r=>r.status==='blocked')?'blocked':'review',
   open.map(t=>t.id),'Phase checks are incomplete.','Check each affected milestone and evaluate the user goal after integration.')
  else for(const {goal} of finals)checks.push(goal)
 }
 return {scope,featureIds,changeIds:change.changeIds||[],taskIds,scale:change.scale||scale,...reviewResult(checks)}
}
