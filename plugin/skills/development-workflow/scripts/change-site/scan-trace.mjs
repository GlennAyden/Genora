import {keyOf,bounds,walkOperation,declaredSymbols} from './scan-walk.mjs'
import {scriptFacts,digest} from './scan-script.mjs'
import {discoveryReader,testCandidate} from './test-sources.mjs'
import {routeKey} from './scan-operations.mjs'

function add(map,key,ids){
 if(!key||!ids?.length)return
 if(!map.has(key))map.set(key,new Set())
 for(const id of ids)map.get(key).add(id)
}
const executable=/\.[cm]?[jt]sx?$/i
const {maxDepth}=bounds
const maxModules=4000,maxNodes=6000,maxServiceCallers=4
// Trace reachable calls only. No loading libraries or running project code.
// Route groups stay hints even when they happen to look like feature names.
export function traceProject(root,scope,resolver,model,features,operations,relationships,declarations,{deep=[],pages=[],endpoints=[],callbacks=new Map(),session}={}){
 const {resolve,owner}=scope
 const read=discoveryReader(root,{byteLimit:32*1024*1024})
 const cache=new Map(),limits=new Set(),skips={},nodes=new Map(),entries=[]
 const anchors=new Map(),services=new Map(),screens=new Map(),requests=new Map()
 const source=v=>resolve(v).path
 const delegateKey=(path,verb,url)=>[path,verb,routeKey(url)].join('\0')
 const delegates=new Map()
 for(const e of endpoints)if(e.handler&&e.guard&&e.confidence==='convention'){
  for(const verb of e.methods)delegates.set(delegateKey(e.source,verb,e.route),e)
 }
 const known=new Map(relationships.filter(r=>r.id).map(r=>[r.id,r]))
 const handlers=new Map(declarations.map(d=>[d.id,d.source]))
 const linkedFunctions=new Set(),sharedSymbols=new Map(),handlerOwners=new Map()
 const registered=new Map((model.services||[]).map(s=>[s.id,source(s.source)]))
 const scopeIds=new Set(features.map(f=>f.id))
 const fileFor=op=>handlers.get(op.id)||source(op.source)
 const httpKey=(path,method,url)=>[owner(path),method.toUpperCase(),routeKey(url)].join('\0')
 const frontier=[],targets=new Set(typeof deep==='string'?[deep]:deep)
 if(targets.size>32)throw Error('Select up to 32 operation IDs for --deep.')
 function load(path){
  if(!path||!executable.test(path)||testCandidate(path)||!scope.include(path))return
  if(cache.has(path))return cache.get(path)
  if(cache.size>=maxModules){limits.add('Module limit reached.');return}
  let mod
  try{
   const body=read(path),config=callbacks.get(path)
   mod=session?session.facts(path,body,resolver,config,scriptFacts):scriptFacts(path,body,resolver,config)
  }
  catch(e){const reason=e.code||'UNPARSED';skips[reason]=(skips[reason]||0)+1}
  cache.set(path,mod)
  return mod
 }
 for(const f of features)for(const path of f.sources)if(scope.include(path))add(anchors,path,[f.id])
 for(const op of model.endpoints||[]){
  const ids=known.get(op.id)?.featureIds
  const path=registered.get(op.serviceId)
  add(anchors,path,ids);add(services,path,ids)
  add(anchors,fileFor(op),ids)
 }
 for(const b of model.bindings||[])add(anchors,source(b.source),known.get(b.screenId)?.featureIds)
 const byScreen=new Map(),requestSites=new Map(),consumers=new Map(),componentOwners=new Map()
 function registerPage(screen,mod){
  for(const target of mod?.components||[])if(owner(screen)===owner(target))add(consumers,target,[screen])
 }
 for(const f of features)for(const id of f.screenIds)add(byScreen,id,[f.id])
 for(const s of model.screens||[])add(screens,source(s.source),[...byScreen.get(s.id)||[]])
 for(const b of model.bindings||[])add(screens,source(b.source),[...byScreen.get(b.screenId)||[]])
 for(const f of features)for(const p of f.sources)if(/(?:^|\/)page\.[jt]sx?$/.test(p))add(screens,p,[f.id])
 const hints=new WeakSet(),hintConsumers=new Map()
 function registerRequests(screen,path,mod,hint=false,hook){
  if(!mod||owner(screen)!==owner(path))return
  for(const req of mod.requests){
   if(hook&&req.owner!==hook)continue
   let route=req.route,routeSource
   if(req.routeRef){
    const ref=mod.imports.get(req.routeRef)
    if(ref&&(!ref.path||owner(ref.path)!==owner(path)))continue
    const constant=ref?load(ref.path)?.routes.get(ref.symbol):mod.routes.get(req.routeRef)
    if(!constant||ref&&!constant.exported)continue
    route=constant.route+(req.suffix||'')
    routeSource={path:ref?.path||path,line:constant.line}
   }else if(req.declaration)routeSource={path,line:req.declaration}
   const key=httpKey(path,req.method,route)
   if(!requestSites.has(key))requestSites.set(key,new Map())
   const sites=requestSites.get(key),site=screen+'#'+path+'#'+req.line+'#'+JSON.stringify(req.context)
   if(hint&&sites.has(site))continue
   if(sites.size>=24&&!sites.has(site)){limits.add('Request site limit reached.');continue}
   const record={path,line:req.line,screen,...(routeSource?{routeSource}:{}),
    ...(req.eventLine?{eventLine:req.eventLine}:{}),...(req.invocationLine?{invocationLine:req.invocationLine}:{}),...(req.effectLine?{effectLine:req.effectLine}:{}),
    conditionLine:req.conditionLine,when:req.when,context:req.context,via:req.via,payloadConditions:req.payloadConditions}
   sites.set(site,record)
   if(hint||req.eventLine){hints.add(record);add(hintConsumers,path,[screen])}
  }
 }
 // Keep direct screen ownership separate from indirect caller hints.
 // Follow one child level below rendered direct or lazy components. Register
 // ordinary grandchildren last so their hints cannot displace direct sites.
 const nestedHints=[]
 for(const screen of screens.keys()){
  const page=load(screen)
  registerPage(screen,page)
  if(!page)continue
  const seen=new Set()
  function component(path){
   if(!path||owner(path)!==owner(screen))return
   if(!seen.has(path)&&seen.size>=48){limits.add('Screen component limit reached.');return}
   seen.add(path)
   return load(path)
  }
  const lazy=new Set(),nested=new Set()
  for(const path of [screen,...page.components]){
   const mod=component(path)
   if(!mod)continue
   registerRequests(screen,path,mod)
   if(path!==screen)for(const child of mod.components)if(nested.size<48)nested.add(child)
   for(const target of mod.dynamicComponents)lazy.add(target)
  }
  for(const path of lazy){
   const mod=component(path)
   if(!mod)continue
   registerRequests(screen,path,mod,true)
   for(const child of mod.components)registerRequests(screen,child,component(child),true)
  }
  nestedHints.push(()=>{
   for(const child of nested)if(!seen.has(child))registerRequests(screen,child,component(child),true)
  })
  // Hook modules can contain unrelated requests. Select the named export
  // actually invoked by the screen, not every HTTP call in an imported file.
  for(const call of page.hooks.values()){
   if(call.path===screen)continue
   const mod=component(call.path),symbol=mod?.exports.get(call.symbol)
   if(symbol&&mod.functions.get(symbol))registerRequests(screen,call.path,mod,true,symbol)
  }
 }
 for(const register of nestedHints)register()
 // Follow identifier aliases without executing wrappers or reading beyond the
 // selected inventory. A cycle or ambiguous wildcard stays unresolved.
 function find(path,symbol,seen=new Set(),sources){
  const key=path+'#'+symbol
  if(seen.has(key)||seen.size>=24)return
  seen.add(key)
  const mod=load(path)
  if(!mod)return
  sources?.add(path)
  const name=mod.exports.get(symbol)||symbol
  const fn=mod.functions.get(name)
  if(fn)return fn
  const ref=mod.aliases.get(name)||mod.imports.get(name)
  if(ref)return find(ref.path,ref.symbol,seen,sources)
  if(symbol==='default')return
  let winner
  for(const next of mod.stars){
   const match=find(next,name,seen,sources)
   if(match&&winner&&winner!==match)return
   winner=winner||match
  }
  return winner
 }
 const missing=[],incomplete=[],owners=new Map(),inferredOwners=new Map(),symbolHints=new Map()
 const sourcesById=new Map()
 const pathsBySymbol=new Map()
 const observed=new Set(),focus=new Map(),byAction=new Map()
 const methodCount=new Map()
 const operationKey=op=>{
  const path=fileFor(op),method=op.method?.toUpperCase()
  const def=delegates.get(delegateKey(path,method,op.path))
  return path+'#'+(def?.registration?def.handler.symbol+'#'+routeKey(op.path):method)
 }
 for(const op of model.endpoints||[])methodCount.set(operationKey(op),(methodCount.get(operationKey(op))||0)+1)
 function visit(op,path){
  const method=op.method.toUpperCase()
  const sources=new Set()
  sourcesById.set(op.id,sources)
  const page=/(?:^|\/)page\.[jt]sx?$/.test(path)
  const delegate=delegates.get(delegateKey(path,method,op.path))
  const entry=delegate?find(delegate.handler.path,delegate.handler.symbol,new Set(),sources)
    :find(path,method,new Set(),sources)||(page&&method==='GET'?find(path,'default',new Set(),sources):null)
  if(!entry){
   const symbols=declaredSymbols(op)
   missing.push({id:op.id,...(symbols.length?{handlers:symbols.map(symbol=>({symbol,status:'incomplete'}))}:{}),reason:!path?'No mapped source':!scope.include(path)?'Outside selection':
    /(?:^|\/)page\.[jt]sx?$/.test(path)?'Page entry':cache.get(path)?.issues.size?'Unresolved re-export':
    !cache.get(path)?'Module unavailable':'Handler not resolved'})
   return []
  }
  const {row,reachable}=walkOperation({op,entry,shared:methodCount.get(operationKey(op))>1,deep:targets.has(op.id),
   wrapper:cache.get(path)?.wrappers.has(method),recorded:handlers.has(op.id),services,nodes,frontier,
   find:(path,symbol)=>find(path,symbol,new Set(),sources)})
  for(const handler of row.handlers||[]){
   if(handler.target&&['reached','callback'].includes(handler.status)&&handler.target.endsWith('#'+handler.symbol))
    add(handlerOwners,handler.target,known.get(op.id)?.featureIds)
  }
  if(page)row.entryVia='page'
  if(delegate){
   row.entryVia=delegate.handler.factory?'handler factory':'default export'
   row.entrySource=path
   row.methodGuard=delegate.guard
   sources.add(path)
   sources.add(delegate.guard.path)
   if(delegate.registration){
    const {registry,entry}=delegate.registration
    row.entryVia='registered route'
    row.entrySource=entry
    row.registration=delegate.registration
    for(const file of [registry,entry,delegate.guard.path]){sources.add(file);load(file)}
   }
   if(delegate.handler.factory)(row.limits??=[]).push('Runtime handler selection requires review.')
  }
  const action=row.action
  const sites=requestSites.get(httpKey(path,method,op.path))
  if(sites?.size){
   const relevant=[...sites.values()].filter(site=>(!action||site.context?.action===action)&&Object.entries(site.context||{}).every(([name,value])=>{
    const expected=name==='action'?action:row.request?.[name]
    return !expected||expected===value
   }))
   if(relevant.length)row.callers=relevant
  }
  if(row.limits){
   incomplete.push(row.id)
   for(const msg of row.limits)limits.add(msg)
  }
  if(action){
   const key=row.entry
   if(!byAction.has(key))byAction.set(key,new Map())
   add(byAction.get(key),action,known.get(op.id)?.featureIds)
  }
  entries.push(row)
  return reachable
 }
 // Prioritize recorded contracts. Only explicitly associated service files
 // can propagate feature ownership backwards to another HTTP entry point.
 const queue=[...model.endpoints||[],...operations]
 const traces=new Map(),discovered=new Map(),fanout=new Map()
 const available=new Set(queue.filter(op=>op.method&&op.path).map(op=>op.id))
 for(const id of targets)if(!available.has(id))throw Error('Unknown --deep operation ID. Select an ID from this scan scope.')
 const unrecorded=!model.features?.length&&!model.endpoints?.length
 for(const op of queue){
  const path=fileFor(op)
  if(!op.method||!op.path)continue
  const reachable=visit(op,path)
  traces.set(op.id,reachable)
  const ids=known.get(op.id)?.featureIds||[]
  const service=registered.get(op.serviceId)
  if(unrecorded&&reachable.length){
   // Proximity gives a test a candidate, never an assignment. Stop at two
   // local calls, and discard infrastructure used across many entry points.
   const near=new Set(reachable[0].calls.map(keyOf))
   const second=new Set(reachable.filter(fn=>near.has(keyOf(fn))).flatMap(fn=>fn.calls.map(keyOf)))
   for(const fn of reachable.slice(1)){
    const key=keyOf(fn)
    add(fanout,key,[op.id])
    if(near.has(key)||second.has(key)||fn.dispatch&&fn.rules.length&&fn.data.length)
     add(discovered,key,ids)
   }
  }
  if(ids.length){
   if(reachable.length)add(owners,keyOf(reachable[0]),ids)
   const handlers=declaredSymbols(op)
   for(const sym of handlers)add(symbolHints,sym,ids)
   if(reachable.length){
    const root=keyOf(reachable[0])
    add(focus,root,handlers)
    for(const fn of reachable)if(fn.path===service&&fn!==reachable[0])add(focus,root,[fn.symbol])
   }
  }
  for(const fn of reachable){
   const key=keyOf(fn)
   observed.add(fn.path)
   if(!fn.dispatch&&service===fn.path&&ids.length){
    linkedFunctions.add(fn.path)
    add(owners,key,ids)
   }
   if(services.has(fn.path))add(sharedSymbols,key,[path])
  }
 }
 for(const [key,ids] of discovered)if(fanout.get(key)?.size<=maxServiceCallers&&ids.size<=maxServiceCallers)
  add(inferredOwners,key,[...ids])
 // Count direct JSX consumers in the selected product, not only the small
 // set of screens with recorded owners. Give handler tracing first use of
 // the module budget. No other page can contribute a new feature ID.
 let sharedOnly=0
 for(const {source:path} of pages){
  if(!screens.has(path))registerPage(path,load(path))
 }
 for(const [screen,ids] of screens)add(componentOwners,screen,[...ids])
 for(const [component,parents] of consumers){
  if(parents.size<=maxServiceCallers)for(const parent of parents)
   add(componentOwners,component,[...screens.get(parent)||[]])
 }
 for(const sites of requestSites.values()){
  for(const site of sites.values()){
   const count=new Set([...consumers.get(site.path)||[],...hintConsumers.get(site.path)||[]]).size
   if(site.path!==site.screen&&(count>maxServiceCallers||hints.has(site)&&count>1)){
    // Entries keep the original site for inspection, even in scoped imports.
    Object.assign(site,{shared:true,consumers:count})
    sharedOnly++
   }
  }
 }
 // Use the same action-filtered evidence for suggestions as for the graph.
 for(const entry of entries){
  const clients=new Map()
  for(const site of entry.callers||[]){
   if(site.shared||site.effectLine||hints.has(site))continue
   for(const id of screens.get(site.screen)||[]){
    const prior=clients.get(id)
    if(!prior||site.path===site.screen&&prior.path!==prior.screen)clients.set(id,site)
   }
  }
  if(clients.size)requests.set(entry.id,clients)
 }
 for(const op of queue){
  const path=fileFor(op),row=known.get(op.id)
  if(!row||!path||!op.method||!op.path)continue
  const reachable=traces.get(op.id)||[]
  const clients=requests.get(op.id)
  const evidence=new Set(sourcesById.get(op.id))
  const proposals=new Map()
  const propose=(id,classification,detail)=>{
   if(scopeIds.has(id)&&!row.featureIds.includes(id)&&!proposals.has(id))proposals.set(id,{featureId:id,classification,...detail})
  }
  if(row.featureIds.length){
   if(!model.features?.length)for(const fn of reachable)
    if(fn.data.length&&fn.rules.length&&reachable[0].calls.some(c=>c.path===fn.path&&c.symbol===fn.symbol))
     add(anchors,fn.path,row.featureIds)
   const classification=row.featureIds.length>1?'shared':'direct'
   row.classification=classification
  }else if(!['unconfirmed method','ambiguous action'].includes(row.basis)){
   for(const [id,client] of clients||[]){
    propose(id,client.conditionLine?'conditional':'direct',{basis:'HTTP caller',...client})
    evidence.add(client.path);evidence.add(client.screen)
   }
   for(const fn of reachable){
    if(fn.dispatch||fn.path===path||!services.has(fn.path))continue
    const guards=fn.rules.filter(rule=>rule.kind==='throw'&&rule.conditionLine)
    const rejection=guards.find(rule=>rule.code)||guards[0]
    const knownSymbols=linkedFunctions.has(fn.path)
    // Never extend a feature through an unrelated export in the same module.
    // Infrastructure called from many handlers remains visible in the graph.
    const widelyUsed=sharedSymbols.get(keyOf(fn))?.size>maxServiceCallers
    const utility=knownSymbols&&!fn.rules.length&&!fn.data.length&&!rejection
    if(widelyUsed||utility||(knownSymbols&&!owners.has(keyOf(fn)))){
     sharedOnly++
     continue
    }
    const ids=owners.get(keyOf(fn))||services.get(fn.path)
    if(!owners.has(keyOf(fn))&&!rejection&&!fn.data.length)continue
    add(inferredOwners,keyOf(fn),[...ids])
    for(const id of ids){
     if(rejection&&proposals.get(id)?.basis==='service call')proposals.delete(id)
     propose(id,ids.size>1?'shared':rejection?'conditional':'indirect',
      {basis:rejection?'guarded service':'service call',target:keyOf(fn),line:rejection?.line??fn.line,...(rejection?.code?{code:rejection.code}:{})})
    }
    // A module importing a reviewed service can itself be tested via a public API.
    if(rejection){
     const chain=new Set([keyOf(fn)])
     for(let depth=0;depth<maxDepth;depth++){
      const step=reachable.filter(p=>!chain.has(keyOf(p))&&p.calls.some(c=>chain.has(keyOf(c))))
      if(!step.length)break
      for(const parent of step){
       const key=keyOf(parent)
       chain.add(key)
       if(parent.path===path)continue
       add(inferredOwners,key,[...ids])
       add(pathsBySymbol,key,[keyOf(fn)])
      }
     }
    }
   }
  }
  for(const id of row.candidateIds||[])propose(id,'unconfirmed',{basis:row.basis})
  if(proposals.size){
   row.proposals=[...proposals.values()]
   row.candidateIds=[...proposals.keys()]
   if(row.basis==='standalone')row.basis='source suggestion'
   row.evidenceHash=digest(JSON.stringify([...evidence].sort().map(p=>[p,cache.get(p)?.hash])))
  }
 }
 // Preserve general-handler edges for readers without a request context.
 // Sibling branches never contribute to ownership or operation effects.
 const expanded=new Set()
 for(const row of entries){
  if(!row.excluded?.some(e=>!nodes.has(e.to))||expanded.has(row.entry))continue
  expanded.add(row.entry)
  const entry=traces.get(row.id)?.[0]
  const fn=entry&&cache.get(entry.path)?.functions.get(entry.symbol)
  if(!fn)continue
  const generic=walkOperation({op:{},entry:fn,find,services,nodes,frontier:[]})
  if(generic.row.limits)limits.add('Some paths outside recorded request contexts were partial.')
 }
 // Inventory direct imports of conventional entry scripts even without a
 // recorded page or endpoint. Never assign them to a feature by filename.
 // Prioritize reachable calls, share the same read budget and product filter.
 const modules={selected:0,inspected:0,entries:0}
 for(const path of scope.files||[]){
  if(!executable.test(path)||testCandidate(path))continue
  modules.selected++
  const product=owner(path)
  const local=product==='.'?path:path.slice(product.length+1)
  if(/^(?:src\/)?(?:index|main|app|server|worker)\.[cm]?[jt]sx?$/i.test(local)){
   modules.entries++
   load(path)
  }
  if(cache.get(path))modules.inspected++
 }
 if(Object.keys(skips).length)limits.add('Some scripts were unreadable or exceeded the static analysis budget.')
 for(const fn of nodes.values())fn.calls=fn.calls.filter(c=>nodes.has(c.to))
 if(missing.length)limits.add('Some entry points were not resolved.')
 // A server page and a tested API can call the same service. This is
 // dependency evidence only. Do not assign API tests to a screen.
 const pageDependencies=[]
 for(const [page,ids] of screens){
  const mod=cache.get(page)
  const fn=mod?.functions.get(mod.exports.get('default'))
  if(!fn)continue
  for(const call of fn.calls){
   if(!call.path||call.path===page||!nodes.has(keyOf(call)))continue
   if(pageDependencies.length>=2000){limits.add('Page dependency limit reached.');break}
   pageDependencies.push({from:keyOf(fn),to:keyOf(call),line:call.line,featureIds:[...ids],basis:'page call'})
  }
 }
 const graph={pageDependencies,frontier,modules,diagnostics:{deep:[...targets],attempted:entries.length+missing.length,resolved:entries.length,unique:new Set(entries.map(r=>r.entry)).size,missing,incomplete},language:'JS/TS',mode:'static',sharedOnly,entries,functions:[...nodes.values()],budget:{...read.usage(),modules:cache.size,skips,...bounds,maxModules,maxServiceCallers},
  limits:[...limits],coverage:'Static JS/TS paths, named exports, callbacks, explicit selectors and HTTP calls. Dynamic dispatch, computed values, unrecognized wrappers and runtime behavior need review.'}
 // Keep symbol identity distinct from ownership of the file. The latter is
 // useful only for isolated screens or explicitly unverified suggestions.
 const screensOnly=new Set(screens.keys())
 function assertionTarget(source,symbol){
  if(!observed.has(source)&&!screensOnly.has(source)&&!anchors.has(source))return
  const fn=find(source,symbol)
  if(!fn)return
  const id=keyOf(fn)
  const verified=handlerOwners.get(id)
  const explicit=verified?new Set([...owners.get(id)||[],...verified]):owners.get(id)
  const indirect=inferredOwners.get(id)
  const hints=fn.symbol.length>5&&fn.symbol!=='default'&&fn.symbol===symbol&&anchors.has(source)?symbolHints.get(fn.symbol):undefined
  const fileOwners=screensOnly.has(source)?screens.get(source):undefined
  const ids=explicit||indirect||hints||fileOwners
  if(!ids?.size)return
  const linked=[...pathsBySymbol.get(id)||[]].map(k=>nodes.get(k)).filter(Boolean)
  const codes=new Set([fn,...linked].flatMap(f=>f.rules.map(r=>r.code).filter(Boolean)))
  const specific=focus.get(id)
  const marker=specific?[...specific]:linked.length?linked.map(keyOf):[id,...fn.calls.map(c=>c.symbol)]
  if(verified)for(const item of fn.data)if(item.nested&&!marker.includes(item.entity))marker.push(item.entity)
  return {ids,fn,marker,codes,explicit:!!explicit,inferred:unrecorded&&!!indirect&&!explicit,actions:byAction.get(id),specific:!!specific,indirect:!!indirect&&!explicit,
   shared:ids.size>1||!!indirect||!!specific||fn.calls.length>8||!!hints&&!explicit||methodCount.get(id)>1,
   hash:digest(JSON.stringify([fn,...linked].map(x=>cache.get(x.path)?.hash)))}
 }
 // A browser wait identifies a transport endpoint, never a particular
 // selector on a shared handler. Do not collapse cross-product matches.
 const responseTargets=new Map()
 for(const op of queue){
  const file=fileFor(op)
  if(!file||!op.method||!op.path)continue
  const key=httpKey(file,op.method,op.path)
  responseTargets.set(key,responseTargets.has(key)||op.action?null:op.id)
 }
 const responseTarget=(file,method,path)=>responseTargets.get(httpKey(file,method,path))
 return {graph,consumers,rendered:(parent,child)=>cache.get(parent)?.rendered.get(child),anchors,componentOwners,assertionTarget,responseTarget,resolveSubject:find,hash:path=>cache.get(path)?.hash}
}
