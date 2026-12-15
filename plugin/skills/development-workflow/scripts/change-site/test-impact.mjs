import {traceConsumers} from './consumer-graph.mjs'
import {changeScope} from './change-scope.mjs'

function file(value){
 if(typeof value!=='string')return
 const path=value.split('#')[0].replaceAll('\\','/').replace(/^\.\//,'')
 if(path&&!/^(?:\/|[a-z]+:)|(?:^|\/)(?:\.\.|\.env[^/]*|\.git|\.genora|node_modules|secrets|credentials)(?:\/|$)/i.test(path))return path
}
function add(index,key,value){
 if(!index.has(key))index.set(key,new Set())
 index.get(key).add(value)
}
const graphCache=new WeakMap()
function graph(architecture){
 if(!architecture)return {imports:new Map(),dependents:new Map()}
 if(!graphCache.has(architecture)){
  const imports=new Map(),dependents=new Map()
  for(const {from,to} of architecture.dependencies||[]){
   add(imports,from,to)
   add(dependents,to,from)
  }
  graphCache.set(architecture,{imports,dependents})
 }
 return graphCache.get(architecture)
}

// Only declared source files enter fingerprints. The importer itself is already hashed.
export function dependencyFiles(architecture,path){
 const {imports}=graph(architecture)
 const start=file(path),seen=new Set([start])
 for(const item of seen)for(const dep of imports.get(item)||[])seen.add(dep)
 seen.delete(start)
 return [...seen].sort()
}

// A screen pair in a test is a hint, not an assertion about which action it
// exercises. Never put either screen back into the consumer traversal.
function navigationCases(cases,nodes,roots,affected){
 const actions=new Map(),outgoing=new Map(),indirect=new Set()
 for(const id of roots){
  const node=nodes.get(id)
  if(node.type==='actions')actions.set(id,affected.get(id))
  if(node.type==='flows')for(const step of node.item.actionIds||[])
   if(!actions.has(step))actions.set(step,affected.get(id)+' → '+step)
 }
 if(!actions.size)return indirect
 for(const [id,reason] of actions){
  const {parent,item}=nodes.get(id)
  if(!affected.has(id))affected.set(id,reason)
  if(parent!==item.to)add(outgoing,parent,id)
 }
 for(const c of cases){
  if(affected.has(c.id))continue
  const refs=new Set([c.targetId,...c.relatedIds||[]])
  const direct=[...refs].find(id=>actions.has(id))
  if(direct){
   affected.set(c.id,actions.get(direct)+' → '+c.id)
   continue
  }
  // An explicitly different action or journey is stronger than a shared
  // pair of screens. A single screen (including a self-loop) is insufficient.
  if([...refs].some(id=>['actions','flows'].includes(nodes.get(id)?.type)))continue
  const matches=[]
  for(const from of refs)for(const id of outgoing.get(from)||[]){
   const {to,device}=nodes.get(id).item
   if(!refs.has(to))continue
   const platform=nodes.get(from).item.platformId
   if(Array.isArray(c.targets)&&c.targets.length&&!c.targets.some(t=>
    (!platform||platform===t.targetId)&&(!device||device===t.device)))continue
   matches.push(actions.get(id)+' ('+from+' → '+to+')')
  }
  if(!matches.length)continue
  indirect.add(c.id)
  affected.set(c.id,['Kandidat tidak langsung dari pasangan layar',...matches,...c.criterionIds||[],c.id].join(' · '))
 }
 return indirect
}

const sourceTypes=new Set(['bindings','services','entities','endpoints','screens','implementations','modules','features','components'])
// Start with changed files and objects, never all of a change's contextual references.
// Reuse changeScope for document links, parent IDs and existing business relations.
export function testImpact(m={},inv={},ids=[],paths=[]){
 const {nodes=new Map(),links=[],architecture}=inv
 const type=id=>nodes.get(id)?.type
 const limits=new Set(),owners=new Map(),files=new Map(),affected=new Map(),roots=new Set()
 // Resolve Markdown against the same document IDs consumed by changeScope.
 // Never guess a folder from a basename or conflate similarly named documents.
 const documents=new Map(),documentPaths=new Set(),defined=new Map()
 const at=(id,value)=>{
  const path=file(value)
  if(path){add(owners,path,id);add(files,id,path)}
 }
 for(const entry of inv.entries||[]){
  if(!nodes.has(entry.id))continue
  // A Markdown block owns its records even before a feature docId is
  // approved. Only explicit file/ID queries use this ownership direction.
  // Lookups by screen must never expand to neighboring definitions.
  const source=file(entry.source)
  if(source&&/\.md$/i.test(source)&&!nodes.get(entry.id).parent&&
    (sourceTypes.has(type(entry.id))||['requirements','criteria','tasks','flows','cases','findings','events','targets'].includes(type(entry.id))))
   add(defined,source,entry.id)
  at(entry.id,entry.code)
  for(const path of entry.codeFiles||[])at(entry.id,path)
 }
 for(const [id,{item,type}] of nodes){
  if(type==='documents'){
   const path=file(item.path)
   if(path)add(documents,path.toLowerCase(),id)
  }
  if(sourceTypes.has(type))at(id,item.source)
  if(type==='cases')at(id,item.testFile)
 }
 for(const {targetId,path} of architecture?.entries||[])at(targetId,path)
 const root=(id,reason)=>{
  if(!nodes.has(id)){limits.add('ID tanpa pemetaan · '+id);return}
  if(!affected.has(id))affected.set(id,reason)
  roots.add(id)
 }
 for(const id of ids)root(id,id)
 const changed=new Map(),byId=new Set()
 for(const value of paths){
  const path=file(value)
  if(!path){limits.add('Lokasi perubahan tidak dapat ditelusuri.');continue}
  if(/\.md$/i.test(path)){
   const name=path.replace(/^\.room\//i,'').replace(/\/(?:\.\/|\/)+/g,'/')
   const candidates=documents.get(name.toLowerCase())
   if(candidates){
    const exact=[...candidates].filter(id=>file(nodes.get(id).item.path)===name)
    const hits=exact.length?exact:[...candidates]
    documentPaths.add(path)
    if(hits.length===1)root(hits[0],hits[0])
    else limits.add('Dokumen ambigu · '+path+' · '+hits.join(', '))
    if(!owners.has(path))continue
   }
  }
  if(!owners.has(path))limits.add('Berkas tanpa pemetaan · '+path)
  changed.set(path,path)
 }
 // Explicitly selected documents can be addressed by ID or by path.
 // Use the registry's exact path after resolving ambiguous names.
 for(const id of [...roots])if(type(id)==='documents'){
  const source=file(nodes.get(id).item.path)
  for(const target of defined.get(source)||[])root(target,id+' → '+target)
 }
 for(const id of roots){
  const node=nodes.get(id)
  if(node.type==='events')for(const target of node.item?.affectedIds||[])root(target,id+' → '+target)
 }
 for(const id of roots)for(const path of files.get(id)||[])if(!changed.has(path)){
  changed.set(path,affected.get(id)+' → '+path)
  byId.add(path)
 }
 const {dependents}=graph(architecture)
 for(const [path,reason] of changed){
  // An explicit symbol/ID does not implicate unrelated symbols in the same file.
  if(!byId.has(path))for(const id of owners.get(path)||[])root(id,reason+' → '+id)
  for(const user of dependents.get(path)||[])if(!changed.has(user))changed.set(user,reason+' → '+user)
 }
 if(!roots.size)limits.add('Belum ada ID atau berkas perubahan yang dapat ditelusuri.')
 if(!architecture&&changed.size)limits.add('Dependensi kode belum dipetakan. Periksa pemanggil secara manual.')
 if(architecture){
  if(architecture.nonRelative)limits.add('Impor paket dan alias belum ditelusuri.')
  if(architecture.dependencyGaps?.length||architecture.skipped?.length)
   limits.add('Sebagian impor lokal atau bahasa belum dapat ditelusuri.')
  if(architecture.issues?.some(x=>['missing','layout','target-root'].includes(x.kind)))
   limits.add('Ada sumber yang belum tersedia atau di luar profil kode.')
 }
 const scope=changeScope(m,{...inv,nodes,links},roots)
 const next=new Map()
 traceConsumers(links,type,roots,(a,b)=>add(next,a,b))
 for(const [id,reason] of affected){
  for(const target of next.get(id)||[])if(!affected.has(target))affected.set(target,reason+' → '+target)
 }
 const indirect=navigationCases(m.cases||[],nodes,roots,affected)
 if(indirect.size)limits.add('Periksa kandidat tidak langsung. Pasangan layar belum membuktikan aksi yang diuji.')
 // Contextual services and other consumers must not become new roots here.
 const featureIds=new Set(scope.features)
 const findingIds=new Set(scope.findings)
 const requirements=new Set(),criteria=new Set()
 for(const id of affected.keys()){
  const node=nodes.get(id)
  if(!node)continue
  const x=node.item||{}
  if(node.type==='features')featureIds.add(id)
  if(node.type==='findings')findingIds.add(id)
  for(const k of x.featureIds||[])featureIds.add(k)
  if(x.featureId)featureIds.add(x.featureId)
  if(x.requirementId)requirements.add(x.requirementId)
  if(node.parent)for(const k of nodes.get(node.parent)?.item.featureIds||[])featureIds.add(k)
  if(node.type==='cases')for(const k of x.criterionIds||[])criteria.add(k)
 }
 for(const id of criteria)requirements.add(nodes.get(id)?.item.requirementId)
 for(const id of requirements){
  const feature=nodes.get(id)?.item.featureId
  if(feature)featureIds.add(feature)
 }
 const subjects=new Set([...scope.cases,...affected.keys()])
 // A contract can have behavior-level cases even if the operation is not the test target.
 const featureSources=new Map()
 for(const id of affected.keys()){
  const node=nodes.get(id)
  if(!node||!['tasks','services','entities','endpoints','screens','bindings','implementations'].includes(node.type))continue
  const x=node.item||{}
  for(const k of [x.featureId,...x.featureIds||[],...nodes.get(x.screenId)?.item.featureIds||[]])
   if(k&&!featureSources.has(k))featureSources.set(k,id)
 }
 for(const c of m.cases||[]){
  const target=nodes.get(c.targetId)
  if(!['features','requirements','criteria'].includes(target?.type))continue
  const owner=target.type==='features'?c.targetId:target.item.featureId||nodes.get(target.item.requirementId)?.item.featureId
  const origin=featureSources.get(owner)
  if(origin&&!subjects.has(c.id)){
   affected.set(c.id,affected.get(origin)+' → '+owner+' → '+c.id)
   subjects.add(c.id)
  }
 }
 const regressions=new Map()
 for(const f of m.findings||[]){
  if(f.regressionCaseId&&subjects.has(f.regressionCaseId))findingIds.add(f.id)
  if(!findingIds.has(f.id))continue
  if(f.regressionCaseId&&type(f.regressionCaseId)==='cases'){
   subjects.add(f.regressionCaseId)
   add(regressions,f.regressionCaseId,f.id)
  }else limits.add(f.id+' · tes regresi permanen belum dipetakan.')
 }
 const items=[]
 for(const c of m.cases||[]){
  if(!subjects.has(c.id))continue
  const bugs=regressions.get(c.id)
  const route=affected.get(c.id)||'Relasi perubahan → '+c.id
  const reason=bugs?'Regresi '+[...bugs].join(', ')+' · '+route:route
  items.push({caseId:c.id,reason,...(indirect.has(c.id)?{indirect:true}:{})})
 }
 items.sort((a,b)=>Number(regressions.has(b.caseId))-Number(regressions.has(a.caseId))||a.caseId.localeCompare(b.caseId,'en'))
 if(roots.size&&!items.length)limits.add('Tidak ada kasus terhubung yang dapat dipastikan. Periksa pemetaan pengujian.')
 // For a feature query, other owners of the same task, screen or case
 // are context. Keep real consumers reached through the directed graph.
 const featureQuery=roots.size>0&&[...roots].every(id=>type(id)==='features')
 const contextFeatureIds=[]
 if(featureQuery)for(const id of featureIds)if(!affected.has(id)){
  contextFeatureIds.push(id)
  featureIds.delete(id)
 }
 return {items,featureIds:[...featureIds],...(contextFeatureIds.length?{contextFeatureIds}:{}),findingIds:[...findingIds],limits:[...limits],paths:[...new Set([...changed.keys(),...documentPaths])],ids:[...affected.keys()]}
}
