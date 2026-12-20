import {discoveryPath} from './test-sources.mjs'
import {sourceAllowed} from './source-policy.mjs'

const sorted=values=>[...values].sort()
const safe=p=>typeof p==='string'&&p.length<1025&&discoveryPath(p)&&sourceAllowed(p,'checkpoint')
const valid=id=>typeof id==='string'&&/^[\w-]{1,160}$/.test(id)
const fileOf=value=>typeof value==='string'?value.split('#',1)[0]:null
const add=(map,key,value)=>{
 if(!map.has(key))map.set(key,new Set())
 map.get(key).add(value)
}
const rows=value=>Array.isArray(value)?value:[]

// Walk both import graphs: deleted files and edges can no longer be found
// from a fresh scan alone. Each path receives a shortest witness chain.
export function impactDelta({previous,current,scan={}}){
 const limits=new Set(),before=previous?.hashes||{},after=current?.hashes||{}
 const added=[],changed=[],removed=[],paths=new Map(),reverse=new Map(),forward=new Map()
 let budget=400000
 function* items(input){
  for(const row of rows(input)){
   if(--budget<0){limits.add('Dependency or mapping limit reached. Review the full project.');break}
   yield row
  }
 }
 if(!previous?.hashes)limits.add('No comparable baseline. Selected files are initial observations.')
 if(!current?.hashes)limits.add('Current source inventory unavailable.')
 if(previous&&!Array.isArray(previous.edges)||!Array.isArray(current?.edges))limits.add('Import history is incomplete.')
 for(const p of items(sorted(new Set([...Object.keys(before),...Object.keys(after)])))){
  if(!safe(p)){limits.add('Excluded paths omitted from comparison.');continue}
  if(!Object.hasOwn(before,p))added.push(p)
  else if(!Object.hasOwn(after,p))removed.push(p)
  else if(before[p]!==after[p])changed.push(p)
  else continue
  paths.set(p,{path:p,depth:0})
 }
 // A matching digest is evidence of equal bytes, not proof of a rename.
 // Preserve both add/remove records, especially at a product boundary.
 const moved=[]
 if(previous?.hashes&&added.length&&removed.length){
  const single=hashes=>{
   const map=new Map()
   for(const [path,hash] of Object.entries(hashes)){
    if(!safe(path)||typeof hash!=='string'||!/^[a-f0-9]{64}$/.test(hash))continue
    map.set(hash,map.has(hash)?null:path)
   }
   return map
  }
  const old=single(before),recent=single(after),missing=new Set(removed)
  for(const to of added){
   const hash=after[to],from=old.get(hash)
   if(missing.has(from)&&recent.get(hash)===to)moved.push({from,to,basis:'unique identical bytes',confidence:'candidate'})
  }
 }
 const roots=[...paths.keys()]
 for(const snapshot of [previous,current]){
  for(const edge of items(snapshot?.edges)){
   if(!Array.isArray(edge)||edge.length!==2||!edge.every(safe)){
    limits.add('Invalid or excluded import paths ignored.');continue
   }
   const [from,to]=edge
   if(!Object.hasOwn(snapshot.hashes||{},from)||!Object.hasOwn(snapshot.hashes||{},to)){
    limits.add('Some dependencies are outside the hashed scope.');continue
   }
   add(reverse,to,from)
   add(forward,from,to)
  }
 }
 // Map iteration includes new insertions, forming a FIFO with cycle protection.
 for(const [via,row] of paths)for(const path of reverse.get(via)||[]){
  if(!paths.has(path))paths.set(path,{path,via,depth:row.depth+1})
 }

 const operations=new Set(),features=new Set(),screens=new Set(),tests=new Map(),mapped=new Set()
 const reasons=new Map()
 function match(id,raw,bucket){
  const path=fileOf(raw)
  if(!valid(id)||!paths.has(path))return
  mapped.add(path)
  bucket.add(id)
  add(reasons,id,path)
 }
 for(const group of [scan.operations,scan.declarations])for(const op of items(group))match(op.id,op.source,operations)
 for(const op of items(scan.callGraph?.entries)){
  for(const file of [op.entry,op.entrySource,op.registration?.entry,op.registration?.registry,op.methodGuard?.path])
   match(op.id,file,operations)
  for(const target of items(op.reachable))match(op.id,target,operations)
  for(const site of items(op.callers))match(op.id,site.path,operations)
  if(operations.has(op.id)&&op.limits?.length)limits.add('Some affected operations have incomplete static paths.')
 }
 for(const e of items(scan.screens)){
  match(e.id,e.source,screens)
  match(e.id,e.outputSource,screens)
 }
 for(const rel of items(scan.relationships)){
  if(!(rel.kind==='endpoint'&&operations.has(rel.id)||rel.kind==='screen'&&screens.has(rel.id)))continue
  for(const group of [rel.featureIds,rel.confirmedFeatureIds])for(const id of items(group)){
   if(valid(id)){features.add(id);add(reasons,id,rel.id)}
  }
  if(rel.candidateIds?.length)limits.add('Pending relationship proposals may affect additional features.')
 }
 for(const f of items(scan.features)){
  for(const p of items(f.sources))match(f.id,p,features)
  if(!valid(f.id))continue
  for(const group of [f.endpointIds,f.screenIds])for(const ref of items(group)){
   if(operations.has(ref)||screens.has(ref)){features.add(f.id);add(reasons,f.id,ref)}
  }
  if(features.has(f.id)&&f.signal==='candidate')limits.add('Affected feature candidates need ownership review.')
 }

 function suggest(path,why){
  if(!safe(path)||!Object.hasOwn(after,path)){
   limits.add('A related test is unavailable in the current inventory.')
   return
  }
  if(!tests.has(path))tests.set(path,new Set())
  const set=tests.get(path)
  if(set.size<12)set.add(why)
  else limits.add('Additional test reasons omitted.')
 }
 for(const test of items(scan.tests)){
  const path=test.path
  if(paths.has(path)){
   mapped.add(path)
   suggest(path,paths.get(path).depth?'Imports an affected module':'Test source changed')
  }
  for(const group of [test.assertions,test.sourceChecks,test.inputDependencies,test.aggregateChecks]){
   for(const ref of items(group)){
    const source=fileOf(ref.source)
    if(!paths.has(source))continue
    mapped.add(source)
    suggest(path,'References '+source)
   }
  }
  for(const item of items(test.browserResponses))if(operations.has(item.operationId))suggest(path,'Response for '+item.operationId)
  for(const group of [test.featureIds,test.confirmedFeatureIds,test.candidateIds])for(const id of items(group)){
   if(features.has(id))suggest(path,(group===test.candidateIds||test.basis==='candidate'?'Possible feature ':'Feature ')+id)
  }
  if(test.assertionsTruncated||test.sourceChecksTruncated||test.aggregatesTruncated||test.inputsTruncated||test.browserResponsesTruncated)
   limits.add('Some test references are truncated.')
 }
 for(const mapping of items(scan.testMapping)){
  if(!features.has(mapping.featureId))continue
  for(const group of [mapping.files,mapping.confirmedFiles,mapping.candidateFiles])for(const path of items(group))
   suggest(path,(group===mapping.candidateFiles||mapping.status==='candidate'?'Possible feature ':'Feature ')+mapping.featureId)
 }
 for(const item of items(scan.cases)){
  if(operations.has(item.targetId)||screens.has(item.targetId)||features.has(item.targetId))suggest(item.path,'Recorded target '+item.targetId)
  for(const id of items(item.featureIds))if(features.has(id))suggest(item.path,'Feature '+id)
 }

 // A single mapped consumer can reach several changed files, even when
 // only one of them appears on its shortest witness chain.
 for(const source of mapped)for(const ref of forward.get(source)||[])if(paths.has(ref))mapped.add(ref)
 const unmapped=roots.filter(path=>!mapped.has(path))
 if(unmapped.length)limits.add('Changes have no mapped consumer. Inspect these paths and widen the regression batch.')
 if(roots.length&&!tests.size)limits.add('No related tests were identified. Coverage remains unknown.')
 if(scan.dependencies?.truncated||scan.dependencies?.limits?.length||scan.callGraph?.limits?.length||
  scan.testBudget?.filesSkipped||scan.testBudget?.unresolvedImports||scan.routeBudget?.partial)
  limits.add('The selected scan has unresolved or truncated paths.')
 const affected=sorted(paths.keys())
 return {added,removed,changed,moved,affected,paths:affected.map(path=>paths.get(path)),unmapped,
  tests:sorted(tests.keys()).map(path=>({path,reasons:sorted(tests.get(path))})),
  features:sorted(features),operations:sorted(operations),
  reasons:sorted(reasons.keys()).map(id=>({id,via:sorted(reasons.get(id)).slice(0,12)})),
  basis:'Static retest candidates. No execution or coverage is inferred.',execution:'not run',limits:sorted(limits)}
}
