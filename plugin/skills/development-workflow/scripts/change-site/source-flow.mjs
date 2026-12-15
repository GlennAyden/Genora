import {operationEvidence} from './flow-operation.mjs'
import {flowBindings} from './flow-bindings.mjs'
import {createHash} from 'node:crypto'
import {syntaxFlow} from './syntax-flow.mjs'
import {queryAction} from './data-actions.mjs'
import {httpCandidates} from './contract-http.mjs'
import {sourceAllowed} from './source-policy.mjs'
import {executionPaths} from './flow-paths.mjs'

// The compiler, nodes and expressions stay local to the existing syntax pass.
// Do not add compiler objects, JSX text or request bodies to a report/cache.
export function flowFacts(ctx,graph,nodes,observations){
 try{return syntaxFlow(ctx,graph,nodes,observations)}
 catch{return {limits:['Some source relationships could not be inspected.']}}
}

const identity=(...parts)=>'MAP-'+createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0,20)
const list=x=>Array.isArray(x)?x:[]
const pathOf=value=>{
 const path=typeof value==='string'&&value.split('#')[0].replace(/:\d+(?::\d+)?$/,'').replaceAll('\\','/').replace(/^\.\//,'')
 return path&&sourceAllowed(path,'checkpoint')?path:''
}
const label=s=>typeof s==='string'&&s.trim()?s.trim().slice(0,180):''
const at=(path,n)=>path+(Number.isSafeInteger(n)&&n>0?':'+n:'')
const ref=(...args)=>JSON.stringify(args)
const by=(rows,key)=>{
 const map=new Map()
 for(const row of rows){
  const k=key(row)
  if(!map.has(k))map.set(k,[])
  map.get(k).push(row)
 }
 return map
}
const one=xs=>xs?.length===1?xs[0]:undefined
const roleName={'server-component':'Server Component','client-component':'Client Component',component:'Component',
 'server-action':'Server Action',handler:'Handler'}
const confidence=(...rows)=>rows.includes('unmapped')?'unmapped':rows.includes('candidate')?'candidate':
 rows.includes('recorded')?'recorded':'observed'

// Nodes are canonical within this projection. Keep documented links distinct
// from the links resolved in the syntax tree. Never merge by a display label.
export function sourceFlow({model={},scan={},facts={},observations={},extraSteps,owner=()=>'.',paths=true}={}){
 const syntax=scan.syntax||{}
 const limits=new Set([...list(facts.limits),...list(syntax.limits)])
 const nodes=new Map(),edges=new Map(),starts=new Set()
 function add(id,kind,name,confidence,meta={}){
  if(!id||!name)return
  if(nodes.has(id))return id
  if(nodes.size>=3200){limits.add('Node limit reached. Select a smaller product.');return}
  nodes.set(id,{id,kind,label:name,confidence,...meta})
  return id
 }
 function edge(from,to,kind,certainty='observed',tag){
  if(!nodes.has(from)||!nodes.has(to))return
  const id=ref(from,to,kind,tag)
  if(edges.has(id))return
  if(edges.size>=6000){limits.add('Connection limit reached. Narrow the scan scope.');return}
  edges.set(id,{from,to,kind,confidence:certainty,...tag?{label:tag}:{}})
 }
 const symbols=new Map(list(syntax.symbols).map(s=>[s.id,s]))
 const definitions=by([...symbols.values()].filter(s=>!s.declarationOnly&&s.kind!=='module'),s=>ref(s.path,s.name))
 const roles=new Map(list(facts.roles).map(s=>[s.id,s]))
 const entries=by(list(facts.roles).filter(r=>r.entry||r.defaultComponent),r=>symbols.get(r.id)?.path)
 // A recorded screen may point to a named JSX export rather than a page.
 // A file alone cannot disambiguate siblings or establish runtime mounting.
 const namedComponents=by([...roles.values()].filter(r=>
  ['component','client-component','server-component'].includes(r.role)&&symbols.get(r.id)?.exported),
  r=>symbols.get(r.id).path)
 const active=[],visited=new Set()
 const focused=!!model.endpoints?.length
 const selectedFiles=new Set([...list(model.screens),...list(model.components),...list(model.bindings)]
  .map(row=>pathOf(row.source)).filter(Boolean))
 const inScope=id=>!focused||selectedFiles.has(symbols.get(id)?.path)
 if(focused&&scan.operations?.length)limits.add('Showing mapped operations. The full discovery report retains other repository routes.')
 function fn(id){
  const s=symbols.get(id)
  if(!s||s.declarationOnly||s.kind==='module')return
  const role=roles.get(id)?.role
  const kind=role==='server-action'?'action':role==='handler'?'handler':role?'component':'service'
  const type=roleName[role]||'Function'
  const name=s.name.startsWith('<')?type+' · L'+s.line:s.name
  if(!nodes.has(id)&&add(id,kind,name,'observed',{source:at(s.path,s.line),detail:type}))active.push(id)
  return nodes.has(id)?id:undefined
 }
 const sourceOf=row=>pathOf(row.source)
 const inferred=by(list(scan.screens),p=>ref(p.route,owner(sourceOf(p))))
 const screens=new Map(),seenScreens=new Set()
 function screen(s,recorded){
  const path=sourceOf(s)
  const key=ref(s.route,owner(path))
  if(!recorded&&(seenScreens.has(key)||focused&&model.screens?.length))return
  if(recorded)seenScreens.add(key)
  const file=path||sourceOf(one(inferred.get(key))||{})
  const id=add(s.id,'screen',label(s.name)||label(s.route)||s.id,recorded?'recorded':'observed',
   {recordId:s.id,...file?{source:file}:{},...s.route?{detail:label(s.route)}:{}})
  if(!id)return
  screens.set(id,s);starts.add(id)
  if(file)selectedFiles.add(file)
  const entry=one(entries.get(file))
  if(entry)edge(id,fn(entry.id),'render')
  else if(recorded&&path&&!entries.has(file)){
   const named=one(namedComponents.get(file))
   if(named)edge(id,fn(named.id),'render','candidate')
  }
 }
 for(const s of list(model.screens))screen(s,true)
 for(const s of list(scan.screens))screen(s,false)
 const candidates=focused?model.endpoints:list(scan.operations)
 const recordedOps=new Set(list(model.endpoints).map(s=>s.id))
 const methods=by(candidates,e=>ref(sourceOf(e),e.method?.toUpperCase()))
 const operationTargets=new Map()
 const declarations=new Map(list(scan.declarations).map(s=>[s.id,s]))
 const registered=new Map(list(scan.callGraph?.entries).map(s=>[s.id,s]))
 const tables=new Map(),catalog=new Map()
 const nameKey=(path,name)=>ref(owner(path),name.toLowerCase())
 function registerTable(entity,record){
  const name=label(entity.name),file=sourceOf(entity)
  if(!name)return
  const key=nameKey(file,name)
  const id=record?entity.id:identity('table',key,file,entity.line)
  const fields=list(entity.columns).map(c=>label(typeof c==='string'?c:c.name)).filter(Boolean).slice(0,96)
  const rows=catalog.get(key)||[]
  const prior=!record&&one(rows.filter(t=>t.record&&t.file===file&&t.name===name))
  if(prior&&!prior.verified){
   prior.verified=true
   if(fields.length)prior.fields=fields
   prior.line=entity.line
   return
  }
  const row={name,id,file,fields,line:entity.line,record}
  rows.push(row);catalog.set(key,rows);tables.set(id,row)
 }
 for(const row of list(model.entities))registerTable(row,true)
 for(const row of list(scan.database?.entities))registerTable(row,false)
 // SQL migrations and ORM models may describe different physical names.
 // A unique local model can be shown as a candidate for a delegate without
 // merging declarations, confirming storage, or inventing a recorded ID.
 const orm=by(list(scan.database?.declarations).filter(r=>r?.basis==='Prisma model'&&
  sourceOf(r)&&label(r.name)&&/\.prisma$/i.test(sourceOf(r))),r=>nameKey(sourceOf(r),r.name))
 function modelCandidate(key,name){
  if(catalog.has(key))return
  const candidate=one(orm.get(key))
  if(!candidate||candidate.name.charAt(0).toLowerCase()+candidate.name.slice(1)!==name)return
  const columns=list(candidate.columns).map(c=>label(c?.name)).filter(Boolean).slice(0,96)
  return add(identity('unknown-table',key),'table',label(candidate.name),'candidate',{
   detail:candidate.dropHistory?'Prisma model · DROP TABLE history, check applied migrations':'Prisma model',
   source:at(sourceOf(candidate),candidate.line),columns})
 }
 function table(t){
  if(!t)return
  return add(t.id,'table',t.name,t.record?'recorded':'observed',{
   ...(t.file?{source:at(t.file,t.line)}:{}),...(t.record?{recordId:t.id}:{}),columns:t.fields})
 }
 const apiRoutes=[],direct=[]
 const evidence=operationEvidence(scan,facts,{nodes,add,edge,identity,ref,by,one,pathOf,at,tableFor,extraSteps})
 for(const op of candidates){
  const record=recordedOps.has(op.id),file=sourceOf(op),verb=op.method?.toUpperCase()
  const page=one(entries.get(file))
  if(page?.entry&&verb==='GET'){
   const id=add(op.id,'handler',label(op.name)||op.id,'recorded',{recordId:op.id,source:file,detail:'Page operation'})
   if(id){
    operationTargets.set(op.id,id);starts.add(id)
    edge(id,fn(page.id),'render','recorded')
   }
   continue
  }
  const url=typeof op.path==='string'&&/^\/[^?#\s]*$/.test(op.path)?op.path:''
  const id=add(op.id,'api',label(verb&&url?verb+' '+url:op.name)||op.id,record?'recorded':'observed',
   {recordId:op.id,...file?{source:file}:{},detail:op.kind==='api'?'API operation':'Operation'})
  if(!id)continue
  starts.add(id);operationTargets.set(op.id,id)
  if(verb&&url)apiRoutes.push({id,path:url,method:verb,file})
  const trace=registered.get(op.id),decl=declarations.get(op.id)
  const conflict=decl&&decl.status!=='matched'
  const registration=evidence.registration(file,verb,url)
  const loc=trace?.entry?.lastIndexOf('#')
  const target=registration?symbols.get(registration.id):loc>0?
   one(definitions.get(ref(trace.entry.slice(0,loc),trace.entry.slice(loc+1)))):
   one(definitions.get(ref(file,verb)))
  const multi=(methods.get(ref(file,verb))||[]).length>1
  // A wrapper or selector needs the per-operation reachable set. Sharing
  // one handler vertex across selectors would introduce false data paths.
  if(record&&!conflict&&trace&&(multi||!target||trace.entryVia==='middleware'||registration?.confidence==='candidate')&&
    evidence.attach(op,id,trace,registration))continue
  if(target&&!conflict&&!multi&&(!record||trace||registration||roles.get(target.id)?.role==='handler')){
   const handler=fn(target.id)
   edge(id,handler,'handle',registration?.confidence||'observed')
   if(record&&handler&&trace)direct.push({op,id,trace,registration,handler})
  }else if(!op.executionPath?.length){
   const reason=op.source&&!file?'Source outside scan scope':
    decl?.status==='catch-all'?'Catch-all route needs review':multi?'Shared handler':'Handler not mapped'
   const hole=add(identity('handler',id),'unknown',reason,'unmapped')
   edge(id,hole,'handle','unmapped')
  }
 }
 const actions=flowBindings(model,screens,operationTargets,{fn,add,edge,definitions,ref,sourceOf,label,identity,one,ops:candidates})
 for(const id of actions)starts.add(id)
 // Preserve the owner's ordered executionPath. Never use the sequence of
 // unrelated static observations as a substitute for documented order.
 for(const op of list(model.endpoints)){
  const root=operationTargets.get(op.id)
  if(!root)continue
  let previous=root
  for(const [i,step] of list(op.executionPath).entries()){
   const kind=step.kind==='query'?'query':['response','error'].includes(step.kind)?'branch':
    step.kind==='event'?'event':step.kind==='handler'?'handler':'service'
   const row=add(identity('record',op.id,i),kind,label(step.label)||step.kind,'recorded',
    {detail:'Documented · '+step.kind,...pathOf(step.source)?{source:step.source}:{}})
   edge(previous,row,'documented','recorded')
   if(step.entityId)edge(row,table(tables.get(step.entityId)),'storage','recorded')
   if(step.operationId)edge(row,operationTargets.get(step.operationId),'dispatch','recorded')
   previous=row
  }
  const named=new Set(list(op.executionPath).map(s=>s.entityId))
  for(const tid of list(op.entityIds))if(!named.has(tid))edge(root,table(tables.get(tid)),'reference','recorded','Declared')
 }
 const events=by(list(facts.events),e=>e.from)
 const queries=by(list(facts.queries),q=>q.from)
 const branches=by(list(facts.branches),b=>b.from)
 const calls=by(list(syntax.calls),c=>c.from)
 const callbacks=by(list(facts.callbacks),c=>c.from)
 // Keep callbacks only if their body leads to a relevant effect.
 const needed=new Set([...events.keys(),...queries.keys(),...branches.keys(),...list(facts.requests).map(s=>s.from),...calls.keys()])
 for(const cb of [...list(facts.callbacks)].reverse())if(needed.has(cb.to))needed.add(cb.from)
 const requestSites=by(list(facts.requests),r=>r.from)
 const http=by(list(observations.requests),r=>ref(r.path,r.line))
 const positions=by(list(facts.requests),r=>ref(symbols.get(r.from)?.path,r.line))
 const conditionKey=(id,s)=>ref(id,s.line,s.column)
 const conditionMap=new Map(list(facts.conditions).map(c=>[conditionKey(c.from,c),c.conditions]))
 const requestTargets=by(apiRoutes,r=>owner(r.file))
 const branchId=(id,arm)=>identity('condition',id,arm.line,arm.column)
 function link(id,item,to,kind,level='observed'){
  const arm=(item.conditions||conditionMap.get(conditionKey(id,item)))?.at(-1)
  const src=arm&&branchId(id,arm)
  if(src&&nodes.has(src))edge(src,to,kind,confidence(level,'candidate'),arm.arm)
  else edge(id,to,kind,level)
 }
 function queryNode(id,q,file){
  const action=queryAction(q.operation)
  const source=at(file,q.line)
  const title=q.entity+'.'+q.operation
  const node=add(identity('query',id,q.line,q.column),'query',title,q.confidence,
   {source,columns:q.columns,detail:action||'Data access',...action?{action}:{}})
  link(id,q,node,'query',q.confidence)
  tableFor(node,q.entity,file,action,q.confidence)
 }
 function tableFor(node,name,file,action,certainty,entityId){
  if(!node)return
  const key=nameKey(file,name)
  const target=tables.get(entityId)||one(catalog.get(key))
  const candidate=!target&&modelCandidate(key,name)
  const db=target?table(target):candidate||add(identity('unknown-table',key),'unknown',name+' · table unresolved','unmapped')
  const exact=target&&(target.name===name||target.name.charAt(0).toLowerCase()+target.name.slice(1)===name)
  const status=candidate?'candidate':!target?'unmapped':!exact?'candidate':target.record&&!target.verified?'recorded':certainty
  edge(node,db,'storage',status,action||'query')
 }
 let matches=2000000
 function requestNode(id,site,file){
  const k=ref(file,site.line)
  const req=one(http.get(k)),single=one(positions.get(k))
  const routes=requestTargets.get(owner(file))||[]
  if((matches-=routes.length)<0){limits.add('HTTP linking limit reached.');return}
  const hit=req&&single&&one(httpCandidates(routes,req.route,req.method).matched)
  if(hit)link(id,site,hit.id,'request',req.confidence||'observed')
  else{
   const missing=add(identity('missing-request',id,site.line,site.column),'unknown','Request not mapped','unmapped',
    {source:at(file,site.line),detail:'Dynamic, external or ambiguous request'})
   link(id,site,missing,'request','unmapped')
  }
 }
 // Start from actions and real page symbols even on a code-only scan.
 for(const role of roles.values())if((role.entry||role.role==='server-action')&&inScope(role.id)){
  const id=fn(role.id)
  if(id)starts.add(id)
 }
 for(const key of events.keys())if(inScope(key))fn(key)
 for(const key of queries.keys())if(inScope(key))fn(key)
 for(const role of roles.values())if(role.role==='handler'&&inScope(role.id))fn(role.id)
 // Follow actual call sites only. Parent scope and declaration order are
 // not calls, particularly with inline form actions in a page function.
 for(const id of active){
  if(visited.has(id))continue
  visited.add(id)
  const file=symbols.get(id).path
  for(const b of branches.get(id)||[]){
   const node=add(b.outcome==='condition'?branchId(id,b):identity('result',id,b.line,b.column,b.outcome),
    'branch',b.label,'observed',{source:at(file,b.line),outcome:b.outcome,detail:'Static branch'})
   link(id,b,node,'branch')
  }
  for(const e of events.get(id)||[]){
   const node=add(identity('event',id,e.line,e.column),'event',e.element+' · '+e.event,e.confidence,{source:at(file,e.line)})
   link(id,e,node,'event')
   if(node)starts.add(node)
   const target=e.to?fn(e.to):add(identity('unmapped',node),'unknown','Handler not mapped','unmapped')
   edge(node,target,'dispatch',e.confidence)
  }
  for(const call of calls.get(id)||[])link(id,call,fn(call.to),call.kind==='jsx'?'render':'call')
  for(const cb of callbacks.get(id)||[])if(needed.has(cb.to))link(id,cb,fn(cb.to),'callback','candidate')
  for(const q of queries.get(id)||[])queryNode(id,q,file)
  for(const r of requestSites.get(id)||[])requestNode(id,r,file)
 }
 evidence.complete(direct,edges,limits)
 for(const t of tables.values())if(!focused||t.record)table(t)
 for(const id of queries.keys())if(inScope(id)&&!nodes.has(id))limits.add('Some queries lack a function in the selected scope.')
 const result={nodes:[...nodes.values()],edges:[...edges.values()]}
 if(paths)result.paths=executionPaths(nodes,result.edges,starts,limits,confidence)
 result.limits=[...limits]
 return result
}

// The regular scan and the mapped-source Studio build share the same
// inspection. Keep the compiler graph alive only until contracts are read.
export function flowInspection(){
 let context,nodes,observations
 const extraSteps=new Map()
 return {
  extraSteps,
  get context(){return context},
  inspect(ctx,_graph,refs){context=ctx;nodes=refs;ctx.ignoredRequests=new WeakSet()},
  observe(result){observations=result},
  project(input){
   const facts=context?flowFacts(context,input.scan.syntax,nodes,observations):{}
   return sourceFlow({...input,facts,observations,extraSteps})
  }
 }
}
