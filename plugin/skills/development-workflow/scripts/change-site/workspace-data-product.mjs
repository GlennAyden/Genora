import {definition} from './product-model.mjs'
import {availability,groupIds,ids,list,page,pending,pick,reference,rows,safeHref,safeText,uniqueIndex} from './workspace-data-shared.mjs'

const strings=values=>list(values).map(safeText).filter(Boolean)
const scopeValue=value=>Array.isArray(value)?strings(value):safeText(value)
const scalar=value=>Number.isFinite(value)||typeof value==='boolean'?value:safeText(value)
function record(row,keys=[]){
 const {id,name}=reference(row)
 const fields=Object.entries(pick(row,keys)).map(([key,value])=>[key,scalar(value)])
 return {id:safeText(id),name:safeText(name)||safeText(id),...Object.fromEntries(fields)}
}

function decisionRecord(row,keys){
 const data=record(row,keys)
 data.affectedIds=ids(strings(row.affectedIds))
 // A secret can be split between a configuration key and its value.
 if(data.value!=null&&row.key!=null&&(!data.key||!safeText(data.key+'='+data.value)))data.value=null
 return data
}

function requirementsData(m,context){
 // The normalized feature list may already have combined duplicate IDs.
 const features=uniqueIndex(context.features)
 const required=uniqueIndex(m.requirements),criteriaIndex=uniqueIndex(m.criteria)
 const cases=groupIds(rows(m.cases),test=>list(test.criterionIds))
 const checked=Array.isArray(m.content.verifiedCriteria)?new Set(m.content.verifiedCriteria):null
 const criteria=rows(m.criteria).map(c=>{
  const item=record(c,['status','docId'])
  const requirementId=safeText(c.requirementId),unique=criteriaIndex.has(item.id)
  return {...item,text:safeText(c.text),requirementId,linked:unique&&required.has(requirementId),
   verified:unique&&checked?checked.has(item.id):null,caseIds:unique?ids(strings(cases.get(item.id))):[]}
 })
 const criteriaByRequirement=groupIds(criteria.filter(c=>c.linked),c=>[c.requirementId])
 const requirements=rows(m.requirements).map(r=>{
  const item=record(r,['status','priority','docId'])
  const featureId=safeText(r.featureId)
  const ambiguous=!required.has(item.id)
  const linked=!ambiguous&&features.has(featureId)&&!context.ambiguousFeatures?.has(featureId)
  const feature=linked?features.get(featureId):null
  return {...item,text:safeText(r.text),featureId,ambiguous,linked,criterionIds:ids(criteriaByRequirement.get(item.id)),
   roleIds:ids(strings(r.roleIds),strings(feature?.roleIds)),targetIds:ids(strings(r.targetIds),strings(feature?.targetIds))}
 })
 return {requirements,criteria}
}

function productDocuments(docs){
 // Source text stays in the document reader. Expose only local navigation metadata.
 return rows(docs).filter(d=>d.key==='product').map(d=>({
  title:safeText(d.title),url:safeHref(d.url),
  sections:rows(d.sections).map(section=>({id:safeText(section.id),label:safeText(section.label)}))
 }))
}

// Optional project extensions only. Free-form role access, screens, security
// checks and native implementation permissions do not declare product grants.
function rolePermissions(m){
 const known=uniqueIndex(m.roles)
 const sources=[m,...rows(m.roles)].filter(s=>s.permissions!=null)
 const entries=[],seen=new Set(),duplicates=new Set()
 let partial=false
 for(const source of sources){
  if(!Array.isArray(source.permissions)){partial=true;continue}
  for(const rule of source.permissions){
   const roleId=safeText(source===m?rule?.roleId:source.id)
   const actionId=safeText(rule?.actionId),action=safeText(rule?.action)??actionId
   const id=safeText(rule?.id)
   if(!known.has(roleId)||!action){partial=true;continue}
   const keys=ids([action,actionId]).map(key=>JSON.stringify([roleId,key.trim()]))
   if(id)keys.push(JSON.stringify([id]))
   // Count conflicting or malformed declarations before selecting usable rows.
   for(const key of keys){
    if(seen.has(key))duplicates.add(key)
    seen.add(key)
   }
   if(typeof rule.allowed!=='boolean'||(rule.roleId!=null&&rule.roleId!==roleId)||
      (rule.actionId!=null&&!actionId)||(rule.id!=null&&!id)){partial=true;continue}
   entries.push({keys,row:{id,roleId,action,actionId,allowed:rule.allowed,reason:safeText(rule.reason)}})
  }
 }
 const items=entries.filter(e=>!e.keys.some(key=>duplicates.has(key))).map(e=>e.row)
 const state=sources.length?availability(items,partial||duplicates.size>0):pending(m,'permissions')?'pending':'unavailable'
 return {items,state}
}

export function productData(m,context){
 const shape=definition(m)
 const fields=shape.fields.map(([label,values])=>({label,values:strings(values)}))
 const missing=shape.missing
 const description=safeText(shape.description),solution=safeText(m.solution)
 const {requirements,criteria}=requirementsData(m,context)
 const roles=m.roles.map(role=>typeof role==='string'?{id:null,name:safeText(role)}:record(role,['description','access'])).filter(r=>r.id||r.name)
 const permissions=rolePermissions(m)
 const goals=rows(m.goals).map(goal=>record(goal,['metric','target','current','baseline','description','method','unit','status','docId']))
 const decisions=rows(m.decisions).map(x=>{
  const decision=decisionRecord(x,['status','at','reason','rationale','context','considerations','impact','consequences','key','value','supersedes','docId'])
  decision.alternatives=rows(x.alternatives).map(a=>record(a,['reason','context']))
  decision.history=rows(x.history).map(h=>({at:safeText(h.at),status:safeText(h.status),reason:safeText(h.reason)}))
  return decision
 })
 const constraints=rows(m.constraints).map(x=>decisionRecord(x,['text','key','value','kind','status','reason','docId']))
 const documents=productDocuments(m.review?.docs)
 const hasBrief=description||solution||fields.some(f=>f.values.length)
 const recordedBrief=[m.description,m.solution,m.problem,m.outcome,m.scope,m.inScope,m.outOfScope].some(v=>v!=null)
 function section(key,items,partial=false){
  const source=context.input[key]
  if(source==null&&pending(m,key))return 'pending'
  if(!Array.isArray(source))return 'unavailable'
  if(source.length&&!items.length)return 'unavailable'
  return availability(items,partial||items.length!==source.length)
 }
 return page({
  brief:hasBrief?'ready':recordedBrief?'empty':pending(m,'product')?'pending':'unavailable',
  documents:Array.isArray(m.review?.docs)?availability(documents,documents.some(d=>!d.url)):pending(m,'documents')?'pending':'unavailable',
  goals:section('goals',goals),roles:section('roles',roles),decisions:section('decisions',decisions),constraints:section('constraints',constraints),
  permissions:permissions.state,
  requirements:section('requirements',requirements,requirements.some(r=>!r.linked)),
  criteria:section('criteria',criteria,criteria.some(c=>!c.linked))
 },{description,fields,scope:safeText(m.scope),goals,roles,permissions:permissions.items,requirements,criteria,decisions,constraints,missing,
  problem:safeText(m.problem),solution,outcome:safeText(m.outcome),inScope:scopeValue(m.inScope),outOfScope:scopeValue(m.outOfScope),
  documents})
}
