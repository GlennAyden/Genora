import {reviewLink,reviewIssues} from './navigation.mjs'
import {testLink,recordURL} from './record-links.mjs'
import {pendingReview} from './review-state.mjs'
import {taskStatus} from './delivery-model.mjs'
import {featureURL} from './feature-model.mjs'
import {knownTaskStatus} from './product-data.mjs'
// Use the evaluated gates and technical checks, never the raw count of past runs.
export function targetReadiness(m){
 const c=m.content||{},results=c.environmentResults||[]
 const byPoint=n=>new Map((c.technical?.find(g=>g.point===n)?.items||[]).map(x=>[x.id,x.level]))
 const runtime=byPoint(32),distribution=byPoint(33)
 const releases=m.releases||[],targets=m.targets||[]
 const failures=new Set(['failed','blocked'])
 const platforms=targets.map(t=>{
  const rows=results.filter(x=>x.platformId===t.id&&x.required!==false)
  const packages=releases.filter(r=>r.platformId===t.id)
  const evidence=packages.map(r=>({id:r.id,env:r.environment,status:r.status,level:distribution.get(r.id)}))
  const blocker=(c.findings||[]).some(f=>f.platformId===t.id&&f.blocking&&f.state==='Open')
  const failed=rows.some(x=>failures.has(x.result)||runtime.get(x.runId)==='issue')
  const passed=rows.filter(x=>x.result==='passed').length
  const proven=rows.length>0&&rows.every(x=>x.result==='passed'&&runtime.get(x.runId)==='verified')
  const state=failed||blocker?'Blocked':!rows.length?'Not assessed':proven?'Evidence verified':'Needs verification'
  return {id:t.id,name:t.name||t.platform||t.id,passed,total:rows.length,state,evidence}
 })
 return {platforms,targets,releases,results,failures,distribution,runtime}
}
export function releaseSummary(m,checks){
 const c=m.content||{},features=c.features||[]
 const {platforms,targets,releases,results,failures,distribution}=targetReadiness(m)
 const gates=[]
 function gate(label,status,href,reason){gates.push({label,status,href,reason})}
 const check=(items,ok)=>!items.length?'Not assessed':items.every(ok)?'Met':'Incomplete'
 if(features.length){
  // Each gate combines several checks. Open the first unresolved feature with its actual checklist.
  for(const [key,label] of [['ready','Feature readiness'],['done','Feature completion']]){
   const target=features.find(f=>!f.readiness?.[key])||features[0]
   gate(label,check(features,f=>f.readiness?.[key]),featureURL(target.id?{preview:target.id,detail:'readiness'}:{})+(target.id?'&ft_gate='+key:''))
  }
 }
 const design=(m.screens||[]).filter(s=>s.options?.length||s.designStatus||s.views?.some(v=>v.design))
 const pending=design.find(s=>s.options?.length||s.designStatus!=='Approved')
 if(design.length)gate('Design approval',design.every(s=>!s.designStatus&&!s.options?.length)?'Not assessed':check(design,s=>s.designStatus==='Approved'&&!s.options?.length),pending?.id?recordURL('screens',pending.id):'?view=Design')
 const tasks=(m.tasks||[]).filter(t=>taskStatus(t)!=='Cancelled')
 const blocked=tasks.filter(t=>taskStatus(t)==='Blocked')
 if(tasks.length)gate('Implementation',blocked.length?'Blocked':tasks.every(knownTaskStatus)?check(tasks,t=>taskStatus(t)==='Done'):'Not assessed',
  '?view=Tasks'+(blocked.length?'&task_status=Blocked':''),blocked.length?blocked.length+' blocked · '+blocked[0].id:undefined)
 const info=c.testing?.caseInfo||{}
 const cases=Object.values(info)
 const required=c.testing?.matrix?.filter(x=>x.required)||[]
 const failedRun=results.find(x=>x.required!==false&&failures.has(x.result))
 const failedCase=Object.keys(info).find(id=>['Gagal','Terhambat'].includes(info[id].status))
 const failed=failedRun||failedCase
 const runId=failedRun?.runId
 const caseId=failedRun?.caseId||failedCase
 const targetName=targets.find(t=>t.id===failedRun?.platformId)?.name||failedRun?.platformId
 const inspection=runId&&m.runs?.some(r=>r.id===runId)?testLink('run',runId):
  caseId&&m.cases?.some(t=>t.id===caseId)?testLink('case',caseId):'?view=Testing'
 gate('Validation',failed?'Blocked':check([...cases,...required],x=>x.status==='Lulus'),inspection,
  failed?[caseId||runId,targetName,failedRun?.result||'Follow up'].filter(Boolean).join(' · '):undefined)
 const regression=cases.filter(x=>x.regression)
 if(regression.length)gate('Regression',check(regression,x=>x.status==='Lulus'),'?view=Testing#regression')
 const review=checks.results.some(x=>x.issues.length)
 if(review||checks.results.some(x=>x.stale))gate('Review checklist','Needs review',review?reviewIssues():reviewLink(null,pendingReview))
 const security=c.technical?.find(g=>g.point===36)?.items||[]
 if(security.length||m.controls?.length)gate('Security checks',security.some(x=>x.level==='issue')?'Blocked':
  security.every(x=>x.level==='unknown')?'Not assessed':check(security,x=>x.level==='verified'),'?view=Technical&point=36',security.find(x=>x.level==='issue')?.id)
 const distributionState=!releases.length?'Not assessed':releases.some(x=>distribution.get(x.id)==='issue')?'Needs review':
  releases.every(x=>distribution.get(x.id)==='verified')&&targets.every(t=>releases.some(r=>r.platformId===t.id))?'Verified':'Unverified'
 const blockers=(c.findings||[]).filter(x=>x.state==='Open'&&x.blocking)
 if(blockers.length)gate('Open findings','Blocked',testLink('finding',blockers[0].id),blockers.length+' blocking · '+blockers[0].id)
 const blocking=gates.some(g=>g.status==='Blocked')||platforms.some(t=>t.state==='Blocked')
 const incomplete=gates.some(g=>g.status==='Incomplete')
 const readyForReview=features.length&&distributionState!=='Needs review'&&gates.every(g=>g.status==='Met')&&platforms.every(t=>t.state==='Evidence verified')&&
  !c.staleEvidence?.length&&!checks.warning&&!c.health?.groups?.some(g=>g.items.some(x=>x.level==='issue'))
 const unassessed=gates.every(g=>g.status==='Not assessed')&&!releases.length
 const state=blocking?'Blocked':unassessed?'Not assessed':incomplete?'Not ready':readyForReview?'Ready for review':!features.length&&!cases.length&&!tasks.length&&!releases.length?'Not assessed':'Needs review'
 return {state,gates,platforms,distributionState}
}
