import {createHash} from 'node:crypto'
import {contractSources} from './contract-sources.mjs'
import {contracts} from './contract-checks.mjs'
import {syntaxAnalysis,syntaxDiff} from './syntax-analysis.mjs'
import {schemaDelta} from './schema-impact.mjs'
import {codeIndex} from './code-index.mjs'
import {groupChanges} from './code-groups.mjs'
import {compareScans} from './scan-regression.mjs'
import {connectDestinations} from './scan-mounts.mjs'
import {scanRoutes} from './route-scan.mjs'
import {traceProject} from './scan-trace.mjs'
import {keyOf} from './scan-walk.mjs'
import {createResolver} from './scan-dependencies.mjs'
import {journeyRevision,reviewRelationships} from './scan-review.mjs'
import {scanScope} from './scan-scope.mjs'
import {sourceParity} from './source-parity.mjs'
import {operationLinks,routeKey as key} from './scan-operations.mjs'
import {scopeSummary} from './scope-audit.mjs'
import {discoverDatabase} from './db-discovery.mjs'
import {backendPaths} from './backend-paths.mjs'
import {flowInspection} from './source-flow.mjs'
import {entityInventory} from './import-inventory.mjs'
import {scanProfile} from './scan-profile.mjs'
import {suggestJourneys,featureCandidates,routeGroup} from './feature-candidates.mjs'

export const stableId=(prefix,value)=>prefix+createHash('sha256').update(value).digest('hex').slice(0,10)
const unique=a=>[...new Set(a.filter(Boolean))]
function index(rows,field){
 const map=new Map()
 for(const row of rows){
  const id=field(row)
  if(!id)continue
  if(!map.has(id))map.set(id,[])
  map.get(id).push(row)
 }
 return map
}

// On large checkouts, lexical file order can exhaust the AST budget before
// reaching the response builders of a recorded route. Follow only direct,
// resolved calls, after explicit sources. syntaxAnalysis still enforces scope,
// file policy and budgets, including when earlier traces are cached.
function syntaxPriority(priority,model,graph){
 if(!model.endpoints?.length)return priority
 const operations=new Set(model.endpoints.map(row=>row.id))
 const entries=new Set(graph.entries.filter(row=>operations.has(row.id)).map(row=>row.entry))
 const direct=new Set()
 for(const fn of graph.functions)if(entries.has(keyOf(fn)))
  for(const call of fn.calls)if(call.to)direct.add(call.to)
 return [...priority,...graph.functions.filter(fn=>direct.has(keyOf(fn))).map(fn=>fn.path)]
}

