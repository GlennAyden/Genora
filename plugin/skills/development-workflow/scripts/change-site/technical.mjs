import {directory} from './directory.mjs'
import {diagnostic} from './ui-labels.mjs'
import {runtimeRows,releaseRows} from './runtime-proof.mjs'
const row=(id,message,level='review')=>({id,message,level})
export function environments(m){
 const envs=m.environments||[]
 return envs.map(env=>{
  const base=envs.find(x=>x.id===env.compareTo)
  const names=keys=>Array.isArray(keys)&&keys.every(k=>typeof k==='string'&&/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(k))
  if(!names(env.keys))return row(env.id,'Configuration key inventory unavailable','unknown')
  const keys=[...new Set(env.keys)]
  const details=[env.name,env.platformId,...env.keys].filter(Boolean)
  if(env.compareTo&&!names(base?.keys))return {...row(env.id,details.join(' · ')+' · comparison unavailable','unknown'),comparison:{keys,unavailable:true}}
  if(!base)return {...row(env.id,details.join(' · ')+' · no baseline','unknown'),comparison:{keys}}
  const missing=base.keys.filter(k=>!env.keys.includes(k))
  const extra=env.keys.filter(k=>!base.keys.includes(k))
  details.push('compared with '+base.name)
  if(missing.length)details.push('missing from '+env.name+' · '+missing.join(', '))
  if(extra.length)details.push('additional keys · '+extra.join(', '))
  const comparison={baseline:base.id,same:keys.filter(k=>base.keys.includes(k)),missing,extra}
  const status=missing.length||extra.length?row(env.id,details.join(' · ')):row(env.id,details.join(' · ')+' · key names match','verified')
  return {...status,comparison}
 })
}
function proof(m,x,kinds){
 const env=m.environments?.find(y=>y.id===x.environmentId)
 return (x.evidenceIds||[]).filter(id=>{
  const e=m.evidence?.find(y=>y.id===id)
  return e&&e.ref&&m.content.evidenceState?.[id]==='Valid'&&!m.content.staleEvidence?.includes(id)&&e.targetId===x.id&&kinds.includes(e.kind)&&
    !/^https?:/i.test(e.ref)&&(!x.environmentId||env&&env.name===e.environment&&(!env.platformId||env.platformId===e.platformId))&&
    (!x.at||Date.parse(e.at)>=Date.parse(x.at))&&Date.parse(e.at)<=Date.now()
 })
}
function operations(m){
 return [...m.monitors||[],...m.incidents||[]].map(x=>{
  const status=x.health||x.state||'Unknown'
  const valid=proof(m,x,['production','manual','integration'])
  const state=['Open','Down','Degraded'].includes(status)?'issue':
   status==='Unknown'?'unknown':x.at&&valid.length&&(status==='Healthy'||status==='Recovered'&&x.recovery)?'verified':'review'
  return {...row(x.id,[x.name,x.serviceId,x.environmentId,x.monitorId,status,x.at,x.runbook,x.recovery,valid.length?'Matching evidence':'No matching evidence'].filter(Boolean).join(' · '),state),matchingEvidence:valid,evidence:x.evidenceIds}
 })
}
export function controls(m){
 const rows=[]
 for(const [area,label] of Object.entries({access:'Access',privacy:'Privacy',dependencies:'Dependencies',compliance:'Compliance'})){
  const list=(m.controls||[]).filter(x=>x.area===area)
  if(!list.length)rows.push({...row(null,label+' · scope not declared','unknown'),area:label})
  for(const c of list){
   const matchingEvidence=proof(m,c,['manual','source','integration','api','e2e','production'])
   const passed=c.affectedIds?.length&&c.at&&matchingEvidence.length
   const level=c.result==='fail'?'issue':c.result==='pass'&&passed?'verified':c.result==='unknown'?'unknown':'review'
   rows.push({...row(c.id,[label,c.name,c.affectedIds?.join(', '),c.result,c.reason,c.at,c.result==='pass'&&!passed?'Insufficient evidence, date, or scope':c.result==='exempt'&&!c.reason?'Missing exemption rationale':null].filter(Boolean).join(' · '),level),area:label,matchingEvidence,evidence:c.evidenceIds})
  }
 }
 for(const op of m.endpoints||[])if(!op.access?.trim?.()&&!op.authentication?.trim?.())rows.push({...row(op.id,'Access policy not mapped','unknown'),area:'Access'})
 for(const path of m.content.architecture?.dependencyGaps||[])rows.push({...row(null,'Review dependency · '+path),area:'Dependencies'})
 return rows
}
export function technical(m){
 const a=m.content.architecture
 const group=(point,scope,items)=>({point,name:directory[5].items[point-31].name,scope,items})
 return [
  group(31,'Static imports in mapped files. See Architecture for mapped dependencies.',
   (a?.languages||[]).map(x=>row(null,[x.language,x.checked+' checked',x.skipped+' skipped',diagnostic(x.limits)].join(' · '),x.skipped?'review':x.checked?'verified':'unknown'))),
  group(32,'Results by target. Contract evidence alone cannot verify a native app.',runtimeRows(m)),
  group(33,'Review build records, artifacts, and deployment evidence for each target.',releaseRows(m)),
  group(34,'Only registered configuration key names are compared.',environments(m)),
  group(35,'Latest status recorded by the service owner. Live polling is off.',operations(m)),
  group(36,'Checks cover declarations and matching evidence. Package scans and independent compliance audits are separate.',controls(m))]
}
