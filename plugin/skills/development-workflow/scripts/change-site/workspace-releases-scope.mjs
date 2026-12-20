// Presentation state only. Evidence and lifecycle verdicts come from Research.
export const usable=r=>!!r?.id&&!r.identityIssue
export const candidate=r=>usable(r)&&!r.verified&&/^(candidate|pending|planned|(?:in )?review|staging|ready(?: for (?:review|approval))?|draft|upcoming)$/i.test(r.status||'')
export function releaseScope(rows,{rel_target,rel_env}){
 return rows.filter(r=>usable(r)&&(!rel_target||r.platformId===rel_target)&&(!rel_env||r.environment===rel_env))
}
export function targetChecks(results,builds){
 return results.filter(x=>!x.conflictingRunId&&x.required!==false&&builds.some(r=>
  usable(r)&&r.platformId===x.platformId&&r.environment&&r.revision&&r.environment===x.environment&&r.revision===x.revision))
}
export function runtimeRatio(checks,runtimes){
 if(!checks.length)return 'Not assessed'
 const proofs=runtimes.filter(r=>!r.history&&r.level==='verified'&&r.runId&&r.runtime&&r.runtime!=='contract')
 const covered=checks.filter(c=>proofs.some(r=>r.caseId===c.caseId&&r.runId===c.runId&&r.platformId===c.platformId&&
  r.environment===c.environment&&r.revision===c.revision))
 return covered.length+' / '+checks.length
}
export function verifiedSummary(verified,state){
 const records=releaseScope(verified,state)
 const targets=new Set(records.map(r=>r.platformId)).size
 return {previous:records.length===1?records[0]:null,targets,total:records.length}
}
export function versionGroups(history){
 const groups=new Map()
 for(const r of history.filter(usable)){
  const key=r.version?'version:'+r.version:'id:'+r.id
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(r)
 }
 return [...groups.values()]
}
export function lifecycle(r){
 if(!usable(r))return 'Unknown'
 if(/^archive(d)?$/i.test(r.environment)||/^archive(d)?$/i.test(r.status))return 'Archive'
 if(/^production$/i.test(r.environment)&&/^(deployed|published)$/i.test(r.status))return 'Production'
 return candidate(r)?'Candidate':r.status||'Unknown'
}
export function selectRecord(d,state,id){
 if(id){
  const matches=d.items.filter(x=>x.id===id)
  return matches.length===1&&usable(matches[0])?matches[0]:null
 }
 const rows=releaseScope(d.history,{...state,rel_target:state.target||state.rel_target})
 if(state.build){
  const matches=rows.filter(r=>r.build===state.build)
  return matches.length===1?matches[0]:null
 }
 return rows[0]||null
}
