import {runtimeIssues} from './runtime-proof.mjs'
import {caseRows,targetGaps,conflictCutoffs,afterInstant} from './target-evidence.mjs'
import {regression} from './regression.mjs'
// Evaluate cases separately for each environment. Never borrow a result from another target.
export function evaluate(m,inv,now=Date.now()){
 const evidenceState=Object.create(null)
 for(const e of m.evidence||[]){
  const file=inv.owned.get(e.id)?.find(([name])=>name==='ref')
  const missing=file&&!file[1]||e.kind==='manual'&&!e.reviewer||m.standardsVersion&&!e.kind
  const expired=(file&&e.sha256&&e.sha256!==file[1])||Date.parse(e.expiresAt)<=now||
   (e.fingerprint||e.revision)!==inv.fingerprints[e.targetId]
  evidenceState[e.id]=missing?'Missing':expired?'Outdated':'Valid'
 }
 const runIssues=Object.create(null),cutoff=conflictCutoffs(m.runs)
 for(const r of m.runs||[]){
  const test=inv.nodes.get(r.caseId)?.item||m.cases.find(c=>c.id===r.caseId)
  const issues=runtimeIssues(m,r),conflict=cutoff(r)
  if(conflict&&r.result==='passed'&&afterInstant(r.at,conflict)&&
   !(r.evidenceIds||[]).some(id=>afterInstant(inv.nodes.get(id)?.item?.at,conflict)))
   issues.push('Bukti baru diperlukan setelah hasil yang bertentangan')
  if(m.schemaVersion&&m.testing?.revision&&r.revision!==m.testing.revision)issues.push('Revisi berbeda dari '+m.testing.revision)
  if(!r.evidenceIds?.length)issues.push('Bukti belum dilampirkan')
  for(const id of r.evidenceIds||[]){
   const e=inv.nodes.get(id).item
   if(evidenceState[id]!=='Valid')issues.push(id+(evidenceState[id]==='Missing'?' · bukti hilang':' · bukti kedaluwarsa'))
   if(test.kind&&test.kind!==e.kind)issues.push(id+' · jenis bukti tidak sesuai')
  }
  if(issues.length)runIssues[r.id]=issues
 }
 const staleEvidence=Object.keys(evidenceState).filter(id=>evidenceState[id]!=='Valid')
 const rowsFor=caseRows(m),environmentResults=[],verified=new Set()
 for(const c of m.cases||[]){
  const rows=rowsFor(c)
  let pass=rows.length>0
  for(const {run,required,...scope} of rows){
   const proven=run&&!runIssues[run.id]
   const result=scope.conflictIds?'blocked':scope.ambiguousRevisionIds?'unverified':run?.result==='passed'&&!proven?'unverified':run?.result||'untested'
   environmentResults.push({caseId:c.id,...scope,runId:run?.id,result,required})
   if(required&&result!=='passed')pass=false
  }
  if(pass)verified.add(c.id)
 }
 if(m.targets?.length)inv.targetTestGaps=targetGaps(m,inv.nodes,environmentResults)
 const verifiedCriteria=(m.criteria||[]).filter(c=>{
  const tests=(m.cases||[]).filter(t=>t.criterionIds.includes(c.id))
  return tests.length&&tests.every(t=>verified.has(t.id))
 }).map(c=>c.id)
 const findings=(m.findings||[]).map(x=>({state:'Open',...x})).sort((a,b)=>a.priority.localeCompare(b.priority)||a.id.localeCompare(b.id))
 if(m.architectureVersion)for(const f of findings){
  if(f.state!=='Resolved'&&!f.regressionCaseId)continue
  f.regression=regression(f,inv,verified,environmentResults)
  if(f.state==='Resolved'&&f.regression.missing.length){
   f.state='Open'
   f.blocking=true
   inv.warnings.push(f.id+' · regresi belum terbukti · '+f.regression.missing.join(', '))
  }
 }
 return {runIssues,environmentResults,evidenceState,staleEvidence,verifiedCriteria,findings}
}

// Add provenance to the CLI projection without altering legacy result records.
export function proofRows(model,rows){
 const runs=new Map((model.runs||[]).map(run=>[run.id,run]))
 return rows.map(row=>{
  const run=runs.get(row.runId)
  if(!run||!row.platformId&&!run.runtime)return row
  return {...row,runtime:run.runtime??null,revision:run.revision??null,evidenceIds:run.evidenceIds||[],issues:model.content.testing.runIssues?.[run.id]||[]}
 })
}
