const native=new Set(['device','emulator','simulator'])
const isRemote=e=>/^https?:\/\//i.test(e.ref)
const label=(...parts)=>parts.filter(Boolean).join(' · ')
const target=(m,id)=>m.targets?.find(t=>t.id===id)

// Optional runtime annotations refine a case. Historical unannotated runs
// still prove the original test, never the existence of a native session.
export function runtimeIssues(m,run){
 if(!run.runtime)return []
 const platform=target(m,run.platformId)?.platform
 const issues=[]
 if(run.runtime!=='contract'&&(!platform||(platform==='web')!==(run.runtime==='browser')))
  issues.push('Runtime does not match the target platform')
 for(const id of run.evidenceIds||[]){
  const e=m.evidence?.find(x=>x.id===id)
  if(!e)continue
  if(e.captureKind&&e.captureKind!==(native.has(run.runtime)?'native':run.runtime))
   issues.push(id+' · capture source does not match the runtime')
  if((e.runtime&&e.runtime!==run.runtime)||(e.runtimeName&&e.runtimeName!==run.runtimeName))
   issues.push(id+' · runtime identity mismatch')
 }
 return issues
}

export function runtimeRows(m){
 const latest=new Map((m.content.environmentResults||[]).filter(x=>x.runId).map(x=>[x.runId,x]))
 const proofs=new Map((m.evidence||[]).map(x=>[x.id,x]))
 return (m.runs||[]).map(r=>{
  const row=latest.get(r.id)
  const status=row?.result||r.result
  const runtime=r.runtime==='contract'?'contract only':r.runtime||'runtime not recorded'
  const summary=label(r.caseId,target(m,r.platformId)?.name||r.platformId,r.device,r.environment,r.revision,runtime,r.runtimeName,status)
  const result=(level,reason)=>({id:r.id,level,reason,message:label(summary,reason)})
  if(!row)return result('review','Earlier test run')
  if(status==='failed'||status==='blocked')return result('issue','Follow-up required')
  const mismatch=runtimeIssues(m,r)
  if(mismatch.length)return result('issue',mismatch.join(' · '))
  if(!r.runtime||r.runtime==='contract')return result('unknown','Device execution unverified')
  if(!r.runtimeName?.trim())return result('unknown','Runtime identity missing')
  if(status!=='passed'||!r.evidenceIds?.length||!r.evidenceIds.every(id=>{
   const e=proofs.get(id)
   return e&&e.ref&&!m.content.staleEvidence?.includes(id)&&m.content.evidenceState?.[id]==='Valid'&&['integration','e2e','manual','visual','unit','api','database'].includes(e.kind)&&!isRemote(e)&&
    ['platformId','device','environment','revision'].every(k=>e[k]===r[k])
  }))return result('review','Check results and local evidence for this target')
  return result('verified',label(native.has(r.runtime)?'Device runtime evidence':'Browser evidence',...r.evidenceIds))
 })
}

// File integrity is independent from suitability for a specific delivery.
export function distributionIssues(m,r,e){
 if(!e)return ['Missing evidence']
 const gaps=[]
 if(e.targetId!==r.id)gaps.push('release ID')
 if(!['deployment','production'].includes(e.kind))gaps.push('evidence type')
 if(!e.ref||isRemote(e))gaps.push('local file')
 if(m.content?.evidenceState?.[e.id]!=='Valid'||m.content?.staleEvidence?.includes(e.id))gaps.push('file validity')
 for(const [field,name] of [['platformId','platform'],['environment','environment'],['revision','revision']])
  if(!r[field]||e[field]!==r[field])gaps.push(name)
 return gaps
}

export function releaseRows(m){
 const proofs=new Map((m.evidence||[]).map(x=>[x.id,x]))
 return (m.releases||[]).map(r=>{
  const detail=label(r.name,target(m,r.platformId)?.name||r.platformId,r.environment,r.revision,r.status,
   r.build&&'Build '+r.build,r.artifact&&'Artifact '+r.artifact,r.distribution&&'Distribution '+r.distribution)
  const result=(level,reason)=>({id:r.id,level,reason,message:label(detail,reason)})
  if(r.status==='Failed'||r.status==='Rolled Back')return result('issue','Check recovery')
  if(r.status!=='Deployed')return result('review','Distribution unconfirmed')
  const missing=['platformId','revision','build','artifact','distribution'].filter(k=>!r[k])
  if(missing.length)return result('unknown','Not recorded · '+missing.join(', '))
  const proof=r.evidenceIds?.map(id=>proofs.get(id)).find(e=>!distributionIssues(m,r,e).length)
  if(!proof)return result('review','No matching local distribution evidence')
  return result('verified','Distribution evidence · '+proof.id)
 })
}
