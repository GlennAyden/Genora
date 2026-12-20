import {healthCounts} from './product-data.mjs'
import {reviewState} from './review-state.mjs'
import {availability,ids,list,page,pending,rows,safeText,text,uniqueIndex} from './workspace-data-shared.mjs'
import {fields,strings,testingData} from './workspace-data-quality-testing.mjs'

const check=x=>({...fields(x,'id code status level message action at reason path'),ids:strings(x.ids)})
const checks=xs=>rows(xs).map(check)
function healthData(c){
 const quality=c.projectQuality,workflow=c.workflow,contracts=c.contracts
 const groups=rows(c.health?.groups).map(g=>({...fields(g,'name scope'),
  items:rows(g.items).map(x=>({...fields(x,'id code kind message level point targetId relatedId platformId'),
   caseIds:ids(x.caseIds),evidenceIds:ids(x.evidenceIds)}))}))
 const items=groups.flatMap(g=>g.items)
 return {groups,counts:Array.isArray(c.health?.groups)?healthCounts(items):null,revision:text(c.revision)||text(c.registry?.revision),
  total:Array.isArray(c.health?.groups)?items.length:null,
  projectQuality:quality?{...fields(quality,'status comparison total'),issues:checks(quality.issues),
   truncated:quality.total>list(quality.issues).length,files:rows(quality.files).map(f=>fields(f,'path status'))}:null,
  workflow:workflow?{...fields(workflow,'status scope scale'),checks:checks(workflow.checks),outstanding:ids(workflow.outstanding)}:null,
  contracts:contracts?{counts:fields(contracts.counts,'conflict review omitted'),findings:checks(contracts.findings)}:null}
}

function integrityData(c){
 const r=c.registry,checks=c.importChecks
 const issues=xs=>rows(xs).map(x=>({label:safeText(x.label),ids:strings(x.ids)}))
 const levels=Object.entries(checks?.levels||{}).map(([key,v])=>[key,fields(v,'status cases runs targets platforms filesChecked expected')])
 return {revision:text(r?.revision)||text(c.revision),previous:text(r?.previous),issues:strings(r?.issues),
  warnings:ids(strings(c.referenceWarnings),strings(c.warnings)),state:text(r?.integrity?.state)||text(c.integrity?.state),
  entries:Array.isArray(r?.entries)?r.entries.length:null,links:Array.isArray(r?.links)?r.links.length:null,
  importChecks:checks?{...fields(checks,'status scope'),levels:Object.fromEntries(levels),gaps:issues(checks.gaps),
   review:issues(checks.review),notes:strings(checks.notes),assessment:checks.assessment?fields(checks.assessment,'status scope'):null}:null}
}

function scopeData(m){
 const c=m.content,source=c.sourceScope,docs=rows(m.sharing?.documents)
 const phaseReviews=rows(c.phaseReviews).map(p=>({...fields(p,'milestone changeId status'),taskIds:ids(p.taskIds),
  criterionIds:ids(p.criterionIds),featureIds:ids(p.featureIds),caseIds:ids(p.caseIds),checks:checks(p.checks),
  next:p.next?{...fields(p.next,'status reason milestone'),taskIds:ids(p.next.taskIds),availableTaskIds:ids(p.next.availableTaskIds)}:null,
  goal:p.goal?check(p.goal):null}))
 return {phaseReviews,outcomes:rows(m.testing?.outcomes??c.testing?.outcomes).map(o=>({
  ...fields(o,'stage changeId featureId milestone revision at verdict'),caseIds:ids(o.caseIds)})),
  sourceScope:source?{...fields(source,'generator revision active baseline schema architecture standards'),documents:strings(source.documents)}:null,
  sharing:Array.isArray(m.sharing?.documents)?{mode:text(m.sharing.mode),documents:docs.length,
   flagged:docs.filter(d=>rows(d.issues).some(i=>i.blocking)).length,external:docs.filter(d=>d.external).length}:null,
  screenEvidence:c.screenEvidence?fields(c.screenEvidence,'screens sourceMapped code design prototype implemented runtime visual'):null}
}

function reviewData(m,context,overview){
 const {reviewStats:stats,reviewState:state}=context
 const revision=text(m.review?.revision)
 const groups=overview.domains.map((d,i)=>({domain:d.name,items:context.review.groups[i].map(id=>{
  const value=Object.hasOwn(state.checks,id)?state.checks[id]:null
  return {id,status:reviewState(value,revision),revision:text(value?.revision),note:safeText(value?.note)}
 })}))
 return {domains:overview.domains,revision,groups,warning:safeText(stats.warning),stale:state.stale,
  recovery:rows(state.recovery).map(x=>fields(x,'source revision at active current location'))}
}

