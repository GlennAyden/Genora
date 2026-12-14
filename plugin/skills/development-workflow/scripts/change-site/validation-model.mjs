import {caseURL,runtimeLabel,isCoverageGap} from './testing-view.mjs'
import {testLink,testingHref} from './record-links.mjs'
import {statusLabel} from './ui-status.mjs'
import {statusKey} from './review-filters.mjs'
import {records} from './product-data.mjs'

export function coverageHref(row){
 if(!row?.featureId||!row.kind)return '?view=Testing#coverage'
 const params=new URLSearchParams({view:'Testing',tc_feature:row.featureId,tc_kind:row.kind})
 if(row.status)params.set('tc_status',statusKey(row.status))
 return '?'+params+'#matrix'
}

export function validationModel(m){
 const c=m.content||{},testing=c.testing||{},info=testing.caseInfo||{}
 const cases=records(m.cases),runs=records(m.runs),targets=records(m.targets)
 const {metrics,buckets}=caseMetrics(cases,info)
 const actions=[],linked=new Set()
 for(const f of [...c.findings||[]].filter(f=>f.state==='Open').sort((a,b)=>Number(!!b.blocking)-Number(!!a.blocking)||String(a.priority).localeCompare(String(b.priority)))){
  const id=f.regressionCaseId||f.regression?.caseId
  if(id)linked.add(id)
  actions.push({name:f.name||f.id,detail:[f.id,id,f.priority,f.blocking&&'Blocks completion'].filter(Boolean).join(' · '),href:testLink('finding',f.id),badge:f.blocking?'Blocking':'Open'})
 }
 for(const status of ['Failed','Blocked','Retest required','File not confirmed','Not run']){
  const ids=(buckets.get(status)||[]).filter(id=>!linked.has(id))
  if(ids.length)actions.push({name:ids.length===1?cases.get(ids[0]).name||ids[0]:ids.length+' test cases',detail:ids.slice(0,4).join(' · ')+(ids.length>4?' …':''),badge:status,href:caseHref(ids)})
 }
 const features=records(c.features)
 for(const row of testing.matrix||[]){
  if(!isCoverageGap(row))continue
  actions.push({name:features.get(row.featureId)?.name||row.featureId,detail:row.featureId+' · '+row.kind.toUpperCase(),badge:statusLabel(row.status),href:coverageHref(row)})
 }
 const unmapped=(testing.files||[]).filter(f=>!f.caseIds?.length)
 if(unmapped.length)actions.push({name:unmapped.length===1?'1 test file':unmapped.length+' test files',badge:'Unmapped',detail:unmapped[0].path+(unmapped.length>1?' …':''),href:'?view=Testing&tc_unmapped=1#inventory'})
 if(c.staleEvidence?.length)actions.push({name:'Evidence to recheck',detail:c.staleEvidence.length+' recorded',badge:'Review',href:testingHref('evidence')})
 const results=(c.environmentResults||[]).map(r=>{
  const run=runs.get(r.runId)
  const target=targets.get(r.platformId)
  return {name:target?.name||target?.platform||r.platformId||'Target not specified',id:r.caseId,
   context:[r.device,r.environment,r.required===false&&'Optional'].filter(Boolean).join(' · '),
   proof:run?[runtimeLabel(run),run.revision||'Revision unknown'].join(' · '):'No run recorded',
   status:resultLabel(r.result),href:run?testLink('run',run.id):testLink('case',r.caseId)}
 })
 return {metrics,actions,results,total:cases.size,runs:runs.size,executed:new Set([...runs.values()].filter(r=>cases.has(r.caseId)).map(r=>r.caseId)).size,
  rerun:testing.impact?.items?.filter(x=>info[x.caseId]?.status!=='Lulus').length||0}
}
export function caseHref(ids){
 const url=caseURL('https://studio.invalid/?view=Testing',ids)
 return url.search+url.hash
}
export const resultLabel=value=>({passed:'Passed',failed:'Failed',blocked:'Blocked',unverified:'Retest required',untested:'Not run'})[value]||value||'Unknown'

export function caseMetrics(cases,info){
 const buckets=new Map()
 for(const id of cases.keys()){
  const status=statusLabel(info[id]?.status)||'Unknown'
  if(!buckets.has(status))buckets.set(status,[])
  buckets.get(status).push(id)
 }
 const metrics=['Passed','Failed','Not run','Blocked',...[...buckets.keys()].filter(x=>!['Passed','Failed','Not run','Blocked'].includes(x))]
  .map(label=>({label,ids:buckets.get(label)||[]}))
 return {metrics,buckets}
}
