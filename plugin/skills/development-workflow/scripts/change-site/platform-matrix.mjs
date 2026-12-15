import {targetReadiness} from './overview-readiness.mjs'
export function platformMatrix(m){
 const {platforms,targets,results,runtime}=targetReadiness(m)
 const checks=m.content?.architecture?.platforms||[]
 const rows=platforms.map((row,index)=>{
  const t=targets[index],arch=checks.find(a=>a.id===row.id)
  const implementations=(m.implementations||[]).filter(i=>i.platformId===row.id)
  const screens=(m.screens||[]).filter(s=>s.platformId===row.id)
  const tests=results.filter(r=>r.platformId===row.id).map(r=>({
   id:r.caseId,environment:r.environment,device:r.device,runId:r.runId,
   result:r.result,required:r.required!==false,runtime:runtime.get(r.runId)||'unknown'
  }))
  return {...row,platform:t.platform,technology:t.technology,root:arch?.root||t.root,
   features:[...new Set(implementations.map(i=>i.featureId))],
   screens:screens.map(s=>({id:s.id,navigation:s.navigationKind})),
   triggers:implementations.filter(i=>i.trigger).map(i=>i.id),
   lifecycle:implementations.filter(i=>i.lifecycle).map(i=>i.id),
   permissions:implementations.reduce((n,i)=>n+(i.permissions?.length||0),0),
   storage:implementations.filter(i=>i.storage).map(i=>i.id),
   architecture:arch?{checked:arch.checked,missing:arch.missing,skipped:arch.skipped,unresolved:arch.nonRelative}:null,
   tests}
 })
 const operations=m.endpoints||[]
 return {revision:m.content?.revision,scope:'Recorded targets only. Architecture, runtime and distribution are independent checks.',
  mode:rows.length?'targets':m.schemaVersion?'no explicit targets':'legacy',
  capabilities:m.capabilities||[],targets:rows,
  backend:{services:m.services?.length||0,entities:m.entities?.length||0,operations:operations.length,
   byKind:Object.fromEntries([...new Set(operations.map(x=>x.kind))].map(k=>[k,operations.filter(o=>o.kind===k).length]))},
  unresolved:rows.filter(t=>t.state!=='Evidence verified').map(t=>t.id)}
}
