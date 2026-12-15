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
export function projectQuality(m,inv,{feature,files=[],docs=[],delta=inv.delta,changes=[],kind}={}){
 const c=m.content||{},recorded=m.features||[],features=new Map(recorded.map(f=>[f.id,f]))
 const registry=c.registry||{},integrity=inv.integrity||registry.integrity
 delta??=registry.delta||{}
 const changed=new Set([...(delta.changed||[]),...(delta.added||[])]),removed=new Set(delta.removed||[])
 const requested=new Set(rows(feature)),scope=new Set(requested)
 const documents=new Map((inv.docs||[]).map(d=>[d.id,d.path]))
 const byPath=new Map([...documents].map(([id,path])=>[path,id]))
 const edits=new Set([...changed].filter(id=>documents.has(id)))
 const records=new Map((inv.entries||[]).map(x=>[x.id,x]))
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
  if(id)edits.add(id)
  else unknownDocs.push(path)
 }
 for(const value of explicit)edit(value)
 for(const value of normalized){
  const path=typeof value==='string'?value:value?.path
  if(typeof path!=='string')continue
  if(/^(?:\.\/)?\.room[\\/]/.test(path)){edit(path);continue}
  const name=pathOf(path)
  if(name)paths.add(name)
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
 if(!m.schemaVersion)issue('legacy','review',[],'Only documented legacy relationships can be checked.','Review the import preview separately. Keep the original unchanged.')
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
 const result=[],unowned=[],drift=[],mismatched=[],missing=[]
 let unmapped=false
 for(const path of paths){
  const ids=recordIds.get(path)||new Set(),owners=ownership.get(path)||new Set(),refs=new Set()
  for(const id of ids){
   for(const f of linked.get(id)||[])if(features.has(f))owners.add(f)
   for(const doc of documentIds.get(id)||[])if(documents.has(doc))refs.add(doc)
   if(inv.owned?.get(id)?.some(([key,hash])=>!hash&&(key==='source'||key==='testFile'||key===path)))missing.push(id)
  }
  for(const id of owners){
   scope.add(id)
   for(const doc of documentIds.get(id)||[])if(documents.has(doc))refs.add(doc)
  }
  const updated=[...refs].some(id=>edits.has(id))
  let status='documented'
  if(!owners.size){
   status='unmapped'
   unmapped=true
   for(const id of ids)unowned.push(id)
  }else if(requested.size&&![...owners].some(id=>requested.has(id))){
   status='outside feature'
   mismatched.push(...owners)
  }else if(!updated){
   status='review'
   drift.push(...owners)
  }
  if(result.length<120)result.push({path,featureIds:list(owners),recordIds:list(ids),documentIds:list(refs),status})
  else truncated=true
 }
 if(!requested.size)for(const id of features.keys())scope.add(id)
 const affected=ids=>ids.filter(id=>!requested.size||scope.has(id)||touched.has(id)||[...linked.get(id)||[]].some(f=>scope.has(f)))
 const gaps=c.importChecks?.gaps||importChecks({...m,content:c},inv).gaps
 const gap=label=>affected(gaps.find(row=>row.label===label)?.ids||[])
 const open=recorded.filter(f=>{
  const status=inv.rules?.status?.review?statusCode(inv.rules,'review',f.reviewStatus):f.reviewStatus
  return f.reviewStatus&&status!=='Approved'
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
 const featureIds=list(scope),changedDocuments=list(edits)
 if(truncated)issue('limited-output','review',[],'The visible scope is limited.','Review a smaller set of changed files and features.')
 return {status:issues.some(x=>x.level==='blocked')?'blocked':issues.length?'review':'ready',
  scope:'Documentation traceability for the supplied changes. No runtime or release approval.',
  revision:inv.revision,previous:delta.previous??null,featureIds,files:result,documents:changedDocuments,issues,truncated}
}
