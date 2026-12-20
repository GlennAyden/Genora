// Authored conclusions are checked against the current run ledger. Passing
// tests alone never grant approval, close the goal or authorize a release.
const list=x=>Array.isArray(x)?x:[]
const byId=xs=>new Map(list(xs).map(x=>[x.id,x]))
export function scopedOutcome(row){
 if(!row||Boolean(row.changeId)===Boolean(row.featureId))return false
 return row.stage==='phase'?!!row.milestone?.trim():row.stage==='goal'&&row.milestone===undefined
}
export function resultScope(m){
 const environments=new Map()
 for(const row of list(m.content?.environmentResults))if(row.required){
  if(!environments.has(row.caseId))environments.set(row.caseId,[])
  environments.get(row.caseId).push(row)
 }
 return {proof:byId(m.evidence),tests:byId(m.cases),runs:byId(m.runs),environments}
}
export function reviewOutcome(m,scope,{stage,changeId,featureId,milestone,criterionIds,after=0,completedAt=0}){
 const code=stage==='phase'?'phase-integration':'goal-outcome'
 const action=stage==='phase'?'Check the integrated result and link the current tests in Validation.':'Verify each approved goal end to end and record the result in Validation.'
 const finish=(status,message,ids=[])=>({code,status,message,ids:[...new Set(ids)],action,at:review?.at})
 const rows=list(m.testing?.outcomes).filter(r=>scopedOutcome(r)&&r.stage===stage&&r.changeId===changeId&&
  (changeId?!r.featureId:r.featureId===featureId)&&r.milestone===milestone)
  .sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))
 const [review,prior]=rows
 if(!review)return finish('unknown','No scoped outcome has been recorded.',criterionIds)
 const time=Date.parse(review.at)
 if(!Number.isFinite(time)||time===Date.parse(prior?.at)||!review.revision||review.revision!==m.testing?.revision||time<after)
  return finish('review','The assessment is ambiguous or predates the latest evidence.',criterionIds)
 if(review.verdict!=='met')return finish('blocked','The recorded outcome is still open.',review.caseIds)
 if(!review.summary?.trim()||/^(?:todo|pending|tbd|[-. ]+)$/i.test(review.summary)||!criterionIds.length||!review.caseIds?.length)
  return finish('review','Describe the result and identify criteria and test cases.',criterionIds)
 const covered=new Set(),issues=[]
 for(const id of review.caseIds){
  const test=scope.tests.get(id),targets=scope.environments.get(id)||[]
  const relevant=list(test?.criterionIds).filter(x=>criterionIds.includes(x))
  if(!relevant.length||!targets.length||!['e2e','integration','manual','api','database'].includes(test?.kind)){
   issues.push(id);continue
  }
  for(const ac of relevant)covered.add(ac)
  for(const row of targets){
   if(row.conflictIds)return finish('blocked','Conflicting results with the same timestamp.',[id,...row.conflictIds])
   const run=scope.runs.get(row.runId)
   if(['failed','blocked'].includes(row.result))return finish('blocked','A required integration target has not passed.',[id])
   if(!run||row.result!=='passed'||run.result!=='passed'||run.caseId!==id||
    !Number.isFinite(Date.parse(run.at))||Date.parse(run.at)>time||
    (stage==='phase'?Date.parse(run.at)<=completedAt:Date.parse(run.at)<after)||
    run.revision!==review.revision||m.content?.testing?.runIssues?.[run.id]?.length||
    !list(run.evidenceIds).length||run.evidenceIds.some(key=>{
     const e=scope.proof.get(key)
     return !e||m.content?.evidenceState?.[key]!=='Valid'||e.targetId!==test.targetId||e.revision!==run.revision||
      !Number.isFinite(Date.parse(e.at))||Date.parse(e.at)>time||
      (stage==='phase'?Date.parse(e.at)<=completedAt:Date.parse(e.at)<after)||
      e.environment!==run.environment||e.platformId!==run.platformId||e.device!==run.device||e.kind!==test.kind
    }))issues.push(id)
  }
 }
 issues.push(...criterionIds.filter(id=>!covered.has(id)))
 return issues.length?finish('review','Check scope, revision, integration cases and proof for every required target.',issues):
  finish('ready','Recorded outcome supported by current integration results.',review.caseIds)
}
// Shared by CLI, phase aggregation and presentation. No DOM or storage access.
export function reviewDecision(checks){
 const open=list(checks).filter(c=>!['ready','not applicable','exempt'].includes(c.status))
 const status=['blocked','review','unknown'].find(key=>open.some(c=>c.status===key))||
  (open.length||!list(checks).some(c=>c.status==='ready')?'unknown':'ready')
 return {status,open,outstanding:open.map(c=>c.code)}
}
export function reviewStatus(checks){
 return reviewDecision(checks).status
}
export function reviewResult(checks){
 const {status,outstanding}=reviewDecision(checks)
 return {checks,status,outstanding}
}
