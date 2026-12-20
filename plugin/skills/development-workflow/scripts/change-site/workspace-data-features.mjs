import {featureCandidates} from './feature-candidates.mjs'
import {criterionStatus,groupBy} from './product-data.mjs'
import {statusLabel} from './ui-status.mjs'
import {availability,groupIds,ids,list,page,pending,pick,reference,rows,safeText,statusOfTasks,uniqueIndex} from './workspace-data-shared.mjs'

const links=(...values)=>ids(...values).filter(safeText)
const strings=value=>list(value).map(safeText).filter(Boolean)
function record(row,fields=[]){
 const {id,name}=reference(row)
 const values=Object.entries(pick(row,fields)).map(([k,v])=>[k,Array.isArray(v)?strings(v):safeText(v)])
 return {id:safeText(id),name:safeText(name)||safeText(id),...Object.fromEntries(values)}
}

// A passport can carry just one direction of a relationship. Index both
// directions once, without recursively expanding cycles or shared services.
function dependencies(features,passports){
 const forward=[],reverse=[]
 for(const f of features){
  const p=passports.get(f.id)
  forward.push({id:f.id,refs:links(f.dependsOn,p?.dependsOn)})
  reverse.push({id:f.id,refs:links(f.consumers,p?.consumers)})
 }
 const consumers=groupIds(forward,x=>x.refs),needs=groupIds(reverse,x=>x.refs)
 return {consumers,needs}
}

// A broad passport also includes dependencies. Keep legacy unowned rows, but
// let explicit owners and direct implementation links determine shared usage.
function scoped(refs,index,id){
 return list(refs).filter(key=>{
  const row=index.get(key)
  if(row?.featureId&&row.featureId!==id)return false
  return !list(row?.featureIds).length||row.featureIds.includes(id)
 })
}

// A declared test, metadata-only case and coverage row may describe the same
// case. Only join its own executions. A shared platform never establishes ownership.
function testingIndex(m,context){
 const t=m.content.testing||{}
 const declared=uniqueIndex(m.cases),runs=uniqueIndex(m.runs)
 const ambiguous=new Set(rows(m.cases).filter(x=>!declared.has(x.id)).map(x=>x.id))
 const metadata=Object.entries(t.caseInfo||{}).map(([id,x])=>({id,featureIds:x.featureIds}))
 const cases=groupIds([...rows(m.cases),...metadata],c=>list(c.featureIds))
 const subjects=groupIds(rows(m.cases),c=>[c.targetId,...list(c.criterionIds)])
 const matrix=groupBy(rows(t.matrix),'featureId')
 const byCase=groupBy([...runs.values()],'caseId')
 const results=groupBy(rows(m.content.environmentResults),'caseId')
 const known=new Set(context.caseIds)
 const info=new Map(metadata.map(x=>[x.id,x]))
 return {ambiguous,known,forFeature(id,criterionIds,scope){
  const scopedCases=scoped(scoped(scope.cases,declared,id),info,id)
  return links(scopedCases,cases.get(id),subjects.get(id),criterionIds.flatMap(x=>subjects.get(x)||[]),
   (matrix.get(id)||[]).flatMap(x=>list(x.caseIds)))
 },details(caseIds){
  const tests=caseIds.map(id=>declared.get(id)).filter(Boolean)
  const history=caseIds.flatMap(id=>byCase.get(id)||[])
  const observed=caseIds.flatMap(id=>results.get(id)||[])
  return {runIds:links(history.map(r=>r.id)),evidenceIds:links([...tests,...history].flatMap(x=>list(x.evidenceIds))),
   targetIds:links(tests.flatMap(c=>rows(c.targets).map(t=>t.targetId)),[...observed,...history].map(r=>r.platformId))}
 }}
}

function verificationOf(f,criterionIds,verified,unknown){
 const count=unknown?null:verified?criterionIds.filter(id=>verified.has(id)).length:
  Number.isInteger(f.verified)&&f.verified>=0&&f.verified<=criterionIds.length?f.verified:null
 return {verified:count,verification:unknown||criterionIds.length&&count===null?null:
  statusLabel(criterionStatus({criteria:criterionIds,verified:count}))}
}

function suggestions(m){
 const source=m.content.featureCandidates??featureCandidates({...m,
  screens:m.screens.map(s=>({...s,requirementIds:list(s.requirementIds)}))})
 return rows(source).map(x=>({key:safeText(x.key),screens:links(x.screens),
  operations:links(x.operations),requirements:links(x.requirements)})).filter(x=>x.key)
}

