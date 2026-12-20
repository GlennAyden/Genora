import {caseRows} from './target-evidence.mjs'

const key=r=>JSON.stringify([r.platformId,r.device,r.environment])
const byId=list=>new Map((list||[]).map(x=>[x.id,x]))
const severity=['Critical','High','Medium','Low','Cosmetic']
const rank=r=>r?.blocking&&r.state==='Open'?-1:severity.includes(r?.severity)?severity.indexOf(r.severity):severity.length

// Evaluation owns the execution result. A plan can narrow the scope or
// withhold readiness, never turn an unverified run into a pass.
function targetResults(m,rows,states,issues){
 const scopes=caseRows(m),runs=byId(m.runs),evaluated=new Map()
 for(const r of rows){
  if(!evaluated.has(r.caseId))evaluated.set(r.caseId,new Map())
  evaluated.get(r.caseId).set(key(r),r)
 }
 return c=>{
  const observed=evaluated.get(c.id)||new Map()
  const targets=new Map(scopes(c).map(({run,...scope})=>[key(scope),{...scope,runId:run?.id}]))
  for(const [id,row] of observed)if(!targets.has(id))targets.set(id,row)
  const results=[]
  for(const [id,scope] of targets){
   const {platformId,device,environment,runId}=scope
   const run=runs.get(runId),row=observed.get(id)
   const same=!!run&&run.caseId===c.id&&key(run)===id&&row?.runId===runId
   const evidenceIds=run?.evidenceIds||[]
   const revision=m.schemaVersion&&m.testing?.revision
   const evidence=!run||!evidenceIds.length||evidenceIds.some(i=>states[i]==='Missing')?'missing':
    revision&&run.revision!==revision||evidenceIds.some(i=>states[i]==='Outdated')?'stale':
    !same||issues[runId]?.length||row.result==='unverified'||evidenceIds.some(i=>states[i]!=='Valid')?'unverified':'current'
   const result=['failed','blocked'].includes(run?.result)?run.result:same?row.result:
    run?.result==='passed'?'unverified':run?.result||row?.result||'untested'
   results.push({platformId,device,environment,required:scope.required!==false,runId,result,evidence,
    evidenceIds,runtime:run?.runtime,revision:run?.revision})
  }
  return results
 }
}

