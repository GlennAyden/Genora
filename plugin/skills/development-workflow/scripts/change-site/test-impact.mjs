import {handlerAssertions} from './handler-assertions.mjs'
import {sourceAllowed} from './source-policy.mjs'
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
function navigationCases(cases,nodes,roots,affected,witness){
 const actions=new Map(),outgoing=new Map(),indirect=new Set()
 for(const id of roots){
  const node=nodes.get(id)
  if(node.type==='actions')actions.set(id,affected.get(id))
  if(node.type==='flows')for(const step of node.item.actionIds||[])
   if(!actions.has(step)){actions.set(step,append(affected.get(id),step));witness.link(id,step,'actionIds')}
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
   witness.link(direct,c.id,direct===c.targetId?'targetId':'relatedIds')
   affected.set(c.id,append(actions.get(direct),c.id))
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
   witness.link(id,c.id,'screenPairCandidate')
   matches.push(actions.get(id)+' ('+from+' → '+to+')')
  }
  if(!matches.length)continue
  indirect.add(c.id)
  affected.set(c.id,['Kandidat tidak langsung dari pasangan layar',...matches,...c.criterionIds||[],c.id].join(' · '))
 }
 return indirect
}

const maxVisits=12000,maxSteps=64,maxChains=2048,maxOutputSteps=24000
const append=(reason,id)=>reason.length<4096?reason+' → '+id:'… → '+id
// Store the first witness, not every possible walk. A cycle cannot enlarge a
// chain. A cut witness is omitted rather than restarted from an invented root.
function witnesses(limits){
 const parents=new Map()
 function start(id){
  if(parents.size>=maxVisits)limits.add('Impact witness limit reached.')
  else if(!parents.has(id))parents.set(id,null)
 }
 function link(from,to,field){
  if(!parents.has(from)||parents.has(to)||!to)return
  if(parents.size>=maxVisits){limits.add('Impact witness limit reached.');return}
  parents.set(to,{from,to,field})
 }
 function chains(priority){
  const output=[]
  let count=0
  for(const id of new Set([...priority,...parents.keys()])){
   if(!parents.has(id))continue
   const steps=[]
   let rootId=id
   while(parents.get(rootId)&&steps.length<maxSteps){
    const edge=parents.get(rootId)
    steps.push(edge)
    rootId=edge.from
   }
   if(parents.get(rootId)){limits.add('Some impact chains exceed 64 steps.');continue}
   if(output.length>=maxChains||(count+=steps.length)>maxOutputSteps){
    limits.add('Impact chain output limit reached. Narrow the selected changes.')
    break
   }
   output.push({id,rootId,steps:steps.reverse()})
  }
  return output
 }
 return {link,start,chains,parents}
}

// Older inventories can omit inline endpoint IDs. Read only explicit IDs
// which still resolve to an operation in this model, without rewriting it.
function impactLinks(links,nodes,roots,selectedOperations,limits){
 const selected=Array.isArray(selectedOperations)?new Set(selectedOperations):null
 const edges=[]
 function push(edge){
  if(edges.length>=90000){limits.add('Impact relationship limit reached.');return false}
  edges.push(edge)
  return true
 }
 for(const edge of links){
  if(selected&&['entityIds','executionPath.entityId'].includes(edge.field)&&roots.has(edge.to)&&
     nodes.get(edge.from)?.type==='endpoints'&&nodes.get(edge.to)?.type==='entities'&&!selected.has(edge.from))continue
  if(!push(edge))return edges
 }
 for(const [from,{type,item}] of nodes){
  if(!['actions','bindings','screens'].includes(type))continue
  if(nodes.get(item.endpointId)?.type==='endpoints'&&!push({from,to:item.endpointId,field:'endpointId'}))break
  if(Array.isArray(item.endpointIds))for(const to of item.endpointIds)
   if(nodes.get(to)?.type==='endpoints'&&!push({from,to,field:'endpointIds'}))return edges
 }
 return edges
}

