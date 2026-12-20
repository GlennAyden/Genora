import {groupBy} from './product-data.mjs'
import {testLink} from './record-links.mjs'
import {isCoverageGap} from './testing-view.mjs'
import {statusLabel} from './ui-status.mjs'
import {validationModel} from './validation-model.mjs'
import {groupIds,ids,list,name,rows,safeHref,safeText,text,uniqueIndex,validDate} from './workspace-data-shared.mjs'

// Project only named scalar fields. Raw logs, configuration and source bodies stay out of the view.
export function fields(row,keys){
 const out={}
 for(const key of keys.split(' ')){
  const v=row?.[key]
  out[key]=typeof v==='boolean'||Number.isFinite(v)?v:safeText(v)
 }
 return out
}
export const strings=xs=>list(xs).map(safeText).filter(Boolean)
const scope='platformId device environment revision'
const own=(obj,id)=>obj&&Object.hasOwn(obj,id)?obj[id]:null

function coverageData(m){
 const t=m.content.testing||{}
 const revision=text(m.testing?.revision)||text(t.revision)
 const reports=rows(t.reports).map(r=>{
  const matches=r.state==='current'&&revision&&revision===r.revision
  const metrics=matches&&r.tool==='istanbul'?rows(r.metrics).map(metric=>{
   const {total,covered,pct}=metric
   const valid=Number.isSafeInteger(total)&&total>0&&Number.isSafeInteger(covered)&&covered>=0&&covered<=total
   return {name:text(metric.name),total,covered,pct:valid&&Number.isFinite(pct)&&Math.abs(pct-covered*100/total)<.012?pct:null}
  }):[]
  return {...fields(r,'tool path state reason '+scope),metrics,current:!!matches}
 })
 const matrix=rows(t.matrix).map(r=>({...fields(r,'featureId kind required'),caseIds:ids(r.caseIds),
  status:statusLabel(r.status)??null,sourceStatus:text(r.status),gap:!!isCoverageGap(r),gaps:strings(r.gaps)}))
 const files=rows(t.files).map(f=>({...fields(f,'path found origin'),caseIds:ids(f.caseIds)}))
 const current=reports.filter(r=>r.metrics.some(x=>x.pct!=null))
 return {matrix,files,reports,revision,code:current.length?current:null,limits:strings(t.limits),
  discovery:t.discovery?fields(t.discovery,'state declarations inspected skipped canOptIn'):null}
}

function retestData(m){
 const c=m.content,review=c.reviewedImpact
 const revision=c.revision||c.registry?.revision
 // A scope selected for one change cannot replace the project-wide queue.
 const selected=Array.isArray(review?.items)&&(!review.revision||review.revision===revision)&&
  !review.changeId&&!review.featureId&&!review.scope?.changeId&&!review.scope?.featureId
 const impact=selected?review:c.testing?.impact
 const p=impact?.regression
 const regression=p?{...fields(p,'status scope'),reasons:strings(p.reasons),limits:strings(p.limits),
  coverage:p.coverage?fields(p.coverage,'required current stale missing unverified passed failed blocked'):null,
  cases:rows(p.cases).map(x=>({...fields(x,'caseId kind status priority regression reason'),findingIds:ids(x.findingIds),
   targets:rows(x.targets).map(t=>({...fields(t,scope+' required runId result evidence runtime'),evidenceIds:ids(t.evidenceIds)}))})),
  risks:rows(p.risks).map(r=>fields(r,'findingId caseId targetId severity priority state blocking platformId')),
  gaps:rows(p.gaps).map(g=>({...fields(g,'code caseId featureId platformId findingId kind check'),ids:ids(g.ids)})),
  platforms:ids(p.platforms),documents:rows(p.documents).map(d=>fields(d,'id path'))}:null
 return {source:selected?'reviewed':impact?'proposed':null,revision:text(impact?.revision),regression,
  omittedReview:!!review&&!selected,limits:strings(impact?.limits),paths:strings(impact?.paths),
  ids:ids(impact?.ids),featureIds:ids(impact?.featureIds),findingIds:ids(impact?.findingIds),
  items:rows(impact?.items).map(x=>({...fields(x,'caseId reason indirect'),reasons:strings(x.reasons)}))}
}

