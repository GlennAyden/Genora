import {scanProject} from './scan-project.mjs'
import {keyOf} from './scan-walk.mjs'

const fileOf=key=>key.slice(0,key.lastIndexOf('#'))
const normalize=value=>value.replaceAll('\\','/').replace(/^\.\//,'')
const unique=rows=>[...new Set(rows)]
const cap=120

// Reuse the code/import graph on demand. No saved mappings, test results,
// approvals or product scope are changed by this read-only projection.
export function codeImpact(root,input,caseInfo,paths,ids=[]){
 const model=input.render(),files=new Set(paths.map(normalize)),selected=new Set(ids)
 const held=[],limits=new Set()
 let trace,remaining=60000
 function observe(path,rows,graph){
  trace=graph
  // Capture the same assertion observations before report truncation.
  // Do not ask the resolver for any extra modules during discovery.
  for(const {source,symbol,basis,line,assertionLine,callLine,action} of rows){
   if(remaining--<=0){limits.add('Static assertion inventory limited to 60000 observations.');break}
   held.push({path,source,symbol,basis,line,assertionLine,callLine,...(action?{action}:{})})
  }
 }
 const scan=scanProject(root,{model,caseInfo,observe})
 const graph=scan.callGraph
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
 for(const entry of graph.entries){
  const hits=entry.reachable.filter(key=>files.has(fileOf(key)))
  const callers=(entry.callers||[]).filter(c=>files.has(c.path))
  const routeFile=entry.entrySource&&files.has(entry.entrySource)
  const guard=entry.methodGuard&&files.has(entry.methodGuard.path)||entry.registration&&files.has(entry.registration.registry)
  if(!hits.length&&!callers.length&&!routeFile&&!guard&&!selected.has(entry.id))continue
  const op=operations.get(entry.id)
  for(const id of scan.relationships.find(r=>r.kind==='endpoint'&&r.id===entry.id)?.featureIds||[])features.add(id)
  targets.add(entry.entry)
  for(const key of hits)targets.add(key)
  impacted.push({id:entry.id,entry:entry.entry,method:op?.method,route:op?.path,via:hits,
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
 const operationIds=new Set(impacted.map(e=>e.id))
 const refs=new Set([...files,...impacted.map(e=>fileOf(e.entry))])
 for(const test of scan.tests){
  for(const row of test.browserResponses||[])if(operationIds.has(row.operationId))add(test.path,{...row,match:'observed response'})
  for(const row of test.sourceChecks||[])if(refs.has(row.source))add(test.path,row)
  for(const row of test.inputDependencies||[])if(files.has(row.source))add(test.path,{...row,basis:'input only'})
  if(test.aggregatesTruncated||test.browserResponsesTruncated||test.sourceChecksTruncated||test.inputsTruncated||test.assertionsTruncated)limits.add('Some test details were capped. Check the source for additional assertions or inputs.')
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
 for(const reason of [...scan.limits,...graph.limits])limits.add(reason)
 if(!related.size)limits.add('No matching static test references found. Other tests may exist.')
 if(!impacted.length)limits.add('No matching operation was resolved from the scanned graph.')
 return {basis:'static',execution:'not run',scope:scan.scope,files:[...files],featureIds:unique(features),
  operations:limit(impacted,'Operations'),functions:limit([...symbols.values()],'Functions'),
  pageDependencies:limit(pages,'Page dependencies'),documents,
  candidateCount:related.size,testCandidates:limit([...related.values()],'Test candidates'),
  coverage:graph.coverage,limits:[...limits]}
}
