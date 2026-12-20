import {list,rows,safeText,validDate,uniqueIndex} from './workspace-data-shared.mjs'
import {cleanIds,ref} from './development-data-context.mjs'
import {planText,check} from './development-data-planning-checks.mjs'
import {reviewOutcome,resultScope,reviewStatus} from './outcome-review.mjs'

export function validationSummary(requirements,criteria){
 const active=criteria.filter(c=>c.required)
 const openIds=active.filter(c=>c.state!=='Passed').map(c=>c.id)
 const partial=requirements.coverage.total==null||requirements.coverage.passed==null
 return {applicable:partial?null:active.length,total:partial?null:criteria.length,
  passed:partial?null:active.length-openIds.length,open:partial?null:openIds.length,
  excluded:partial?null:criteria.length-active.length,openIds,partial,
  unmapped:partial?null:active.filter(c=>c.state==='Test needed').length}
}

const kinds=[
 ['behavior','Behavior',['functional','behavior','e2e']],
 ['ui','UI',['ui','visual','accessibility']],
 ['integration','Integration',['integration','api','contract']],
 ['data','Data',['data','database','migration']],
 ['regression','Regression',['regression']],
 ['access','Access',['access','security','privacy']],
 ['performance','Performance',['performance','load']]
]
const allowed=r=>!r.private&&r.shared!==false
export function domainChecks(ctx,work,assessments){
 const record=ctx.groups.get(work.id).finalValidation
 const available=record&&allowed(record)&&(record.changeId==null||record.changeId===work.id)&&
  (record.projectId==null||record.projectId===ctx.project.id)&&(record.revision==null||record.revision===ctx.snapshot.revision)
 const declared=available?rows(record.checks).filter(allowed):[]
 const cases=uniqueIndex(ctx.input.cases)
 return kinds.map(([kind,title,names])=>{
  const matches=declared.filter(r=>r.kind===kind)
  const item=matches.length===1?matches[0]:null
  const reason=planText(item?.reason)
  const ids=cleanIds(item?.caseIds)
  const related=assessments.filter(a=>{
   if(!a.required||!a.caseId)return false
   const source=cases.get(a.caseId)
   return ids.includes(a.caseId)||names.includes(source?.kind?.toLowerCase?.())||
    kind==='regression'&&(source?.regression===true||source?.purpose==='regression')
  })
  const gaps=related.flatMap(a=>a.limits)
  const excluded=item?.applies===false&&reason&&!related.length
  const applies=excluded?false:related.length||item?.applies===true?true:null
  if(matches.length>1||item?.applies===false&&!excluded)
   gaps.push(check('scope','Review the exclusion, its reason and any conflicting evidence.'))
  if(applies===true&&!related.length||ids.some(id=>!related.some(a=>a.caseId===id)))
   gaps.push(check('mapping','No matching assessment is available for a declared check.'))
  const passed=applies&&related.length&&!gaps.length&&related.every(a=>a.state==='Passed')
  const state=excluded?'Excluded':passed?'Passed':applies==null?'Unknown':'Needs review'
  return {kind,title,state,applies,reason:reason||gaps[0]?.reason||(passed?'The linked checks passed.':
   'No scope recorded for this check.'),targets:related.map(a=>a.target),proofs:related.flatMap(a=>a.current),
   caseIds:cleanIds(related.map(a=>a.caseId)),gaps}
 })
}

const issue=(code,status,reason,ids=[])=>({code,status,reason,refs:cleanIds(ids).map(id=>ref('record',id))})
export function scopeBoundary(ctx,work){
 const raw=rows(ctx.input.content?.phaseReviews)
 const reports=ctx.workspace.quality.scope.phaseReviews.filter((p,i)=>p.changeId===work.id&&raw[i]&&allowed(raw[i])&&
  (raw[i].revision==null||raw[i].revision===ctx.snapshot.testingRevision))
 const times=reports.flatMap(p=>p.checks.filter(c=>c.code==='phase-integration').map(c=>validDate(c.at))).filter(Boolean)
 const asOf=times.sort((a,b)=>Date.parse(b)-Date.parse(a))[0]??null
 return {asOf,reports}
}

// An authored verdict and a verified outcome are separate. Reuse the same
// decision algorithm as phase review, without invoking any CLI or launching tests.
export function goalAssessment(ctx,scope,criteria,summary,boundary,domains){
 const m=ctx.input,checks=[]
 const testing=m.testing?.outcomes!=null?m.testing:m.content?.testing
 const records=rows(testing?.outcomes).filter(o=>o.stage==='goal'&&o.changeId===scope.changeId&&!o.featureId&&o.milestone==null)
 const reports=boundary.reports.map(p=>p.goal).filter(Boolean)
 const ordered=records.filter(allowed).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))
 const first=ordered[0],at=validDate(first?.at)
 const ambiguous=records.length!==ordered.length||ordered.some(o=>!validDate(o.at))||
  at&&ordered.slice(1).some(o=>Date.parse(o.at)===Date.parse(at))
 const latest=ambiguous?null:first
 const required=criteria.filter(c=>c.required)
 const blocked=required.filter(c=>['Blocked','Failed'].includes(c.state))
 if(blocked.length)checks.push(issue('target','blocked','A required check failed or is blocked.',blocked.map(c=>c.id)))
 if(summary.partial||!summary.applicable||summary.open)
  checks.push(issue('coverage',summary.partial||!summary.applicable?'unknown':'review',
   !summary.applicable?'Applicable coverage is not established.':'Review the remaining criteria.',summary.openIds))
 if(domains.some(d=>d.gaps.length&&d.applies!==false))checks.push(issue('domains','review','Some checks require review.'))
 if(boundary.reports.some(p=>p.status!=='ready'))checks.push(issue('phase','review','A required phase is still open.'))
 for(const report of reports)checks.push(issue('phase-goal',safeText(report.status)||'unknown',
  planText(report.message)||'Check the phase assessment.',report.ids))
 if(ambiguous)checks.push(issue('outcome-scope','review','A unique, accessible goal review cannot be established.'))
 else if(latest){
  const aligned=scope.revision&&latest.revision===scope.revision&&testing.revision===scope.revision&&
   (latest.projectId==null||latest.projectId===ctx.project.id)
  const valid=Array.isArray(latest.caseIds)&&cleanIds(latest.caseIds).length===latest.caseIds.length&&
   latest.caseIds.every(id=>required.some(c=>c.caseIds.includes(id)))
  if(!aligned||!valid||typeof latest.summary!=='string')
   checks.push(issue('outcome-scope',aligned&&latest.verdict!=='met'?'blocked':'review',
    'Review the declared goal, cases, revision and source.'))
  else{
   const model={...m,testing:{...testing,outcomes:ordered},cases:rows(m.cases),runs:rows(m.runs),evidence:rows(m.evidence),
    content:{...m.content,environmentResults:rows(m.content?.environmentResults)}}
   const result=reviewOutcome(model,resultScope(model),{stage:'goal',changeId:scope.changeId,
    criterionIds:required.map(c=>c.id),after:Date.parse(scope.asOf)||0})
   checks.push(issue(result.code,result.status,result.message,result.ids))
  }
 }else if(!reports.length)checks.push(issue('goal-outcome','unknown','No scoped goal outcome has been recorded.'))
 return {stage:'goal',recordedVerdict:safeText(latest?.verdict),at:validDate(latest?.at),
  revision:safeText(latest?.revision),checks,status:reviewStatus(checks)}
}
