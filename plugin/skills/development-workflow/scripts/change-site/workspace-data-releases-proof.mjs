import {releaseDate} from './delivery-model.mjs'
import {distributionIssues,releaseRows as distributionRows} from './runtime-proof.mjs'
import {ids,name,rows,safeText,uniqueIndex} from './workspace-data-shared.mjs'

const fields=['id','version','status','platformId','environment','revision','build','artifact',
 'signing','distribution','installation','update','rollback','docId','userNotes','technicalNotes']

function releaseRecord(source,context){
 const r=Object.fromEntries(fields.map(key=>[key,safeText(source[key])]))
 const date=releaseDate(source)
 // Date.parse normalizes impossible dates such as February 30 into the next month.
 const day=date.slice(0,10)
 const at=day&&new Date(day).toISOString().startsWith(day)?date:null
 return {...r,name:safeText(name(source)),at,environmentId:context.environmentFor(r.platformId,r.environment),
  taskIds:ids(source.taskIds),evidenceIds:ids(source.evidenceIds)}
}

function evidenceFor(m,r,context,identityIssue){
 const matchingEvidence=[],rejected=[]
 for(const id of r.evidenceIds){
  const proof=context.evidenceById.get(id)
  const reasons=distributionIssues(m,r,proof)
  if(identityIssue)reasons.push(identityIssue)
  if(proof){
   // The raw input may reference a local file that is not exported for the browser.
   const path=safeText(proof.ref)?.split('#')[0].trim()
   if((!path||/^[\\/]|[:?%]/.test(path))&&!reasons.includes('local file'))reasons.push('local file')
   for(const field of ['build','artifact']){
    if(proof[field]!=null&&proof[field]!==r[field])reasons.push(field)
   }
  }
  if(reasons.length)rejected.push({id,reasons})
  else matchingEvidence.push(id)
 }
 return {matchingEvidence,rejected}
}

// Score the same evidence once for Overview, Quality, Releases and Operations.
// A stored technical verdict can withhold confirmation, never replace local proof.
export function releaseChecks(m,context){
 const releases=rows(m.releases).map(source=>releaseRecord(source,context))
 if(!releases.length)return []
 const known=uniqueIndex(releases)
 const reports=context.technical.get(33)||[]
 const prior=uniqueIndex(reports)
 const reported=new Set(reports.map(x=>x.id))
 const proofs=releases.map(r=>{
  const identityIssue=!known.has(r.id)?'Missing or ambiguous release ID':
   !context.targetIds.has(r.platformId)?'Missing or ambiguous platform':null
  return {identityIssue,...evidenceFor(m,r,context,identityIssue)}
 })
 const checked=distributionRows({...m,evidence:[...context.evidenceById.values()],
  releases:releases.map((r,i)=>({...r,evidenceIds:proofs[i].matchingEvidence}))})
 return releases.map((r,i)=>{
  const {identityIssue,matchingEvidence,rejected}=proofs[i]
  const report=prior.get(r.id)
  let {level,reason}=checked[i]
  if(report?.level==='issue'){
   level='issue'
   reason=safeText(report.reason)||'Review distribution'
  }else if(level!=='issue'&&identityIssue){
   level='unknown'
   reason=identityIssue
  }else if(level==='verified'&&reported.has(r.id)&&report?.level!=='verified'){
   level=report?.level==='unknown'?'unknown':'review'
   reason=safeText(report?.reason)||(report?'Distribution unconfirmed':'Ambiguous distribution check')
  }
  return {...r,level,reason,verified:level==='verified',matchingEvidence,rejected,identityIssue}
 })
}
