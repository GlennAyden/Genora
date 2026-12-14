import {distinct} from './feature-model.mjs'
import {healthIndex,healthURL,levels} from './health-model.mjs'
import {caption,groupBy,records} from './product-data.mjs'
import {recordURL,relationship} from './record-links.mjs'

// A Studio snapshot is immutable. Invert its scopes once, without traversing
// shared services back into unrelated features, tests or changes.
const indexes=new WeakMap()
const scopeIds=scope=>Object.entries(scope||{}).flatMap(([key,ids])=>key==='code'||key==='domains'?[]:ids)
function index(m){
 if(indexes.has(m))return indexes.get(m)
 const c=m.content||{},health=healthIndex(m)
 const owners=new Map(),changes=new Map(),tests=new Map(),checks=new Map()
 function add(map,key,value){
  if(!key)return
  if(!map.has(key))map.set(key,new Set())
  map.get(key).add(value)
 }
 for(const f of c.features||[]){
  const passport=c.passports?.[f.id]
  if(!passport)continue
  for(const id of [f.id,...scopeIds(passport.scope)])add(owners,id,f)
 }
 for(const item of c.changePages?.items||[]){
  for(const id of [...item.directIds||[],...scopeIds(item.scope)])add(changes,id,item)
 }
 for(const row of health.rows)add(checks,row.id,row)
 for(const test of m.cases||[]){
  const info=c.testing?.caseInfo?.[test.id]
  for(const id of [test.id,test.targetId,...info?.relatedIds||test.relatedIds||[]])add(tests,id,test)
 }
 for(const f of health.findings.values()){
  const test=health.cases.get(f.regressionCaseId||f.regression?.caseId)
  if(test)add(tests,f.id,test)
 }
 const data={...health,owners,changes,tests,checks,implementations:records(m.implementations),
  outcomes:groupBy(c.environmentResults,'caseId'),issues:groupBy(c.findings,'targetId'),proofs:groupBy(m.evidence,'targetId')}
 indexes.set(m,data)
 return data
}

export function engineeringTrace(m,ids,target=''){
 const roots=distinct(ids)
 const x=index(m)
 const pick=(map,keys=roots)=>distinct(keys.flatMap(key=>[...map.get(key)||[]]))
 const owner=roots.length===1&&(x.implementations.get(roots[0])||x.findings.get(roots[0])||x.runs.get(roots[0]))
 const platform=target||owner?.platformId
 const relevant=row=>!platform||row.platformId===platform
 const links=[]
 function link(label,href){links.push({label,href})}
 for(const id of roots)if(x.entries.has(id)){
  link('Relationships · '+id,relationship(id))
  link('Simulate impact · '+id,'?view=Simulation&id='+encodeURIComponent(id))
 }
 for(const f of pick(x.owners))link('Feature Passport · '+caption(f),recordURL('features',f.id))
 for(const g of pick(x.changes))link('Change · '+g.id,recordURL('changes',g.id))
 const findings=distinct([...roots.map(id=>x.findings.get(id)),...pick(x.issues)])
  .filter(f=>!f.platformId||relevant(f))
 for(const f of findings)link([f.id,f.state,caption(f)].filter(Boolean).join(' · '),recordURL('findings',f.id))
 const checks=pick(x.checks,[...roots,...findings.map(f=>f.id)])
 for(const row of checks)if(!platform||!row.platforms.length||row.platforms.includes(platform)){
  link(['Health',row.area,row.id,levels[row.level]||row.level].join(' · '),healthURL({area:row.area,selected:row.key}))
 }
 // An implementation may consume a tested operation. Keep that distinction
 // visible and use only the existing per-target evaluation for pass/fail.
 const direct=pick(x.tests,[...roots,...findings.map(f=>f.id)])
 const shared=pick(x.tests,[...owner?.endpointIds||[],...owner?.serviceIds||[]])
 const covered=new Set()
 const cases=distinct([...direct,...shared]).flatMap(test=>{
  const rows=(x.outcomes.get(test.id)||[]).filter(relevant)
  const linked=direct.includes(test)
  if(!linked&&!rows.length)return []
  const results=rows.map(row=>{
   const run=x.runs.get(row.runId)
   const proof=(run?.evidenceIds||[]).map(id=>{
    covered.add(id)
    return id+' · '+(m.content?.evidenceState?.[id]||'Unconfirmed')
   })
   return {scope:[caption(x.targets.get(row.platformId))||row.platformId,row.device,row.environment].filter(Boolean).join(' · '),
    result:row.result,revision:run?.revision,proof,href:run?recordURL('runs',run.id):null}
  })
  return [{id:test.id,name:caption(test),href:recordURL('cases',test.id),linked,results}]
 })
 const evidence=pick(x.proofs).filter(item=>relevant(item)&&!covered.has(item.id))
 for(const e of evidence)if(x.entries.has(e.id))link([e.id,e.platformId,e.environment,e.revision,m.content?.evidenceState?.[e.id]||'Unconfirmed'].filter(Boolean).join(' · '),relationship(e.id))
 return {links,cases,platform}
}