function affectedDocuments(inv,content,ids,paths,features){
 const refs=new Set(ids),owners=new Set(paths.map(p=>p.replace(/^\.room\//,'')))
 for(const feature of features)if(ids.has(feature.id)&&feature.docId)refs.add(feature.docId)
 for(const r of inv.entries||[])if(ids.has(r.id))owners.add(r.source)
 for(const link of inv.links||[])if(ids.has(link.from)&&['document','docId'].includes(link.field))refs.add(link.to)
 // Follow the document owner only. Siblings on the same page are not affected.
 return (inv.docs||content.documents||[]).filter(d=>refs.has(d.id)||owners.has(d.path)).map(({id,path})=>({id,path}))
}

export function regressionPlan(m,inv,impact,options={}){
 const content=m.content||{},testing=content.testing||{}
 const {caseInfo=testing.caseInfo||{},environmentResults=content.environmentResults||[],runIssues=testing.runIssues||{},
  evidenceState=content.evidenceState||{},findings=content.findings||m.findings||[],features=content.features||m.features||[],
  contracts=content.contracts,matrix=testing.matrix||[]}=options
 const limits=new Set(impact.limits||[]),reasons=new Set(),gaps=[],risks=[],cases=[]
 const coverage={required:0,current:0,stale:0,missing:0,unverified:0,passed:0,failed:0,blocked:0}
 const tests=byId(m.cases),selected=new Map(),byCase=new Map(),platforms=new Set()
 const ids=new Set(impact.ids||[]),paths=impact.paths||[],featureIds=new Set(impact.featureIds||[])
 const findingIds=new Set(impact.findingIds||[])
 let blocked=false
 function gap(code,detail){
  gaps.push({code,...detail})
  reasons.add(code)
 }
 function include(caseId,reason,indirect=false){
  if(!selected.has(caseId))selected.set(caseId,{reasons:new Set(),indirect:true})
  const item=selected.get(caseId)
  if(reason)item.reasons.add(reason)
  if(!indirect)item.indirect=false
 }
 for(const item of impact.items||[])include(item.caseId,item.reason,item.indirect)
 const direct=new Set(selected.keys())
 for(const f of findings){
  const caseId=f.regressionCaseId||f.regression?.caseId
  if(!findingIds.has(f.id)&&!ids.has(f.id)&&!direct.has(caseId))continue
  const {targetId,severity,priority,state='Open',blocking=false,platformId}=f
  const risk={findingId:f.id,caseId,targetId,severity,priority,state,blocking,platformId}
  risks.push(risk)
  ids.add(f.id)
  if(platformId)platforms.add(platformId)
  if(state==='Open'){
   reasons.add('open-finding')
   if(blocking)blocked=true
  }
  if(!caseId||!tests.has(caseId))gap('regression-unmapped',{findingId:f.id})
  else{
   if(!selected.has(caseId))include(caseId,'Regression for '+f.id)
   if(!byCase.has(caseId))byCase.set(caseId,[])
   byCase.get(caseId).push(risk)
   if(f.regression?.missing?.length)gap('regression-incomplete',{findingId:f.id,caseId})
  }
 }
 risks.sort((a,b)=>rank(a)-rank(b)||String(a.priority).localeCompare(String(b.priority)))
 const read=targetResults(m,environmentResults,evidenceState,runIssues)
 const directFeatures=new Set(),covered=new Set(),expected=new Map()
 for(const row of matrix)for(const id of row.caseIds||[])if(selected.has(id)){
  if(!expected.has(id))expected.set(id,new Set())
  expected.get(id).add(row.featureId)
 }
 for(const [caseId,item] of selected){
  const test=tests.get(caseId),info=caseInfo[caseId]||{}
  if(!test){gap('case-unmapped',{caseId});continue}
  ids.add(caseId)
  const prior=byCase.get(caseId)||[],targets=read(test)
  const required=targets.filter(t=>t.required)
  const regression=prior.length>0||!!info.regression
  const failed=required.some(t=>['failed','blocked'].includes(t.result))
  const unknown=!required.length
  const absent=info.sourceSignal==='empty'||info.status==='Berkas belum terkonfirmasi'
  const partial=required.some(t=>t.result!=='passed'||t.evidence!=='current')
  for(const t of targets){
   if(t.platformId)platforms.add(t.platformId)
   if(!t.required)continue
   coverage.required++
   coverage[t.evidence]++
   if(t.result==='passed'&&t.evidence==='current')coverage.passed++
   if(t.result==='failed'||t.result==='blocked')coverage[t.result]++
  }
  if(failed){blocked=true;reasons.add('required-failure')}
  if(unknown)gap('execution-unknown',{caseId})
  if(absent)gap('test-file-unverified',{caseId})
  if(item.indirect)gap('indirect-candidate',{caseId})
  if(partial&&!failed)gap('rerun-required',{caseId})
  if(targets.some(t=>!t.required&&['failed','blocked'].includes(t.result)))gap('additional-failure',{caseId})
  const status=failed?'blocked':unknown?'unknown':partial||absent||item.indirect?'review':'ready'
  const reason=[...item.reasons].join(' · ')||'Mapped impact'
  cases.push({caseId,kind:test.kind,regression,reason,findingIds:prior.map(r=>r.findingId),
   status,targets,priority:0})
  for(const id of info.featureIds||expected.get(caseId)||[]){
   directFeatures.add(id)
   for(const t of required)if(t.platformId)covered.add(JSON.stringify([id,t.platformId]))
  }
 }
 const weight=c=>c.status==='blocked'?0:c.status==='ready'?2:1
 const severityRank=c=>byCase.get(c.caseId)?.reduce((n,r)=>Math.min(n,rank(r)),severity.length)??severity.length
 cases.sort((a,b)=>Number(b.regression)-Number(a.regression)||weight(a)-weight(b)||
  severityRank(a)-severityRank(b)||a.caseId.localeCompare(b.caseId,'en'))
 cases.forEach((c,i)=>{
  c.priority=i+1
  const highest=severityRank(c)
  const basis=[c.regression?'Regression':'Related test',
   c.status==='blocked'?'required failure':c.status==='ready'?'current evidence':'needs verification',
   highest===-1?'open blocker':severity[highest]]
  c.orderReason=basis.filter(Boolean).join(' · ')
 })
 if(!featureIds.size)for(const id of directFeatures)if(!impact.contextFeatureIds?.includes(id))featureIds.add(id)
 for(const id of featureIds)ids.add(id)
 const needs=new Map()
 for(const n of m.testing?.needs||[])if(featureIds.has(n.featureId))needs.set(n.featureId+'\0'+n.kind,n)
 for(const row of matrix){
  if(!featureIds.has(row.featureId)||!row.required)continue
  const {featureId,kind}=row,k=featureId+'\0'+kind,policy=needs.get(k)
  needs.delete(k)
  if(kind==='criteria')gap('criterion-unmapped',{featureId,kind})
  else if(policy?.state==='not-created')gap(row.caseIds.length?'policy-conflict':'not-created',{featureId,kind})
  else if(!row.caseIds.length)gap('required-unmapped',{featureId,kind})
  else if(row.status!=='Lulus'&&row.gaps?.length&&!row.caseIds.some(id=>selected.has(id)))gap('required-review',{featureId,kind})
  else if(policy?.criterionIds?.some(id=>!row.caseIds.some(k=>tests.get(k)?.criterionIds?.includes(id))))gap('criterion-unmapped',{featureId,kind})
 }
 for(const {featureId,kind,state} of needs.values())if(state!=='not-applicable')
  gap(state==='not-created'?'not-created':'policy-unknown',{featureId,kind})
 for(const id of featureIds)if(!directFeatures.has(id)&&!gaps.some(g=>g.featureId===id))
  gap('coverage-unknown',{featureId:id})
 const missingTargets=new Set()
 for(const impl of m.implementations||[]){
  if(!featureIds.has(impl.featureId)||![impl.id,impl.featureId,...impl.serviceIds||[],...impl.screenIds||[],...impl.endpointIds||[]].some(id=>impact.ids?.includes(id)))continue
  platforms.add(impl.platformId)
  const key=JSON.stringify([impl.featureId,impl.platformId])
  if(!covered.has(key)&&!missingTargets.has(key)){
   gap('target-unmapped',{featureId:impl.featureId,platformId:impl.platformId})
   missingTargets.add(key)
  }
 }
 for(const f of contracts?.findings||[]){
  if(!(f.ids?.length?f.ids.some(id=>ids.has(id)):f.path&&paths.includes(f.path)))continue
  if(f.level==='conflict')blocked=true
  gap(f.level==='conflict'?'contract-conflict':'contract-review',{ids:f.ids,check:f.code})
 }
 if(contracts?.counts?.omitted)limits.add('Contract findings were truncated.')
 if(!cases.length&&!gaps.length)gap('coverage-unknown',{})
 if(limits.size)reasons.add('incomplete-scope')
 const status=blocked?'blocked':!cases.length&&gaps.every(g=>g.code==='coverage-unknown')?'unknown':reasons.size?'review':'ready'
 return {status,reasons:[...reasons],cases,risks,gaps,coverage,platforms:[...platforms],
  documents:affectedDocuments(inv,content,ids,paths,features),limits:[...limits],
  scope:'Proposed rerun order and recorded evidence for mapped impact only. This analysis does not run tests or approve releases.'}
}