export function featuresData(m,context,product){
 const {features,tasks,ambiguousFeatures}=context
 const passports=new Map(Object.entries(m.content.passports||{}).filter(([,p])=>p&&typeof p==='object'&&!Array.isArray(p)))
 const unique=uniqueIndex(context.source)
 const {consumers,needs}=dependencies(unique.values(),passports)
 const requirements=groupIds(product.requirements.filter(r=>r.linked),r=>[r.featureId])
 const criteria=groupIds(product.criteria.filter(c=>c.linked),c=>[c.requirementId])
 const linked=items=>groupIds(rows(items),r=>list(r.featureIds))
 const screens=linked(m.screens),operations=linked(m.endpoints),work=linked(m.tasks),assets=linked(m.content.assets)
 const implementations=groupIds(rows(m.implementations),i=>[i.featureId])
 const implementationIndex=uniqueIndex(m.implementations),screenIndex=uniqueIndex(m.screens)
 const endpointIndex=uniqueIndex(m.endpoints),criterionIndex=uniqueIndex(m.criteria)
 const tests=testingIndex(m,context)
 const verified=Array.isArray(m.content.verifiedCriteria)?new Set(m.content.verifiedCriteria):null
 const eventIds=groupIds(rows(m.events),e=>list(e.affectedIds))
 const proof=groupIds(context.evidence,e=>[e.targetId])
 const decisions=groupIds(rows(m.decisions),e=>list(e.affectedIds))
 const unresolved=[]
 const declared=new Map()
 function resolve(featureId,field,refs,index,source){
  if(!refs.length)return refs
  return refs.filter(id=>{
   if(index.has(id))return true
   if(!declared.has(index))declared.set(index,new Set(rows(source).map(x=>x.id)))
   const reason=source==null?'unavailable':declared.get(index).has(id)?'ambiguous':'missing'
   unresolved.push({featureId,field,id,reason})
   return false
  })
 }
 const items=features.map(f=>{
  const ambiguous=ambiguousFeatures.has(f.id)
  const id=ambiguous?null:safeText(f.id)
  if(!id)unresolved.push({featureId:safeText(f.id),field:'id',id:safeText(f.id),reason:ambiguous?'ambiguous':'missing'})
  const passport=passports.get(id)
  const scope=passport?.scope||{}
  const requirementIds=links(requirements.get(id))
  const claimed=links(f.criteria,f.criterionIds,requirementIds.flatMap(k=>criteria.get(k)||[]))
  const criterionIds=m.criteria?resolve(id,'criterionIds',claimed,criterionIndex,m.criteria):claimed
  const implementationIds=resolve(id,'implementationIds',links(implementations.get(id),scoped(scope.implementations,implementationIndex,id)),implementationIndex,m.implementations)
  const implementationsForFeature=implementationIds.map(k=>implementationIndex.get(k))
  const screenIds=resolve(id,'screenIds',links(f.screens,f.screenIds,screens.get(id),scoped(scope.screens,screenIndex,id),
   implementationsForFeature.flatMap(i=>list(i.screenIds))),screenIndex,context.input.screens)
  const endpointIds=resolve(id,'endpointIds',links(f.endpointIds,operations.get(id),scoped(scope.endpoints,endpointIndex,id),
   implementationsForFeature.flatMap(i=>list(i.endpointIds))),endpointIndex,m.endpoints)
  const requested=links(f.taskIds,work.get(id),scoped(scope.tasks,tasks,id))
  const taskIds=resolve(id,'taskIds',requested,tasks,m.tasks)
  const mapped=taskIds.map(k=>tasks.get(k))
  const caseIds=tests.forFeature(id,criterionIds,scope).filter(k=>{
   if(tests.known.has(k)&&!tests.ambiguous.has(k))return true
   const reason=tests.ambiguous.has(k)?'ambiguous':pending(m,'testing')?'pending':m.cases?'missing':'unavailable'
   unresolved.push({featureId:id,field:'caseIds',id:k,reason})
   return false
  })
  const test=tests.details(caseIds)
  const scopeProof=list(scope.evidence).filter(k=>{
   const target=context.evidenceById.get(k)?.targetId
   return !unique.has(target)||target===id
  })
  const evidenceIds=resolve(id,'evidenceIds',links(f.evidenceIds,scopeProof,proof.get(id),test.evidenceIds),context.evidenceById,m.evidence)
  const targets=links(scope.targets,f.targetIds,screenIds.map(k=>screenIndex.get(k).platformId),
   implementationsForFeature.map(i=>i.platformId),test.targetIds,evidenceIds.map(k=>context.evidenceById.get(k).platformId))
  const targetIds=m.targets?resolve(id,'targetIds',targets,context.targets,m.targets):targets
  const assessment=verificationOf(f,criterionIds,verified,!id||claimed.length!==criterionIds.length)
  const {verification}=assessment
  const status=mapped.some(t=>t.status==='Blocked')?'Blocked':verification
  return {...record(f,['outcome','problem','scope','rules','risks','reviewStatus','docId','users','documentation','priority','description']),
   stage:safeText(f.lifecycle)??safeText(f.stage),status,...assessment,ambiguous,
   eventIds:links(passport?.events,eventIds.get(id)),decisionIds:links(passport?.decisions,decisions.get(id)),
   evidenceIds,documentIds:links([f.docId],scope.documents),code:links(scope.code),
   readiness:f.readiness?{...pick(f.readiness,['ready','done']),before:strings(f.readiness.before),
    after:strings(f.readiness.after),missing:strings(f.readiness.missing)}:null,
   goalIds:links(f.goalIds),roleIds:links(f.roleIds),moduleIds:links(f.moduleIds),
   requirementIds,criterionIds,taskIds,screenIds,endpointIds,targetIds,implementationIds,
   caseIds,runIds:test.runIds,assetIds:links(passport?.assetIds,assets.get(id)),
   dependsOn:resolve(id,'dependsOn',links(passport?.dependsOn,f.dependsOn,needs.get(id)),unique,context.source),
   consumers:resolve(id,'consumers',links(passport?.consumers,f.consumers,consumers.get(id)),unique,context.source),
   progress:statusOfTasks(mapped,mapped.length!==requested.length)}
 })
 const incomplete=features.some(f=>!passports.has(f.id))||[...passports.keys()].some(id=>!unique.has(id))
 const itemsState=pending(context.input,'features')&&!context.source?'pending':availability(context.source,unresolved.length>0||context.duplicates)
 return page({items:itemsState,modules:availability(m.modules),
  passports:pending(m,'passports')?'pending':availability(m.content.passports,incomplete),
  testing:!items.length?'unavailable':pending(m,'testing')?'pending':availability(m.content.testing??m.cases)},
  {items,unresolved,modules:rows(m.modules).map(x=>record(x)),
   events:rows(m.events).map(e=>record(e,['at','fromStage','toStage','status','reason','affectedIds','docId'])),
   suggestions:suggestions(m)})
}