const sourceTypes=new Set(['bindings','services','entities','endpoints','screens','implementations','modules','features','components'])
// Start with changed files and objects, never all of a change's contextual references.
// Reuse changeScope for document links, parent IDs and existing business relations.
export function testImpact(m={},inv={},ids=[],paths=[],{selectedOperations,queries=[]}={}){
 const {nodes=new Map(),architecture}=inv
 const type=id=>nodes.get(id)?.type
 const limits=new Set(),owners=new Map(),files=new Map(),affected=new Map(),roots=new Set()
 // Resolve Markdown against the same document IDs consumed by changeScope.
 // Never guess a folder from a basename or conflate similarly named documents.
 const documents=new Map(),documentPaths=new Set(),defined=new Map()
 const witness=witnesses(limits)
 const shareable=p=>typeof p==='string'&&p.length<=1024&&sourceAllowed(p,'checkpoint')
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
 const root=(id,reason,from,field)=>{
  if(!nodes.has(id)){limits.add('ID tanpa pemetaan · '+id);return}
  if(!affected.has(id)){
   if(affected.size>=maxVisits){limits.add('Impact traversal limit reached.');return}
   affected.set(id,reason)
   if(from)witness.link(from,id,field)
   else witness.start(id)
  }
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
  if(shareable(path))witness.start(path)
 }
 // Explicitly selected documents can be addressed by ID or by path.
 // Use the registry's exact path after resolving ambiguous names.
 for(const id of [...roots])if(type(id)==='documents'){
  const source=file(nodes.get(id).item.path)
  for(const target of defined.get(source)||[])root(target,id+' → '+target,id,'document')
 }
 for(const id of roots){
  const node=nodes.get(id)
  if(node.type==='events')for(const target of node.item?.affectedIds||[])root(target,append(affected.get(id),target),id,'affectedIds')
 }
 for(const id of roots)for(const path of files.get(id)||[])if(!changed.has(path)){
  changed.set(path,append(affected.get(id),path))
  if(shareable(path))witness.link(id,path,type(id)==='cases'?'testFile':'source')
  byId.add(path)
 }
 const {dependents}=graph(architecture)
 for(const [path,reason] of changed){
  // An explicit symbol/ID does not implicate unrelated symbols in the same file.
  if(!byId.has(path))for(const id of owners.get(path)||[])root(id,append(reason,id),path,type(id)==='cases'?'testFile':'source')
  for(const user of dependents.get(path)||[])if(!changed.has(user)){
   if(changed.size>=maxVisits){limits.add('Code dependency limit reached.');break}
   changed.set(user,append(reason,user))
   if(shareable(user))witness.link(path,user,'imports')
  }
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
 const links=impactLinks(inv.links||[],nodes,roots,selectedOperations,limits)
 const knownQueries=new Set(links.filter(l=>['entityIds','executionPath.entityId'].includes(l.field)).map(l=>l.from+'\0'+l.to))
 for(const {operationId:from,entityId:to,confidence} of queries){
  if(confidence!=='observed'||!roots.has(to)||nodes.get(to)?.type!=='entities'||nodes.get(from)?.type!=='endpoints')continue
  const key=from+'\0'+to
  if(!knownQueries.has(key)){
   links.push({from,to,field:'observedQuery'})
   knownQueries.add(key)
   limits.add('An observed query is missing from the documented operation. Confirm the mapping.')
  }
 }
 const scope=changeScope(m,{...inv,nodes,links},roots)
 const next=new Map()
 traceConsumers(links,type,roots,(a,b,field)=>{
  if(!next.has(a))next.set(a,new Map())
  if(!next.get(a).has(b))next.get(a).set(b,field)
 })
 for(const [id,reason] of affected){
  for(const [target,field] of next.get(id)||[])if(!affected.has(target)){
   if(affected.size>=maxVisits){limits.add('Impact traversal limit reached.');break}
   // Reaching one implementation via a screen does not impact its other screens.
   if(field==='screenIds'&&type(id)==='implementations'&&witness.parents.get(id)?.field==='screenIds')continue
   affected.set(target,append(reason,target))
   witness.link(id,target,field)
  }
 }
 const indirect=navigationCases(m.cases||[],nodes,roots,affected,witness)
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
  if(x.requirementId){
   requirements.add(x.requirementId)
   witness.link(id,x.requirementId,'requirementId')
  }
  if(node.parent)for(const k of nodes.get(node.parent)?.item.featureIds||[])featureIds.add(k)
  if(node.type==='cases')for(const k of x.criterionIds||[]){
   criteria.add(k)
   witness.link(id,k,'criterionIds')
  }
 }
 for(const id of criteria){
  const req=nodes.get(id)?.item.requirementId
  requirements.add(req)
  witness.link(id,req,'requirementId')
 }
 for(const id of requirements){
  const feature=nodes.get(id)?.item.featureId
  if(feature){
   featureIds.add(feature)
   witness.link(id,feature,'featureId')
  }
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
   const x=nodes.get(origin).item
   if(x.screenId&&nodes.get(x.screenId)?.item.featureIds?.includes(owner)){
    witness.link(origin,x.screenId,'screenId')
    witness.link(x.screenId,owner,'featureIds')
   }else witness.link(origin,owner,x.featureId===owner?'featureId':'featureIds')
   if(target.type==='requirements')witness.link(owner,c.targetId,'featureId')
   if(target.type==='criteria'){
    witness.link(owner,target.item.requirementId,'featureId')
    witness.link(target.item.requirementId,c.targetId,'requirementId')
   }
   witness.link(c.targetId,c.id,'targetId')
   affected.set(c.id,append(append(affected.get(origin),owner),c.id))
   subjects.add(c.id)
  }
 }
 const asserted=handlerAssertions(m,inv,[...roots].filter(id=>type(id)==='endpoints'))
 for(const note of asserted.limits)limits.add(note)
 for(const {caseId,operationId,symbol,path,line} of asserted.items){
  if(subjects.has(caseId))continue
  subjects.add(caseId)
  indirect.add(caseId)
  witness.link(operationId,caseId,'assertedHandler')
  affected.set(caseId,operationId+' → '+symbol+' → '+path+':'+line+' → '+caseId)
  limits.add('A mapped test asserts the same handler. Confirm the operation and selector before recording coverage.')
 }
 const regressions=new Map()
 for(const f of m.findings||[]){
  if(f.regressionCaseId&&subjects.has(f.regressionCaseId)){
   findingIds.add(f.id)
   witness.link(f.regressionCaseId,f.id,'regressionCaseId')
  }
  if(!findingIds.has(f.id))continue
  if(f.regressionCaseId&&type(f.regressionCaseId)==='cases'){
   witness.link(f.targetId,f.id,'targetId')
   witness.link(f.id,f.regressionCaseId,'regressionCaseId')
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
 // Attach context as terminal records after the consumer walk. Consulting
 // the source of one API must not traverse every record in its document.
 const subjectsWithOwners=new Set([...affected.keys(),...subjects,...featureIds,...findingIds])
 for(const id of featureIds){
  const origin=featureSources.get(id)
  if(origin)witness.link(origin,id,nodes.get(origin).item.featureId===id?'featureId':'featureIds')
 }
 for(const {from,to,field} of links){
  if(!subjectsWithOwners.has(to))continue
  if(type(from)==='tasks'&&type(to)==='features'&&featureSources.has(to)&&['featureId','featureIds'].includes(field)){
   subjectsWithOwners.add(from)
   witness.link(to,from,field)
  }
  if(type(from)==='runs'&&field==='caseId'&&subjects.has(to)){
   subjectsWithOwners.add(from)
   witness.link(to,from,field)
  }
  if(type(from)==='evidence'&&field==='targetId')witness.link(to,from,field)
 }
 for(const id of subjectsWithOwners){
  const node=nodes.get(id)
  if(!node)continue
  if(node.item.docId)witness.link(id,node.item.docId,'docId')
  for(const proof of node.item.evidenceIds||[])witness.link(id,proof,'evidenceIds')
  for(const path of files.get(id)||[])if(shareable(path))witness.link(id,path,node.type==='cases'?'testFile':'source')
 }
 for(const entry of inv.entries||[])if(subjectsWithOwners.has(entry.id)){
  const path=file(entry.source)
  if(path&&/\.md$/i.test(path))for(const doc of documents.get(path.toLowerCase())||[])
   if(file(nodes.get(doc).item.path)===path)witness.link(entry.id,doc,'document')
 }
 const chains=witness.chains([...items.map(i=>i.caseId),...findingIds,...featureIds])
 if(items.some(item=>!witness.parents.has(item.caseId)))limits.add('Some cases have context only. Confirm the direct consumer mapping.')
 return {items,chains,featureIds:[...featureIds],...(contextFeatureIds.length?{contextFeatureIds}:{}),findingIds:[...findingIds],limits:[...limits],paths:[...new Set([...changed.keys(),...documentPaths])],ids:[...affected.keys()]}
}