function visualData(design){
 return design.screens.flatMap(s=>s.views.map(v=>{
  const comparison=v.comparison
  const comparable=!!(v.design&&v.actual&&comparison&&comparison.comparable!==false&&
   !['stale','incompatible','incomparable','missing','mismatch'].includes(comparison.state))
  return {screenId:s.id,viewId:text(v.id),platformId:text(v.platformId)||s.platformId,
   ...fields(v,'device state theme orientation width height designRevision'),design:v.design,actual:v.actual,
   prototypeImage:v.prototypeImage,prototypeComparison:v.prototypeComparison,
   comparison:comparison?{...comparison,verified:comparable&&comparison.verified===true&&comparison.state!=='provisional',
    percent:comparable?comparison.percent??null:null}:null,diff:comparable?v.diff:null,delta:comparable?v.delta:null}
 }))
}

function runtimeData(context,{runs,results}){
 const checks=uniqueIndex(context.technical.get(32)),index=uniqueIndex(runs)
 const current=new Set(results.map(x=>x.runId).filter(Boolean))
 function item(row,runId,history){
  const proof=checks.get(runId)
  const missing=row.missingRun||row.missingPlatform
  const level=missing||!proof||proof.level==='verified'&&(!row.runtime||row.runtime==='contract')?'unknown':proof.level
  return {...fields(row,'caseId platformId device environment revision runtime runtimeName result'),runId,history,
   evidenceIds:row.evidenceIds,level,reason:missing?'Run or target details unavailable':safeText(proof?.reason),
   message:safeText(proof?.message)}
 }
 return [...results.map(r=>item(r,r.runId,false)),...[...index.values()].filter(r=>!current.has(r.id)).map(r=>item(r,r.id,true))]
}

export function qualityData(m,context,overview,design,features){
 const c=m.content,t=c.testing
 const testing=testingData(m,context,overview,features)
 const {cases,runs,results,coverage,retest,evidence}=testing
 const review=reviewData(m,context,overview),integrity=integrityData(c),health=healthData(c),scope=scopeData(m)
 const visual=visualData(design),runtimes=runtimeData(context,testing)
 const deferred=key=>pending(m,key)
 const casesState=deferred('testing')?'pending':availability(testing.summary.total==null?null:cases,
  cases.some(x=>!x.declared||!x.status)||list(m.cases).length!==cases.length)
 const resultState=deferred('environmentResults')?'pending':availability(c.environmentResults,results.some(x=>x.missingRun||x.missingPlatform))
 const referenced=ids(...[cases,runs,results,testing.findings].map(items=>items.flatMap(row=>row.evidenceIds)))
 const hasEvidence=Array.isArray(m.evidence)||list(c.staleEvidence).length||referenced.length
 const missing=!!list(c.staleEvidence).length||evidence.some(e=>e.stale||e.ambiguous||['Missing','Outdated'].includes(e.status))||
  referenced.some(id=>!context.evidenceById.has(id))
 const mapped=t?.matrix||t?.files||t?.reports
 const hasScope=c.phaseReviews||m.testing?.outcomes||c.testing?.outcomes||scope.sourceScope||scope.sharing||scope.screenEvidence
 return page({
  cases:casesState,summary:casesState,results:resultState,findings:availability(c.findings),
  runs:availability(m.runs,runs.length!==list(m.runs).length),evidence:availability(hasEvidence?evidence:null,missing),
  coverage:deferred('testing')?'pending':availability(mapped?[...coverage.matrix,...coverage.files,...coverage.reports]:null,
   coverage.discovery?.state==='partial'||coverage.reports.some(r=>!r.current)),
  retest:deferred('testing')?'pending':availability(retest.source?retest.items:null,retest.omittedReview),
  health:deferred('health')?'pending':availability(c.health?.groups??c.projectQuality??c.workflow??c.contracts,health.projectQuality?.truncated),
  integrity:deferred('registry')?'pending':availability(c.registry??c.importChecks??c.referenceWarnings??c.integrity,context.registryMismatch),
  visual:design.hasUI===false?'empty':design.availability.views,
  runtimes:deferred('technical')?'pending':availability(context.technical.has(32)||results.length||runs.length?runtimes:null,
   !!runtimes.length&&!context.technical.has(32)),
  review:availability(m.review?.domains,!!review.warning||overview.availability.domains==='partial'),
  scope:availability(hasScope),platforms:overview.availability.platforms
 },{...testing,health,integrity,visual,runtimes,review,scope})
}
