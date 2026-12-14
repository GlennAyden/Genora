// Case targetId points to a business object. Only a target matrix uses targetId
// for a platform. A device class (e.g. Mobile) never implies a platform.
const given=x=>typeof x==='string'&&x.trim().length>0
const key=({platformId,device,environment})=>JSON.stringify([platformId,device,environment])
const tuple=({targetId,device,environment})=>({platformId:targetId,device,environment})
const reject=(id,reason)=>{throw Error(id+' · '+reason)}

export function validateTargetEvidence(m,nodes){
 if(!m.targets?.length)return
 const platforms=new Map(m.targets.map(x=>[x.id,x.platform]))
 const required=new Map()
 function bound(item){
  const owner=nodes.get(item.targetId)
  return owner?.type==='targets'?owner.item.id:owner?.item.platformId||nodes.get(owner?.parent)?.item.platformId
 }
 function check(item,scope,deviceRequired=true){
  const {platformId,device}=scope
  if(!platforms.has(platformId))reject(item.id,'target platform tidak ditemukan')
  if((deviceRequired||device!==undefined)&&!given(device))reject(item.id,'perangkat wajib diisi')
  const owner=nodes.get(item.targetId)
  const declared=bound(item)
  if(declared&&declared!==platformId)reject(item.id,'platform berbeda dari sasaran')
  if(owner?.type==='views'&&device&&owner.item.device!==device)reject(item.id,'perangkat berbeda dari tampilan')
 }
 for(const c of m.cases||[]){
  if(c.targets===undefined&&!bound(c))continue
  if(!Array.isArray(c.targets)||!c.targets.length)reject(c.id,'tentukan targets untuk pengujian platform')
  if(c.environments!==undefined)reject(c.id,'gunakan targets atau environments')
  const keys=new Set()
  for(const entry of c.targets){
   const scope=tuple(entry)
   check(c,scope)
   if(!given(scope.environment))reject(c.id,'lingkungan pengujian wajib diisi')
   if(keys.has(key(scope)))reject(c.id,'kombinasi target uji ganda')
   keys.add(key(scope))
  }
  required.set(c.id,keys)
 }
 for(const e of m.evidence||[]){
  if(!bound(e)&&e.platformId===undefined&&e.device===undefined&&e.captureKind===undefined)continue
  check(e,e)
  const web=platforms.get(e.platformId)==='web'
  if(e.kind==='visual'&&!e.captureKind)reject(e.id,'nyatakan captureKind untuk bukti visual')
  if((!web&&e.captureKind==='browser')||(web&&e.captureKind==='native'))
   reject(e.id,'asal tangkapan tidak cocok dengan platform')
 }
 for(const r of m.runs||[]){
  const scopes=required.get(r.caseId)
  if(scopes?!scopes.has(key(r)):r.platformId!==undefined||r.device!==undefined)
   reject(r.id,'kombinasi platform, perangkat dan lingkungan tidak terdaftar di kasus uji')
  for(const id of r.evidenceIds||[]){
   const proof=nodes.get(id).item
   if(key(proof)!==key(r))reject(r.id,'cakupan bukti berbeda dari eksekusi')
  }
 }
 // Direct evidence attachments are also consumed by readiness outside test runs.
 for(const {type,item} of nodes.values()){
  if(type==='runs'||!item.platformId)continue
  for(const id of item.evidenceIds||[]){
   const proof=nodes.get(id).item
   if(proof.platformId!==item.platformId||item.device&&proof.device!==item.device)
    reject(item.id,'lampiran bukti berbeda platform atau perangkat')
  }
 }
 for(const f of m.findings||[]){
  if(!bound(f)&&f.platformId===undefined&&f.device===undefined)continue
  check(f,f,false)
  if(!f.regressionCaseId)continue
  const c=nodes.get(f.regressionCaseId)?.item
  if(!c||c.targetId!==f.targetId||!c.targets?.some(t=>t.targetId===f.platformId&&(!f.device||t.device===f.device)))
   reject(f.id,'kasus regresi tidak mencakup platform dan perangkat temuan')
 }
}

// Keep the historical environment-only output shape when the test is unscoped.
export function caseRows(m){
 const latest=new Map(),targeted=!!m.targets?.length
 for(const r of m.runs||[]){
  if(!latest.has(r.caseId))latest.set(r.caseId,new Map())
  const runs=latest.get(r.caseId),id=targeted?key(r):r.environment
  const prev=runs.get(id)
  if(!prev||Date.parse(prev.at)<=Date.parse(r.at))runs.set(id,r)
 }
 return c=>{
  const rows=latest.get(c.id)||new Map()
  if(targeted&&c.targets?.length)return c.targets.map(entry=>{
   const scope=tuple(entry)
   return {...scope,run:rows.get(key(scope)),required:true}
  })
  const environments=new Set([...(c.environments||[]),...[...rows.values()].map(r=>r.environment)])
  return [...environments].map(environment=>({
   environment,run:rows.get(targeted?key({environment}):environment),
   required:!c.environments?.length||c.environments.includes(environment)
  }))
 }
}

// Tests for different implementations can be independent. One successful web
// test cannot satisfy a second implementation of the same business feature.
export function targetGaps(m,nodes,rows){
 const gaps=new Map()
 if(!m.targets?.length)return gaps
 const labels=new Map(m.targets.map(t=>[t.id,t.name]))
 const results=new Map()
 for(const row of rows){
  if(!row.platformId||!row.required)continue
  if(!results.has(row.platformId))results.set(row.platformId,new Map())
  const tests=results.get(row.platformId)
  tests.set(row.caseId,tests.get(row.caseId)!==false&&row.result==='passed')
 }
 for(const impl of m.implementations||[]){
  const ids=new Set([impl.id,impl.featureId,...(impl.screenIds||[]),...(impl.serviceIds||[]),...(impl.endpointIds||[]),...(impl.moduleIds||[])])
  const relevant=(m.cases||[]).filter(c=>{
   if(!c.targets?.some(t=>t.targetId===impl.platformId))return false
   if(ids.has(c.targetId)||ids.has(nodes.get(c.targetId)?.parent))return true
   return c.criterionIds.some(id=>nodes.get(nodes.get(id)?.item.requirementId)?.item.featureId===impl.featureId)
  })
  if(relevant.length&&relevant.every(c=>results.get(impl.platformId)?.get(c.id)))continue
  if(!gaps.has(impl.featureId))gaps.set(impl.featureId,new Set())
  gaps.get(impl.featureId).add('Pengujian target '+labels.get(impl.platformId)+' · '+impl.platformId)
 }
 return gaps
}
export function missingTargetTests(m,inv,feature){
 if(!m.targets?.length)return []
 return [...((inv.targetTestGaps??targetGaps(m,inv.nodes,[])).get(feature.id)||[])]
}
