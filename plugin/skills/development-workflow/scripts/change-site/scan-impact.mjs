import {traceIncoming} from './code-impact.mjs'
import {scanProject} from './scan-project.mjs'
import {tokenize} from './scan-script.mjs'
import {discoveryReader} from './test-sources.mjs'
import {sourceAllowed} from './source-policy.mjs'
import {keyOf} from './scan-walk.mjs'
import {impactAliases} from './impact-paths.mjs'

const fileOf=key=>key.slice(0,key.lastIndexOf('#'))
const normalize=value=>value.replaceAll('\\','/').replace(/^\.\//,'')
const unique=rows=>[...new Set(rows)]
const cap=120

// The scanner observes fields, not the absence of other fields. Only a
// complete, simple projection can disprove a sibling read of the same entity.
// Recheck just the matching files with the same bounded, policy-aware reader.
function projectionCheck(root,entity,limits){
 const read=discoveryReader(root,{byteLimit:2*1024*1024}),cache=new Map()
 function index(path){
  const byLine=new Map(),body=read(path)
  if(/\.sql$/i.test(path)){
   const lines=body.split(/\r?\n/)
   // One observed SELECT cannot clear a whole script. A CTE, a procedure,
   // a second statement or an uninspected line can still read this column.
   for(const [i,line] of lines.entries()){
    if(/^\s*(?:--.*)?$/.test(line))continue
    if(line.length>4096||byLine.size)return null
    const hit=/^\s*SELECT\s+([\w$]+(?:\s*,\s*[\w$]+)*)\s+FROM\s+([\w$.]+)(?:\s+WHERE\s+([\w$]+)\s*=\s*(?:\?|\$\d+|\d+))?\s*;?\s*$/i.exec(line)
    if(!hit||hit[2]!==entity.name)return null
    byLine.set(i+1,[...hit[1].split(/\s*,\s*/),...(hit[3]?[hit[3]]:[])])
   }
  }else{
   const {words:w,lines,match}=tokenize(body)
   const model=entity.name[0].toLowerCase()+entity.name.slice(1)
   for(let i=4;i<w.length;i++){
    if(w[i-2]!==model||w[i-1]!=='.'||w[i+1]!=='(')continue
    const line=lines[i]
    if(byLine.has(line)){byLine.set(line,null);continue}
    byLine.set(line,null)
    if(!/^(?:findMany|findUnique|findFirst|findOne)$/.test(w[i])||!/^(?:db|prisma|database|tx)$/.test(w[i-4]))continue
    if(w.slice(i+1,i+6).join('')!=='({select:{')continue
    const end=match.get(i+5)
    if(!end||end-i>512||match.get(i+1)-end>3||!/^,?}\)$/.test(w.slice(end+1,match.get(i+1)+1).join('')))continue
    const names=[]
    let j=i+6
    while(j<end&&w[j+1]===':'&&w[j+2]==='true'){
     names.push(w[j])
     j+=3
     if(w[j]!==',')break
     j++
    }
    if(j===end&&names.length)byLine.set(line,names)
   }
  }
  return byLine
 }
 return q=>{
  if(q.action!=='read'||q.confidence!=='observed'||!q.path||!q.line||!q.columns.length)return false
  if(!cache.has(q.path)){
   try{cache.set(q.path,index(q.path))}
   catch{cache.set(q.path,null);limits.add('Some query projections could not be rechecked.')}
  }
  const fields=cache.get(q.path)?.get(q.line)
  return !!fields&&fields.length===q.columns.length&&fields.every(f=>q.columns.includes(f))
 }
}

