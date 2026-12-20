// A case can cover several devices. Its combined evidence is not a result for any single one.
export function matchesScope(row,scope){
 return (!scope.target||row.platformId===scope.target)&&(!scope.env||row.environment===scope.env)&&
  (!scope.device||row.device===scope.device)&&(!scope.revision||row.revision===scope.revision)
}
export function resultScope(row,scope={}){
 return {...scope,target:row.platformId,env:row.environment,device:row.device,revision:row.revision}
}
export const hasResultScope=s=>!!(s.target||s.device||s.env||s.revision)
export function casesInScope(q,scope,item){
 const ids=hasResultScope(scope)?new Set(q.results.filter(r=>matchesScope(r,scope)).map(r=>r.caseId)):null
 return q.cases.filter(c=>(!ids||ids.has(c.id))&&(!item||c.id===item)&&(!scope.feature||c.featureIds.includes(scope.feature)))
}
export function scopedEvidence(q,scope,item){
 if(!item&&!scope.feature&&!hasResultScope(scope))return q.evidence
 const cases=new Set(casesInScope(q,scope,item).map(c=>c.id))
 const ids=new Set(q.runs.filter(r=>cases.has(r.caseId)&&matchesScope(r,scope)).flatMap(r=>r.evidenceIds))
 return q.evidence.filter(e=>!e.ambiguous&&ids.has(e.id))
}
export function caseContext(q,id,scope={},selected,runId){
 const entry=q.cases.find(c=>c.id===id)
 const runs=q.runs.filter(r=>r.caseId===id&&matchesScope(r,scope))
 const results=q.results.filter(r=>r.caseId===id&&matchesScope(r,scope))
 const result=selected?results.find(r=>r===selected):!runId&&results.length===1?results[0]:null
 const activeId=selected?result?.runId:runId||result?.runId
 const run=activeId&&runs.find(r=>r.id===activeId&&(!result||matchesScope(r,resultScope(result))))
 const narrowed=!!(selected||runId||scope.target||scope.env||scope.revision||scope.device)
 let evidenceIds=[]
 if(run&&!result?.conflictingRunId&&!result?.missingRun)evidenceIds=result?.evidenceIds??run.evidenceIds
 else if(!narrowed&&!results.length&&!runs.length)evidenceIds=entry?.evidenceIds
 const source=result||run
 const history=source?runs.filter(r=>matchesScope(r,{...resultScope(source),revision:scope.revision})):runs
 // An explicit run is its own snapshot. Do not put a newer result next to old evidence.
 const visible=runId?(run?[run]:[]):selected?(result?[result]:[]):results
 return {entry,results:visible,history,result,run,evidenceIds:evidenceIds||[]}
}