// When a room already describes a feature slice, a wider checkout provides
// context only. It must not silently expand the scope to the entire product.
export function scanProject(root,{prefix='SCR-',model={},products=[],caseInfo,decisions,deep,previous,compareOperation,observe,scopeManifest,missingCode,session,onInventory,recordedInventory}={}){
 const inventory=[],callbacks=new Map()
 let selected
 const scope=()=>selected??=scanScope(inventory,model,products,root)
 const routes=root?scanRoutes(root,{
  callbacks,onFile:path=>inventory.push(path),priority:()=>scope().priority,
  onSharedHosting:products.length?undefined:path=>{scope().report.sharedConfiguration=[path]},
  include:path=>scope().include(path),product:path=>scope().owner(path)
 }):{routeEvidence:[],candidates:[],endpoints:[],redirects:[],limits:[]}
 const {files,priority,resolve,owner,report}=scope()
 onInventory?.(files.slice())
 session?.begin(files,inventory,priority)
 const product=row=>owner(resolve(row.source).path||'')
 const identity=(owner,id)=>owner==='.'?id:owner+'\0'+id
 const pages=routes.routeEvidence.map(({route,source,outputSource})=>{
  const id=identity(owner(source),route)
  return {id:stableId(prefix,id),name:route,route,source,...(outputSource?{outputSource}:{}),status:'Kandidat',actions:[],views:[]}
 })
 const existing=model.features||[],ops=model.endpoints||[]
 const scoped=!!(model.screens?.length||existing.length||ops.length||model.targets?.length)
 const screens=scoped?model.screens||[]:pages
 const byRoute=index(screens,s=>s.route&&identity(product(s),key(s.route)))
 const mapped=new Map(existing.map(f=>[f.id,{id:f.id,name:f.name,signal:'recorded',screenIds:[],endpointIds:[],routes:[],sources:[]}]))
 const owners=new Map()
 const link=(item,field,ids)=>{
  const matches=unique(ids).filter(id=>mapped.has(id))
  owners.set(item.id,matches)
  for(const id of matches){
   const f=mapped.get(id)
   f[field].push(item.id)
   if(item.source)f.sources.push(resolve(item.source).path||item.source.split('#')[0])
   if(item.route||item.path)f.routes.push(item.route||item.path)
  }
 }
 const grouped=new Map()
 const propose=(group,label)=>{
  if(grouped.has(group))return grouped.get(group)
  const id=stableId('FEAT-',group)
  if(mapped.has(id))return null
  const readable=group.replace(/^\//,'').replace(/[-_]/g,' ').replaceAll('/',' / ').trim()
  const name=label||(readable?readable[0].toUpperCase()+readable.slice(1):'Home')
  mapped.set(id,{id,name,signal:'candidate',screenIds:[],endpointIds:[],routes:[],sources:[]})
  grouped.set(group,id)
  return id
 }
 const suggestions=new Map()
 const groupedScreens=index(screens,product)
 const req=new Map((model.requirements||[]).map(r=>[r.id,r]))
 const byId=new Map(screens.map(s=>[s.id,s]))
 if(!groupedScreens.size)groupedScreens.set('.',[])
 for(const [boundary,rows] of groupedScreens)for(const group of featureCandidates({...model,screens:rows,requirements:boundary==='.'?model.requirements:[]},{includeRoot:true})){
  const direct=unique(group.requirements.map(r=>req.get(r)?.featureId))
  const label=group.key.startsWith('/')||group.key==='Authentication'?null:req.get(group.key)?.name||byId.get(group.screens[0])?.name
  const landing=group.key==='/'&&rows.some(s=>key(s.route).toLowerCase()==='/home')
  const hint=landing?'Landing (/)':group.key==='/admin/auth'?'Admin authentication':null
  const named=boundary!=='.'?boundary+' · '+(hint||group.key):hint
  const id=direct.length===1?direct[0]:!direct.length&&!existing.length?propose(identity(boundary,group.key),label||named):null
  if(id)for(const sid of group.screens)suggestions.set(sid,id)
 }
 const pageIndex=index(pages.flatMap(p=>p.outputSource?[p,{...p,source:p.outputSource,outputSource:p.source}]:[p]),
  p=>identity(owner(p.source),key(p.route)))
 const calls=operationLinks(ops,product)
 for(const s of screens){
  const ids=s.featureIds?.length?s.featureIds:[suggestions.get(s.id)]
  link(s,'screenIds',ids)
  for(const page of s.route?pageIndex.get(identity(product(s),key(s.route)))||[]:[])for(const id of owners.get(s.id))mapped.get(id).sources.push(page.source,...(page.outputSource?[page.outputSource]:[]))
  calls.observe(s,owners.get(s.id))
 }
 const byGroup=index(screens,s=>identity(product(s),routeGroup(s.route)))
 for(const [group,items] of byGroup)byGroup.set(group,unique(items.flatMap(s=>owners.get(s.id))))
 function classify(){
  const handlers=index(routes.endpoints.filter(e=>e.confidence==='convention'),e=>identity(owner(e.source),key(e.route)))
  const bySource=index(routes.endpoints,e=>e.source)
  // A server page and a catch-all route may serve an operation without
  // declaring its literal HTTP path. Do not promote either to a verb match.
  const rows=[]
  for(const op of root?ops:[]){
   // Scheduled jobs and server pages may carry real HTTP contracts too.
   if(!op.path||!/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/i.test(op.method||''))continue
   const source=resolve(op.source).path
   const records=handlers.get(identity(product(op),key(op.path)))||[]
   const exact=records.filter(e=>e.methods.includes(op.method.toUpperCase()))
   const refs=bySource.get(source)||[]
   const status=exact.length===1?'matched':exact.length?'ambiguous':
    refs.some(e=>e.route.includes('[...'))?'catch-all':
    source&&/\/page\.[jt]sx?$/.test('/'+source)?'page':
    records.length?'method unconfirmed':'not found'
   rows.push({id:op.id,kind:op.kind,status,source:exact.length===1?exact[0].source:source})
  }
  return rows
 }
 const declarations=classify()
 const inferred=[],operationIds=new Set()
 function discover(entries){
  for(const e of entries){
   if(e.confidence!=='convention')continue
   for(const method of e.methods){
    if(calls.has(owner(e.source),method,e.route))continue
    const name=method+' '+e.route
    const id=stableId('API-',name+' '+e.source)
    if(operationIds.has(id))continue
    operationIds.add(id)
    inferred.push({id,name,path:e.route,source:e.source,kind:'api',method})
   }
  }
 }
 discover(routes.endpoints)
 const relationships=[]
 function relate(e){
  const segment=e.path&&routeGroup(e.path.replace(/^\/api(?=\/|$)/,''))
  const group=segment&&identity(product(e),segment)
  const match=calls.match(e,byGroup.get(group)||[],scoped)
  if(!scoped&&!match.featureIds.length&&match.basis==='standalone'){
   const candidate=propose(group||e.id,segment||e.name)
   if(candidate)match.featureIds=[candidate]
  }
  link(e,'endpointIds',match.featureIds)
  relationships.push({id:e.id,kind:'endpoint',...match,featureIds:owners.get(e.id)})
 }
 for(const e of [...ops,...inferred])relate(e)
 for(const s of screens)relationships.push({id:s.id,kind:'screen',featureIds:owners.get(s.id),basis:s.featureIds?.length?'recorded':'candidate'})
 connectDestinations(routes,(source,path)=>byRoute.get(identity(owner(source),key(path)))||[])
 const features=[...mapped.values()]
 for(const f of features){f.routes=unique(f.routes);f.sources=unique(f.sources)}
 const baseResolver=createResolver(root,inventory,scopeManifest?{...selected,scopeManifest}:selected)
 const resolver=session?session.wrap(baseResolver):baseResolver
 const trace=root?traceProject(root,selected,resolver,model,features,inferred,relationships,declarations,{deep,pages,endpoints:routes.endpoints,callbacks,session}):undefined
 const workerEntries=new Set(routes.endpoints.flatMap(e=>e.registration?[e.registration.entry]:[]))
 const profile=scanProfile(root||'.',files,features,{workerEntries,model:root?model:undefined,caseInfo,priority,resolvePath:resolve,resolver,trace,observe})
 const parity=sourceParity(root,files,model)
 const limits=new Set([...routes.limits,...profile.limits,...parity.limits])
 selected.describe(root,profile.architecture,limits,workerEntries)
 for(const test of profile.tests){
  const {path,featureIds,caseIds,basis,reason,candidateIds,proposals,evidenceHash}=test
  relationships.push({path,kind:'test',featureIds,caseIds,basis,reason,
   ...(candidateIds?{candidateIds}:{}),...(proposals?{proposals}:{}),...(evidenceHash?{evidenceHash}:{})})
 }
 const scan={...(model.id?{projectId:model.id}:{}),title:'Inventaris rute',screens:pages,...routes,scope:scoped?'room':'repository',features,relationships,
  operations:inferred,declarations,operationConflicts:calls.conflicts,products:report,sourceParity:parity,
  ...(trace?{callGraph:trace.graph}:{}),...profile,limits:[...limits]}
 if(trace){
  const database=()=>discoverDatabase(root,files,owner)
  scan.database=session?session.database(database):database()
  const paired=contractSources(root,files,model,recordedInventory)
  const flow=flowInspection(scan,paired.model)
  scan.syntax=syntaxAnalysis(root,selected.structure,{owner,priority:syntaxPriority(priority,model,trace.graph),
   resolver,inspect:flow.inspect,boundaries:report.boundaries,languagesCache:session?.languages})
  scan.dependencies=resolver.report()
  const diagnostics=scan.dependencies
  for(const reason of [...diagnostics.limits,...diagnostics.truncated?['Dependency diagnostics truncated.']:[]])
   if(!scan.limits.includes(reason))scan.limits.push(reason)
  const dynamic=scan.syntax.unresolved.filter(row=>row.reason==='dynamic import')
  if(dynamic.length){
   diagnostics.dynamicImports={count:dynamic.length,certainty:'unavailable',
    sites:dynamic.slice(0,250).map(({from,path,line,column})=>({from,path,line,column})),omitted:Math.max(0,dynamic.length-250)}
   scan.limits.push('Dynamic import targets require review.')
  }
  scan.discoveryScope=scopeSummary(scan,scopeManifest)
  // A staged room can live outside the checkout. Only resolve exact
  // recorded paths present in the selected, policy-filtered file set.
  // This is presence evidence, never a file hash or a proof of execution.
  if(missingCode?.size){
   const found=[]
   for(const {id,path} of missingCode.values())if(selected.include(path))found.push(id)
   if(found.length)scan.discoveryScope.checkoutReferences=found.sort()
  }
  scan.backend=backendPaths(scan,flow.extraSteps)
  function registerObserved(result){
   const before=routes.endpoints.length,prior=inferred.length
   flow.observe(result)
   if(routes.endpoints.length===before)return
   discover(routes.endpoints.slice(before))
   declarations.splice(0,declarations.length,...classify())
   for(const item of inferred.slice(prior))relate(item)
   for(const f of [...mapped.values()].slice(features.length))features.push(f)
   for(const f of features){f.routes=unique(f.routes);f.sources=unique(f.sources)}
  }
  scan.contracts=contracts({model:paired.model,scan,owner,context:flow.context,observe:registerObserved,extraSteps:flow.extraSteps})
  scan.flow=flow.project({model:paired.model,scan,owner})
  const structure=flow.structure
  scan.structure=structure.summary
  suggestJourneys(scan,structure,owner,journeyRevision(scan,root))
  if(paired.mappings.length)scan.contracts.sourceMappings=paired.mappings
  for(const reason of paired.limits)if(!scan.contracts.limits.includes(reason))scan.contracts.limits.push(reason)
  for(const limit of [...scan.database.limits,...scan.backend.limits])if(!scan.limits.includes(limit))scan.limits.push(limit)
  scan.entityInventory=entityInventory({scan,model,consumers:trace.consumers,rendered:trace.rendered,owner,resolve,stableId})
  for(const limit of scan.entityInventory.limits)if(!scan.limits.includes(limit))scan.limits.push(limit)
 }
 reviewRelationships(scan,decisions,model.id,root)
 // Keep the old files/status pair homogeneous. Details by file live in tests.
 const testsByPath=new Map(profile.tests.map(t=>[t.path,t]))
 const mapping=new Map(features.map(f=>[f.id,{featureId:f.id,files:[],status:'unknown'}]))
 for(const r of relationships)if(r.kind==='test'){
  const test=testsByPath.get(r.path)
  if(r.candidateIds)test.candidateIds=r.candidateIds
  if(r.confirmedFeatureIds)test.confirmedFeatureIds=r.confirmedFeatureIds
  if(r.basis==='candidate'&&r.candidateIds){
   test.featureIds=r.featureIds=r.featureIds.filter(id=>r.candidateIds.includes(id))
  }
  const push=(id,field)=>{const item=mapping.get(id);if(item)(item[field]??=[]).push(r.path)}
  if(r.basis==='recorded')for(const id of r.featureIds)push(id,'files')
  for(const id of r.candidateIds||[])push(id,'candidateFiles')
  for(const id of r.confirmedFeatureIds||[])push(id,'confirmedFiles')
 }
 scan.testMapping=[...mapping.values()]
 for(const m of scan.testMapping){
  if(m.files.length)m.status='recorded'
  else if(m.candidateFiles){m.files=m.candidateFiles;delete m.candidateFiles;m.status='candidate'}
  else if(m.confirmedFiles)m.status='confirmed'
 }
 if(previous){
  scan.comparison=compareScans(previous,scan,{compareOperation})
  if(!compareOperation&&scan.comparison.status!=='incompatible'){
   scan.comparison.syntax=syntaxDiff(previous.syntax,scan.syntax)
   if(scan.comparison.status!=='unavailable'){
    scan.comparison.groups=groupChanges(previous.structure,scan.structure)
    scan.comparison.schema=schemaDelta(previous,scan,codeIndex)
   }
  }
 }
 if(session)scan.incremental=session.finish(scan)
 return scan
}