function columnScope(root,scan,model,id,column,selected,limits){
 const entity=model.entities?.find(x=>x.id===id)
 if(!entity||!/^[A-Za-z_][\w$]{0,95}$/.test(column))throw Error('Use one recorded entity ID and a column identifier.')
 const operations=new Set((model.endpoints||[]).map(e=>e.id))
 const consumers=new Set((model.endpoints||[]).filter(e=>e.entityIds?.includes(id)||e.executionPath?.some(q=>q.entityId===id)).map(e=>e.id))
 const check=projectionCheck(root,entity,limits),queries=[],others=[]
 const keep=new Set(),exclude=new Set(),observed=new Set()
 const uncertain=new Set((scan.backend?.operations||[]).filter(o=>o.limits.length).map(o=>o.id))
 for(const q of scan.contracts.storage){
  if(q.entityId!==id)continue
  const op=q.operationId
  if(op&&operations.has(op))consumers.add(op)
  if(q.columns.includes(column)){
   queries.push({...q,match:'column'})
   if(op&&q.confidence==='observed'&&operations.has(op))observed.add(op)
  }else if(/\.sql$/i.test(q.path)&&q.columns.some(c=>c.toLowerCase()===column.toLowerCase())){
   // SQL dialects fold unquoted identifiers differently. Keep the consumer
   // without claiming that a case-sensitive field match was proved.
   queries.push({...q,match:'unconfirmed'})
   limits.add('SQL identifier case differs. Confirm the database naming rules.')
  }else if(op&&(!uncertain.has(op)||/\.sql$/i.test(q.path))&&check(q)){
   others.push({...q,match:'other projection'})
   exclude.add(op)
   continue
  }else queries.push({...q,match:'unconfirmed'})
  if(op)keep.add(op)
 }
 // Unresolved, uninspected and mixed consumers stay in scope. A missing
 // target column or a truncated inventory can never clear a test obligation.
 const partial=scan.contracts.limits.some(msg=>/storag.*limit|database discovery reached|path budget|prisma model names|multiple products/i.test(msg))
 const narrow=observed.size&&entity.columns?.some(c=>c.name===column)&&!partial&&consumers.size<=2000
 const chosen=[...consumers].filter(op=>!narrow||!exclude.has(op)||keep.has(op))
 for(const op of [...chosen,...keep])selected.add(op)
 if(chosen.some(op=>!observed.has(op)))limits.add('Unconfirmed entity consumers remain in scope.')
 if(!narrow||chosen.length===consumers.size)limits.add('Complete column isolation unavailable. Review all mapped entity consumers.')
 return {entityId:id,column,queries,otherProjections:others,
  ...(chosen.length<consumers.size?{selectedOperations:chosen}:{})}
}

// Follow the resolved callee back to its actual callers. Symbols with the
// same spelling in a sibling file or scope cannot create an import edge.
function symbolImpact(syntax,files,targets,limits){
 const byId=new Map(),reverse=new Map(),names=new Map(),affected=new Map()
 const key=s=>s.path+'#'+s.name
 for(const s of syntax.symbols){
  byId.set(s.id,s)
  const k=key(s)
  if(!s.declarationOnly)names.set(k,names.has(k)?null:s)
 }
 for(const c of syntax.calls){
  if(!reverse.has(c.to))reverse.set(c.to,[])
  reverse.get(c.to).push(c)
 }
 // Traverse file changes first. A selected endpoint (including an HTTP
 // hint) is also a useful seed for regression tests, but never proof that
 // the changed file calls it or that the handler calls the changed file.
 const callers=new Set(),queue=[]
 function include(s,distance,origin,via){
  if(!s||affected.has(s.id))return
  const {id,path,name,kind,line}=s
  const row={id,path,name,kind,line,distance,origin,...(via?{via:via.to,callLine:via.line}:{})}
  affected.set(id,row)
  queue.push(row)
 }
 function trace(origin){
  traceIncoming(queue,reverse,(row,edge)=>include(byId.get(edge.from),row.distance+1,origin,edge))
  queue.length=0
 }
 for(const s of syntax.symbols)if(files.has(s.path))include(s,0,'file')
 trace('file')
 for(const target of targets)include(names.get(target),0,'selection')
 trace('selection')
 for(const s of affected.values())if(['arrow','function'].includes(s.kind)&&names.get(key(s))?.id===s.id){
  targets.add(key(s))
  if(s.origin==='file'&&s.distance>0)callers.add(key(s))
 }
 if(syntax.unresolved?.length)limits.add('Dynamic or unresolved calls can have additional consumers.')
 return {reached:[...affected.values()],syntaxTargets:callers}
}

