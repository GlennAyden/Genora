import {documentContext,documentScope,meaningfulIds,ledger,activeExemptions,revertedAddition} from './documentation-state.mjs'
import {reviewedImpact} from './testing-model.mjs'
import {mappedAnalysis} from './contract-checks.mjs'
import {taskClosure} from './task-target-scope.mjs'
import {changeCompliance} from './workflow-change.mjs'
import {replacementReview} from './replacement-review.mjs'
import {sourceKey} from './source-key.mjs'
import {sourceAllowed} from './source-policy.mjs'
import {discoveryPath} from './test-sources.mjs'
import {importChecks} from './import-readiness.mjs'
import {statusCode} from './standard-process.mjs'

// A pre-sync projection of the existing index and passports. Never read
// source bodies, advance a baseline or infer success from discovery.
const rows=value=>Array.isArray(value)?value:value?[value]:[]
const safeId=id=>typeof id==='string'&&/^[\w-]{1,160}$/.test(id)
function pathOf(value,doc=false){
 if(typeof value!=='string'||value.length>1024)return
 const path=value.replaceAll('\\','/').replace(/^\.\//,'')
 const name=doc?path.replace(/^\.room\//,''):path
 if(sourceAllowed(name,'checkpoint')&&(doc?/\.md$/i.test(name):discoveryPath(name)))return name
}
function add(map,key,value){
 if(!key||!value)return
 if(!map.has(key))map.set(key,new Set())
 map.get(key).add(value)
}
export function projectQuality(m,inv,{feature,files=[],docs=[],delta=inv.delta,changes=[],kind,observed,save}={}){
 const ctx=documentContext(inv),old=ctx?.previous
 const semantic=meaningfulIds(inv),waiting=new Map((old?.pending||[]).map(r=>[r.path,r]))
 const current=ctx?.code||{},waivers=activeExemptions(old)
 const observedChanges=new Map((observed?.changes||[]).map(c=>[c.path,c]))
 const recent=new Map((old?.history||[]).map(row=>[row.path,row]))
 const decisions=(m.decisions||[]).filter(d=>d.status==='Accepted'&&d.rationale?.trim()&&
  !(m.decisions||[]).some(x=>x.supersedes===d.id&&x.status==='Accepted'))
 const exempt=(path,owners)=>current[path]&&owners.size&&decisions.find(d=>d.key==='documentation-neutral:'+path&&d.value===current[path]&&[...owners].every(f=>d.affectedIds?.includes(f)))

 const c=m.content||{},recorded=m.features||[],features=new Map(recorded.map(f=>[f.id,f]))
 const registry=c.registry||{},integrity=inv.integrity||registry.integrity
 delta??=registry.delta||{}
 const changed=new Set([...(delta.changed||[]),...(delta.added||[])]),removed=new Set([...(delta.removed||[]),...old?.removed||[]])
 const requested=new Set(rows(feature)),scope=new Set(requested)
 const documents=new Map((inv.docs||[]).map(d=>[d.id,d.path]))
 const byPath=new Map([...documents].map(([id,path])=>[path,id]))
 const edits=new Set([...changed].filter(id=>documents.has(id)))
 const records=new Map((inv.entries||[]).map(x=>[x.id,x]))
 const previousHash=id=>old?.facts[id]||old?.retired[id]||ctx?.hashes?.[id]
 const acceptedRemoval=id=>previousHash(id)&&decisions.some(d=>d.key==='documentation-removal:'+id&&d.value===previousHash(id)&&d.affectedIds?.some(owner=>features.has(owner)))
 for(const id of removed)if(records.has(id)||acceptedRemoval(id))removed.delete(id)
 const paths=new Set(),recordIds=new Map(),ownership=new Map(),documentIds=new Map()
 const issues=[]
 let truncated=false
 const list=items=>{
  const ids=[...items].filter(safeId)
  if(ids.length>48)truncated=true
  return ids.slice(0,48)
 }
 function issue(code,level,items,message,action){
  const ids=new Set(items)
  issues.push({code,level,ids:list(ids),total:ids.size,message,action})
 }
 const normalized=rows(files),explicit=rows(docs)
 const unknownDocs=[]
 function edit(value){
  const path=pathOf(value,true)
  if(!path)return
  const id=byPath.get(path)
  if(!id)unknownDocs.push(path)
 }
 for(const value of explicit)edit(value)
 for(const value of normalized){
  const path=typeof value==='string'?value:value?.path
  if(typeof path!=='string')continue
  if(/^(?:\.\/)?\.room[\\/]/.test(path)){edit(path);continue}
  const name=pathOf(path)
  if(name)paths.add(name)
 }
 const explicitPaths=new Set(paths)
 for(const path of observed?.files||[])if(pathOf(path)&&(!current[path]||current[path]!==old?.code[path]))paths.add(path)
 const moved=new Map()
 for(const row of observed?.changes||[])if(row.previousPath)moved.set(row.previousPath,row.path)
 if(old){
  for(const path of Object.keys(old.code))if(current[path]!==old.code[path])paths.add(path)
  for(const path of waiting.keys())paths.add(path)
  for(const path of waivers.keys())paths.add(path)
 }
 const touched=new Set(changes)
 for(const id of changed){
  touched.add(id)
  const entry=records.get(id)
  if(entry?.type==='code'){
   const name=pathOf(entry.source)
   if(name)paths.add(name)
  }
 }
 if(observed&&(observed.state==='unavailable'&&!explicitPaths.size||observed.state==='available'&&observed.comparison==='unavailable'))
  issue('scope-unavailable','review',[],observed.limits?.[0]||'No working tree or explicit changed files.','Check the Git baseline or provide the reviewed file scope.')
 if(!m.schemaVersion)issue('legacy','review',[],'Only documented legacy relationships can be checked.','Review the import preview separately. Keep the original unchanged.')
 if(inv.compatibility?.length)issue('metadata-compatibility','review',inv.compatibility,
  'Some stored metadata could not be verified.','Review the affected fields in the original source before closing work.')
 if(integrity?.blocked)issue('index-integrity','blocked',[],'The index cannot be trusted.','Inspect integrity and recovery options before syncing.')
 else if(delta.newProject||!delta.previous||integrity?.state==='Not created')
  issue('no-baseline','review',[],'There is no comparable index.','Review source mappings, then create a baseline when authorized.')
 if(unknownDocs.length)issue('unknown-document','review',[],'A named document is absent from the inventory.','Check the document path and affected links. A deleted document cannot cover a change.')
 if(kind==='feature'&&!requested.size)issue('feature-required','blocked',[],'New feature work needs an explicit feature ID.','Register the feature in Product and repeat the check with --feature ID.')
 const unknown=[...requested].filter(id=>!features.has(id))
 if(unknown.length)issue('unknown-feature','blocked',unknown,'A requested feature has no official record.','Use a registered ID or add a feature record in Product.')
 const linked=new Map()
 for(const {from,to,field} of inv.links||[]){
  if(field==='source'||field==='testFile')add(recordIds,pathOf(records.get(to)?.source),from)
  if(field==='docId'||field==='document')add(documentIds,from,to)
  if(field==='featureId'||field==='featureIds')add(linked,from,to)
 }
 for(const x of records.values()){
  add(recordIds,pathOf(x.code?.split('#')[0]),x.id)
  for(const ref of x.codeFiles||[])add(recordIds,pathOf(ref),x.id)
  add(documentIds,x.id,byPath.get(x.source))
 }
 // Invert only the existing feature scopes. A library or service being
 // shared does not make one of its consumers the owner of every other.
 for(const f of recorded){
  const passport=c.passports?.[f.id]?.scope
  add(linked,f.id,f.id)
  add(documentIds,f.id,f.docId||byPath.get(f.documentation))
  for(const ref of passport?.code||[])add(ownership,pathOf(ref),f.id)
  for(const [type,ids] of Object.entries(passport||{})){
   if(['documents','domains','targets','code','features'].includes(type))continue
   for(const id of ids)add(linked,id,f.id)
  }
 }
 const result=[],unowned=[],drift=[],mismatched=[],missing=[],tracked=[]
 const retiredSources=new Set()
 for(const [from,to] of moved)if(old?.code[from]&&current[to]&&!current[from]&&
   [...recordIds.get(to)||[]].some(id=>semantic.has(id)&&old.facts[id])){
  retiredSources.add(from)
  removed.delete(sourceKey(from))
 }
 let unmapped=false
 for(const path of paths){
  if(retiredSources.has(path)||!current[path]&&!recordIds.has(path)&&acceptedRemoval(sourceKey(path)))continue
  const pending=waiting.get(path),waiver=waivers.get(path)
  if(!explicitPaths.has(path)&&!current[path]&&!recordIds.has(path)&&!old?.code[path]&&
   revertedAddition(inv,pending||recent.get(path),observed,observedChanges.get(path)))continue
  const original=pending?.original||waiver?.original
  if(original&&current[path]===original&&!explicitPaths.has(path))continue
  const ids=recordIds.get(path)||new Set(),owners=ownership.get(path)||new Set(),refs=new Set()
  for(const id of ids){
   for(const f of linked.get(id)||[])if(features.has(f))owners.add(f)
   for(const doc of documentIds.get(id)||[])if(documents.has(doc))refs.add(doc)
   if(inv.owned?.get(id)?.some(([key,hash])=>!hash&&(key==='source'||key==='testFile'||key===path)))missing.push(id)
  }
  const facts=[...ids,...owners].filter(id=>semantic.has(id))
  const uncovered=[...owners].filter(owner=>!facts.some(id=>id===owner||linked.get(id)?.has(owner)))
  const decision=exempt(path,owners)
  const ownerIds=[...owners].sort()
  const reassigned=waiver?.owners&&JSON.stringify(waiver.owners)!==JSON.stringify(ownerIds)
  const updated=!uncovered.length&&facts.length&&!reassigned
  if(waiver&&decision&&waiver.decision===decision.id&&current[path]===old.code[path]&&!explicitPaths.has(path)&&!updated){
   tracked.push({path,status:'exempt',decisionId:decision.id,owners:ownerIds})
   continue
  }
  for(const id of owners){
   scope.add(id)
   for(const doc of documentIds.get(id)||[])if(documents.has(doc))refs.add(doc)
  }
  let status='documented'
  if(!owners.size){
   status='unmapped'
   unmapped=true
   for(const id of ids)unowned.push(id)
  }else if(requested.size&&![...owners].some(id=>requested.has(id))){
   status='outside feature'
   mismatched.push(...owners)
  }else if(decision&&!updated)status='exempt'
  else if(!updated){
   status='review'
   drift.push(...(uncovered.length?uncovered:ownerIds))
  }
  tracked.push({path,status,decisionId:decision?.id,owners:ownerIds})
  if(result.length<120)result.push({path,featureIds:list(owners),recordIds:list(ids),documentIds:list(refs),status,
   ...(current[path]?{sourceHash:current[path]}:{}),...status==='exempt'?{decisionId:decision.id}:{},changedFacts:list(facts)})
  else truncated=true
 }
 if(!requested.size)for(const id of features.keys())scope.add(id)
 const affected=ids=>ids.filter(id=>!requested.size||scope.has(id)||touched.has(id)||[...linked.get(id)||[]].some(f=>scope.has(f)))
 const gaps=c.importChecks?.gaps||importChecks({...m,content:c},inv).gaps
 const gap=label=>affected(gaps.find(row=>row.label===label)?.ids||[])
 const reviewed=affected(recorded.filter(f=>f.reviewStatus==='Reviewed').map(f=>f.id))
 if(reviewed.length)issue('feature-reviewed','review',reviewed,
  'A legacy review is recorded without explicit acceptance.','Confirm the reviewed mapping or request changes. Retain the existing review history.')
 const open=recorded.filter(f=>{
  const status=inv.rules?.status?.review?statusCode(inv.rules,'review',f.reviewStatus):f.reviewStatus
  return f.reviewStatus&&f.reviewStatus!=='Reviewed'&&status!=='Approved'
 }).map(f=>f.id)
 const severity=m.schemaVersion?'blocked':'review'
 for(const [code,items,message,action] of [
  ['feature-candidate',affected(open),'Some features still need a review decision.','Confirm, revise or reject the proposed mappings before relying on them.'],
  ['feature-document',gap('Missing feature document'),'A feature has no owning document.','Set docId to an existing document in the selected project.'],
  ['feature-behavior',gap('No mapped behavior'),'A feature has no mapped behavior.','Link its requirement, screen or operation to the feature ID.'],
  ['missing-source',missing,'A mapped source could not be found.','Check the checkout and update moved or removed source references.']
 ])if(items.length)issue(code,severity,items,message,action)
 if(!features.size&&!unknown.length&&kind!=='feature')issue('no-features','review',[],'No official features are recorded.','Check the project stage and review the discovered candidates.')
 if(unmapped)
  issue('unmapped-file','review',unowned,'A changed file lacks a mapped feature.','Check its owner and direct consumers. Record the relevant binding or explain the exclusion.')
 if(mismatched.length)issue('outside-feature','review',mismatched,'A changed path belongs to a different feature.','Review the additional owners and their affected documents.')
 if(drift.length)issue('documentation-drift','review',drift,'Changed code has no corresponding document edit in this scope.','Review the owner document, linked contracts and regression evidence before syncing.')
 const stale=affected(c.staleEvidence||[])
 if(stale.length)issue('stale-evidence','review',stale,'Previously recorded evidence is missing or outdated.','Keep historical evidence and record current results in Validation.')
 if(removed.size)issue('removed-record','review',removed,'Indexed records disappeared.','Check for moves, broken links and intentional removals before syncing.')
 if(save)save(ledger(inv,observed,tracked,removed))
 const featureIds=list(scope),changedDocuments=list(edits)
 if(truncated)issue('limited-output','review',[],'The visible scope is limited.','Review a smaller set of changed files and features.')
 return {status:issues.some(x=>x.level==='blocked')?'blocked':issues.length?'review':'ready',
  history:old?.history||[],changedFacts:[...semantic].slice(0,48),removed:[...removed].map(id=>({id,previousHash:previousHash(id)})).slice(0,48),
  scope:'Documentation traceability for the supplied changes. No runtime or release approval.',
  revision:inv.revision,previous:delta.previous??null,featureIds,files:result,documents:changedDocuments,issues,truncated}
}

// Both surfaces use the same safe Git scope. A flag names a path to check,
// it never supplies proof that a document actually changed.
export function assessDocuments(m,inv,options={}){
 const observed=documentScope(inv)
 const quality=projectQuality(m,inv,{...options,observed})
 let scope=options.feature?{featureIds:[options.feature]}:{}
 if(options.changeId){
  const change=changeCompliance(m,inv,{changeId:options.changeId,planning:true})
  if(change.changeIds.length){
   const byId=new Map((m.tasks||[]).map(t=>[t.id,t]))
   scope={taskIds:[...taskClosure(byId,change.taskIds)]}
  }
 }
 const replacements=replacementReview(m,inv,scope)
 if(replacements.items.length){
  quality.replacements=replacements
  if(replacements.omitted){
   const ids=Object.keys(replacements.omitted),total=Object.values(replacements.omitted).reduce((n,k)=>n+k,0)
   quality.issues.push({code:'replacement-incomplete',level:'review',ids:ids.slice(0,48),total,
    message:replacements.items.filter(r=>!r.candidate).length+' replacements inspected. '+total+' remaining.',action:'Inspect remaining replacements before confirming completion.'})
   if(quality.status!=='blocked')quality.status='review'
  }
  for(const [level,items] of ['blocked','review'].map(level=>[level,replacements.items.filter(r=>r.status===level&&!r.candidate)])){
   if(!items.length)continue
   const ids=[...new Set(items.map(r=>r.taskId).filter(Boolean))]
   quality.issues.push({code:'replacement-'+level,level,ids:ids.slice(0,48),total:items.length,
    message:'Review the previous implementation and its consumers.',action:'Check replacement paths, compatibility decisions and regression cases.'})
   if(quality.status!=='blocked')quality.status=level
  }
 }
 const analysis=documentContext(inv)?mappedAnalysis(m,inv,options.withCode):undefined
 if(analysis){
  const relevant=new Set([...quality.featureIds,...quality.files.flatMap(f=>f.recordIds)])
  const paths=new Set(quality.files.map(f=>f.path))
  for(const id of quality.featureIds){
   const scope=m.content?.passports?.[id]?.scope
   for(const ids of Object.values(scope||{}))if(Array.isArray(ids))for(const id of ids)relevant.add(id)
  }
  const conflicts=analysis.contracts.findings.filter(r=>r.level==='conflict'&&
   (!options.feature||paths.has(r.path)||r.ids.some(id=>relevant.has(id))))
  if(conflicts.length){
   const ids=[...new Set(conflicts.flatMap(f=>f.ids))]
   quality.issues.push({code:'contract-conflict',level:'blocked',ids:ids.slice(0,48),total:ids.length,
    message:'Mapped contract declarations disagree.',action:'Review the source locations in the contract checks.'})
   quality.status='blocked'
  }
 }
 const impact=reviewedImpact(m,inv,quality,{feature:options.feature,contracts:analysis?.contracts})
 return {quality,observed,impact,...analysis}
}
export function nextDocumentation(inv,old,delta){
 const ctx=documentContext(inv)
 if(!ctx)return
 ctx.previous=old?.documentation
 ctx.hashes=old?.hashes
 let result
 const first=!old
 const observed=documentScope(inv)
 // On initial import the recorded source is the baseline. Existing Git
 // paths without an owner must still be carried into the next check.
 const files=first?observed.files.filter(p=>!ctx.code[p]):observed.files
 projectQuality(ctx.m,inv,{observed:{...observed,files},delta:first?{previous:inv.revision}:delta,
  save:state=>{result=state}})
 return result
}
