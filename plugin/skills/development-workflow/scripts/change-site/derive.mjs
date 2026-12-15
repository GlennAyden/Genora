import {importChecks} from './import-readiness.mjs'
import {featureCandidates} from './feature-candidates.mjs'
import {technical} from './technical.mjs'
import {memory} from './memory.mjs'
import {health} from './health.mjs'
import {resourceUsage} from './resource-index.mjs'
import {passports} from './passport.mjs'
import {registry} from './registry.mjs'
import {testingModel} from './testing-model.mjs'
import {evaluate} from './evaluation.mjs'
import {assess} from './readiness.mjs'
import {statusCode} from './standard-process.mjs'
// Derive the public view model without writing back to source documents.
export function derive(m,inv,changes=[]){
 const {docs,nodes,fingerprints,revision,warnings,owned}=inv
 const caps=m.capabilities||[]
 const hasUI=!!m.screens.length||!m.schemaVersion||!caps.length||caps.some(x=>['web','mobile'].includes(x))
 const ids=(list,p)=>list?.filter(p).map(x=>x.id)||[]
 const labels=refs=>refs.map(id=>nodes.get(id).item.name)
 const evaluation=evaluate(m,inv)
 const {staleEvidence,verifiedCriteria,findings,runIssues,...rest}=evaluation
 const stale=new Set(staleEvidence)
 if(m.standardsVersion)for(const op of m.endpoints||[]){
  if(op.state==='Verified'&&!op.evidenceIds?.some(id=>{
   const e=nodes.get(id).item
   return !stale.has(id)&&e.targetId===op.id&&['integration','e2e','production'].includes(e.kind)
  })){
   op.state='Perlu ditinjau ulang'
   warnings.push(op.id+' · integrasi memerlukan bukti yang masih berlaku')
  }
 }
 for(const x of [...m.screens,...(m.tasks||[])]){
  if(m.standardsVersion&&x.status)x.status=statusCode(inv.rules,'development',x.status)||x.status
  if(x.layerIds)x.layers=labels(x.layerIds)
  if(x.roleIds)x.roles=labels(x.roleIds)
  if(x.componentIds)x.components=labels(x.componentIds)
  if(m.schemaVersion&&x.status==='Done'){
   const good=x.evidenceIds.every(id=>!stale.has(id)&&nodes.get(id).item.targetId===x.id)
   if(!good){x.status='Perlu ditinjau ulang';warnings.push(x.id+' · bukti perlu ditinjau ulang')}
   else x.evidence=x.evidenceIds.map(id=>nodes.get(id).item.ref).join(', ')
  }
 }
 const features=(m.features??[]).map(f=>{
  const match=x=>x.featureIds?.includes(f.id)
  const requirements=ids(m.requirements,r=>r.featureId===f.id)
  const criteria=ids(m.criteria,c=>requirements.includes(c.requirementId))
  return {...f,screens:ids(m.screens,match),endpointIds:ids(m.endpoints,match),taskIds:ids(m.tasks,match),criteria,
   verified:criteria.filter(id=>verifiedCriteria.includes(id)).length}
 })
 for(const screen of m.screens){
  const info=inv.prototypes?.get(screen.id)
  if(info){
   screen.prototypeState=info.prototypeState
   screen.prototypeReason=info.prototypeReason
   if(info.prototypeState==='stale'&&screen.codePrototype)delete screen.codePrototype.url
  }
  if(!screen.requirement&&screen.featureIds)screen.requirement=features.filter(f=>screen.featureIds.includes(f.id)).flatMap(f=>f.criteria).join(', ')
 }
 const testing=testingModel(m,inv,features,evaluation,changes)
 for(const feature of features){
  feature.lifecycle=inv.stages.get(feature.id)||feature.lifecycle
  if(m.standardsVersion)feature.readiness=assess(m,feature,inv,stale,findings,testing)
 }
 const architecture=inv.architecture&&{...inv.architecture,issues:[...inv.architecture.issues]}
 if(architecture)for(const f of findings)if(f.regression?.missing.length&&f.state==='Open'&&f.blocking)
  architecture.issues.push({kind:'regression',targetId:f.id,message:f.regression.missing.join(' · ')})
 m.content={registry:registry(m,inv),architecture,engineeringLabels:m.engineeringReview?inv.rules.engineering:undefined,capabilities:caps,hasUI,features,testing,staleEvidence,verifiedCriteria,findings,...rest,documents:docs,revision,fingerprints,changes,warnings}
 m.content.featureCandidates=featureCandidates(m)
 m.content.assets=resourceUsage(m,inv)
 m.content.passports=passports(m,inv,features)
 m.content.memory=memory(m,inv)
 m.content.technical=technical(m,inv)
 m.content.health=health(m,inv)
 m.content.importChecks=importChecks(m,inv)
 return m
}