// Reuse the code/import graph on demand. No saved mappings, test results,
// approvals or product scope are changed by this read-only projection.
export function codeImpact(root,input,caseInfo,paths,ids=[],{column,products,scopeManifest,inventory}={}){
 const model=input.render(),files=new Set(paths.map(normalize)),selected=new Set(ids)
 const held=[],limits=new Set(),directImports=new Map()
 let trace,remaining=60000,edges=50000
 function observe(path,rows,graph,imports){
  trace=graph
  // Only already-resolved, selected inventory paths, never raw specifiers.
  for(const {path:source} of imports||[]){
   if(edges--<=0){limits.add('Direct test import inventory limited to 50000 edges.');break}
   if(source===path||!sourceAllowed(source,'checkpoint'))continue
   if(!directImports.has(path))directImports.set(path,new Set())
   directImports.get(path).add(source)
  }
  // Capture the same assertion observations before report truncation.
  // Do not ask the resolver for any extra modules during discovery.
  for(const {source,symbol,basis,line,assertionLine,callLine,action} of rows){
   if(remaining--<=0){limits.add('Static assertion inventory limited to 60000 observations.');break}
   held.push({path,source,symbol,basis,line,assertionLine,callLine,...(action?{action}:{})})
  }
 }
 let pathMappings
 const onInventory=inventory&&files.size?selectedFiles=>{
  pathMappings=impactAliases(root,inventory,files,selectedFiles,limits)
 }:undefined
 const scan=scanProject(root,{model,caseInfo,observe,products,scopeManifest,onInventory,recordedInventory:inventory})
 const graph=scan.callGraph
 const notes=new Set(scan.contracts.limits)
 const lineage=column?columnScope(root,scan,model,ids[0],column,selected,notes):{}
 if(!column)for(const q of scan.contracts.storage)if(q.operationId&&(selected.has(q.entityId)||files.has(q.path)))selected.add(q.operationId)
 const possibleHTTP=new Set()
 for(const row of scan.contracts.http)if(files.has(row.path)){
  if(row.confidence==='candidate')possibleHTTP.add(row.operationId)
  else selected.add(row.operationId)
 }
 const operations=new Map([...(model.endpoints||[]),...scan.operations].map(e=>[e.id,e]))
 const features=new Set(),impacted=[],symbols=new Map(),targets=new Set(),related=new Map()
 for(const feature of scan.features){
  if(selected.has(feature.id)){
   for(const id of feature.endpointIds)selected.add(id)
   for(const source of feature.sources)files.add(source)
  }
  if(feature.sources.some(p=>files.has(p)))features.add(feature.id)
 }
 for(const screen of [...(model.screens||[]),...scan.screens])if(selected.has(screen.id)&&screen.source)files.add(normalize(screen.source))
 for(const id of possibleHTTP){
  if(selected.has(id))possibleHTTP.delete(id)
  else selected.add(id)
 }
 const shared=new Set(),seen=new Set()
 for(const entry of graph.entries){
  if(selected.has(entry.id))targets.add(entry.entry)
  if(seen.has(entry.entry))shared.add(entry.entry)
  seen.add(entry.entry)
 }
 const {reached,syntaxTargets}=symbolImpact(scan.syntax,files,targets,notes)
 for(const entry of graph.entries){
  const hits=entry.reachable.filter(key=>files.has(fileOf(key)))
  const callers=(entry.callers||[]).filter(c=>files.has(c.path))
  const routeFile=entry.entrySource&&files.has(entry.entrySource)
  const guard=entry.methodGuard&&files.has(entry.methodGuard.path)||entry.registration&&files.has(entry.registration.registry)
  const viaSyntax=files.size&&syntaxTargets.has(entry.entry)&&!shared.has(entry.entry)&&!entry.filtered&&!entry.excluded?.length
  if(!hits.length&&!callers.length&&!routeFile&&!guard&&!selected.has(entry.id)&&!viaSyntax)continue
  const op=operations.get(entry.id)
  for(const id of scan.relationships.find(r=>r.kind==='endpoint'&&r.id===entry.id)?.featureIds||[])features.add(id)
  targets.add(entry.entry)
  for(const key of hits)targets.add(key)
  impacted.push({id:entry.id,entry:entry.entry,method:op?.method,route:op?.path,via:hits,...(viaSyntax&&!hits.length?{syntaxVia:entry.entry}:{}),
   ...(possibleHTTP.has(entry.id)&&!hits.length&&!viaSyntax&&!routeFile&&!guard?{confidence:'candidate'}:{}),
   ...(entry.entrySource?{entrySource:entry.entrySource,methodGuard:entry.methodGuard,...(entry.registration?{registration:entry.registration}:{})}:{}),callers:entry.callers,limits:entry.limits})
 }
 for(const fn of graph.functions)if(files.has(fn.path)||targets.has(keyOf(fn))){
  targets.add(keyOf(fn))
  symbols.set(keyOf(fn),{source:fn.path,symbol:fn.symbol,line:fn.line,data:fn.data})
 }
 const pages=graph.pageDependencies.filter(e=>files.has(fileOf(e.from))||files.has(fileOf(e.to)))
 for(const page of pages)for(const id of page.featureIds||[])features.add(id)
 const add=(path,row)=>{
  if(!related.has(path))related.set(path,{path,observations:0,reasons:[]})
  const item=related.get(path)
  item.observations++
  if(item.reasons.length<24)item.reasons.push(row)
  else item.truncated=true
 }
 // A collective assertion cannot be attributed to any one invocation.
 for(const test of scan.tests)for(const row of test.aggregateChecks||[])held.push({path:test.path,...row})
 const resolved=new Map()
 const names=new Set([...targets].map(key=>key.slice(key.lastIndexOf('#')+1)))
 for(const {path,...row} of held){
  const key=row.source+'#'+row.symbol
  if(files.has(row.source))add(path,{...row,match:'changed file'})
  else if(targets.has(key))add(path,{...row,match:'affected entry point'})
  else if(names.has(row.symbol)&&trace?.resolveSubject){
   if(!resolved.has(key)){
    const fn=trace.resolveSubject(row.source,row.symbol)
    resolved.set(key,fn&&keyOf(fn))
   }
   if(targets.has(resolved.get(key)))add(path,{...row,match:files.has(fileOf(resolved.get(key)))?'re-export of changed file':'affected entry point',resolved:resolved.get(key)})
  }
 }
 const operationIds=new Set([...impacted.map(e=>e.id),...[...selected].filter(id=>operations.has(id))])
 const clients=scan.contracts.http.filter(c=>c.role==='client'&&operationIds.has(c.operationId))
 const queries=lineage.queries||scan.contracts.storage.filter(q=>operationIds.has(q.operationId)||files.has(q.path)||selected.has(q.entityId))
 const refs=new Set([...files,...impacted.map(e=>fileOf(e.entry)),...clients.map(c=>c.path),...queries.map(q=>q.path).filter(Boolean)])
 const suites=new Set(scan.tests.map(t=>t.path))
 for(const s of reached)if(s.distance&&suites.has(s.path)&&!related.has(s.path))
  add(s.path,{basis:'static call',match:'resolved caller',symbolId:s.id,via:s.via,line:s.callLine})
 for(const test of scan.tests){
  for(const row of test.browserResponses||[])if(operationIds.has(row.operationId))add(test.path,{...row,match:'observed response'})
  for(const row of test.sourceChecks||[])if(refs.has(row.source))add(test.path,row)
  for(const row of test.inputDependencies||[])if(files.has(row.source))add(test.path,{...row,basis:'input only'})
  if(test.aggregatesTruncated||test.browserResponsesTruncated||test.sourceChecksTruncated||test.inputsTruncated||test.assertionsTruncated)limits.add('Some test details were capped. Check the source for additional assertions or inputs.')
 }
 // A direct dependency is a weak rerun hint. Never substitute a whole
 // route file for a selected operation, or dilute stronger evidence.
 for(const [path,sources] of directImports){
  if(!suites.has(path)||related.has(path))continue
  for(const source of sources)if(files.has(source))
   add(path,{basis:'import only',match:'direct import',source})
 }
 const documents=[]
 for(const path of related.keys())refs.add(path)
 for(const op of impacted)if(op.route?.startsWith('/'))refs.add(op.route)
 for(const {path,file} of input.manifest.rows){
  const text=input.inputs.get(file)
  if(!text)continue
  let line=0
  for(const row of text.split(/\r?\n/)){
   line++
   // Only exact project paths or route tokens. Do not copy Markdown text.
   for(const hit of row.matchAll(/(?:^|[\s\x60"'(>])((?:\.\/)?[\w./@[\]{}$-]+)(?=$|[\s\x60"'),:;|#?])/g)){
    const ref=normalize(hit[1])
    if(!refs.has(ref))continue
    if(documents.length<cap)documents.push({path,line,ref})
    else limits.add('Document references truncated.')
   }
  }
 }
 const limit=(items,label)=>{
  if(items.length>cap)limits.add(label+' truncated.')
  return items.slice(0,cap)
 }
 const affected=new Set([...selected,...features,...operationIds,...queries.map(q=>q.entityId).filter(Boolean)])
 for(const s of model.screens||[])if(s.source&&refs.has(normalize(s.source.split('#')[0])))affected.add(s.id)
 const findings=scan.contracts.findings.filter(f=>f.ids.some(id=>affected.has(id))&&
  !(column&&f.field&&f.code.startsWith('storage-')&&f.field!==column))
 const lineageRows=(rows,label)=>{
  if(rows.length>cap)notes.add(label+' truncated. Review details in the source.')
  return rows.slice(0,cap)
 }
 lineage.queries=lineageRows(queries,'Queries')
 if(lineage.otherProjections)lineage.otherProjections=lineageRows(lineage.otherProjections,'Other projections')
 lineage.clients=lineageRows(clients,'Clients')
 lineage.symbols=lineageRows(reached,'Symbols')
 lineage.limits=[...notes]
 for(const reason of [...scan.limits,...graph.limits,...notes])limits.add(reason)
 if(!related.size)limits.add('No matching static test references found. Other tests may exist.')
 if(!impacted.length)limits.add('No matching operation was resolved from the scanned graph.')
 const selectedRoots=scan.products.boundaries.filter(b=>b.included).map(b=>b.root)
 return {basis:'static',execution:'not run',scope:scan.scope,discoveryScope:{...scan.discoveryScope,selectedRoots},files:[...files],featureIds:unique(features),
  ...(pathMappings?.length?{pathMappings}:{}),
  operations:limit(impacted,'Operations'),functions:limit([...symbols.values()],'Functions'),
  pageDependencies:limit(pages,'Page dependencies'),documents,
  candidateCount:related.size,testCandidates:limit([...related.values()],'Test candidates'),
  coverage:graph.coverage,lineage,contractFindings:findings,limits:[...limits]}
}