function history(m,context){
 const c=m.content,index=uniqueIndex(m.runs)
 const runs=[...index.values()].map(r=>({...fields(r,'id caseId result runtime runtimeName '+scope),
  at:validDate(r.at),evidenceIds:ids(r.evidenceIds),issues:strings(own(c.testing?.runIssues,r.id))}))
 runs.sort((a,b)=>(Date.parse(b.at)||0)-(Date.parse(a.at)||0))
 const byId=new Map(runs.map(r=>[r.id,r]))
 const results=rows(c.environmentResults).map(r=>{
  const linked=byId.get(r.runId)
  const matches=linked&&linked.caseId===r.caseId&&['platformId','device','environment','revision'].every(k=>r[k]==null||r[k]===linked[k])
  const run=matches?linked:null
  // A stale reference must not open a different target's history row in CaseDetail.
  const conflict=!!linked&&!matches
  const platformId=r.platformId??run?.platformId
  return {...fields({...run,...r},'caseId result runtime runtimeName '+scope),required:r.required!==false,
   runId:conflict?null:safeText(r.runId),conflictingRunId:conflict?safeText(r.runId):null,
   evidenceIds:conflict?[]:ids(run?.evidenceIds,r.evidenceIds),issues:ids(run?.issues,strings(r.issues)),
   conflictIds:ids(r.conflictIds),ambiguousRevisionIds:ids(r.ambiguousRevisionIds),
   missingRun:!!r.runId&&!matches,missingPlatform:!!platformId&&!context.targetIds.has(platformId)}
 })
 return {runs,results}
}

function inventory(m,context,runs,findings,features){
 const declared=uniqueIndex(m.cases),byCase=groupBy(runs,'caseId')
 const regressions=groupBy(findings,'regressionCaseId')
 // Reverse the passport projection to include matrix and criterion mappings without
 // inferring ownership from shared platforms or duplicating the feature selector.
 const byFeature=groupIds(rows(features?.items).filter(f=>!f.ambiguous),f=>f.caseIds)
 return context.caseIds.map(id=>{
  const test=declared.get(id),info=own(m.content.testing?.caseInfo,id)
  const executions=byCase.get(id)||[]
  const bugs=regressions.get(id)||[]
  return {id,name:safeText(name(test))||id,...fields(test,'kind targetId expected reproduction testFile testReason'),
   status:statusLabel(info?.status)??null,sourceStatus:text(info?.status),sourceSignal:text(info?.sourceSignal),
   regression:!!info?.regression||bugs.length>0,findingIds:ids(bugs.map(x=>x.id)),declared:!!test,
   featureIds:ids(info?.featureIds,test?.featureIds,byFeature.get(id)).filter(k=>safeText(k)&&!context.ambiguousFeatures.has(k)),
   criterionIds:ids(test?.criterionIds),
   relatedIds:ids(info?.relatedIds,test?.relatedIds),sources:strings(info?.sources),
   targets:rows(test?.targets).map(t=>fields(t,'targetId device environment')),environments:strings(test?.environments),
   runIds:ids(executions.map(r=>r.id)),evidenceIds:ids(test?.evidenceIds,executions.flatMap(r=>r.evidenceIds))}
 })
}

export function testingData(m,context,overview,features){
 const c=m.content,t=c.testing||{}
 const findings=rows(c.findings).map(f=>({...fields(f,'id state severity priority blocking targetId platformId device reason fix'),
  name:safeText(name(f)),regressionCaseId:text(f.regressionCaseId)||text(f.regression?.caseId),
  missing:strings(f.regression?.missing),evidenceIds:ids(f.evidenceIds)}))
 const {runs,results}=history(m,context)
 const cases=inventory(m,context,runs,findings,features)
 const coverage=coverageData(m),retest=retestData(m)
 // Use the same case buckets and actions as Validation, including metadata-only cases.
 const data=validationModel({...m,cases,runs,targets:rows(m.targets),content:{...c,findings,
  environmentResults:results,testing:{...t,matrix:rows(t.matrix).filter(r=>text(r.kind)),files:coverage.files,impact:retest}}})
 const total=overview.snapshot.tests
 const uncertain=total==null||cases.some(x=>!x.status)
 const metric=label=>uncertain?null:data.metrics.find(x=>x.label===label)?.ids.length??0
 const {gates,platforms}=overview.release
 const completeHistory=Array.isArray(m.runs)&&runs.length===list(m.runs).length
 const summary={total,passed:overview.passedTests??(total===0?0:null),failed:metric('Failed'),blocked:metric('Blocked'),
  pending:uncertain?null:data.metrics.filter(x=>!['Passed','Failed','Blocked'].includes(x.label)).reduce((n,x)=>n+x.ids.length,0),
  executed:completeHistory&&total!=null?data.executed:null,runs:Array.isArray(m.runs)?context.runIds.size:null,
  gaps:Array.isArray(t.matrix)?coverage.matrix.filter(x=>x.gap).length:null,
  retest:retest.source?data.rerun:null,status:gates.find(x=>x.label==='Validation')?.status??null}
 const linked=new Map(overview.attention.filter(x=>x.domain==='Validation').map(x=>[x.href,x]))
 for(const [kind,items] of [['case',cases],['finding',findings]])
  for(const x of items)if(!linked.has(testLink(kind,x.id)))linked.set(testLink(kind,x.id),{id:x.id})
 const attention=data.actions.map(a=>{
  const row=linked.get(a.href)
  return {id:row?.id||a.href,title:safeText(a.name),priority:row?.priority||a.badge,
   detail:safeText(a.detail),href:safeHref(a.href)}
 })
 return {summary,attention,cases,results,runs,findings,coverage,retest,platforms,gates,evidence:context.evidence}
}
