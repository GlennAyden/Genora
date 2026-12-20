import {sameIdentity} from './file-identity.mjs'
import {readScopeManifest} from './scope-audit.mjs'
import {closeSync,constants,fstatSync,lstatSync,openSync,readSync,realpathSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import {strictJSON} from './strict-json.mjs'

const maxBytes=32*1024*1024,maxDetails=250,maxSteps=200000
// Bound the extra index separately from edge details. Each row retains one
// bounded ID and fixed counters, never a request value or a list of calls.
const maxOperations=4096
const rows=v=>Array.isArray(v)?v:[]
const valid=v=>typeof v==='string'&&v.length>0&&v.length<=1152&&!/[\u0000-\u001f]/.test(v)
const key=JSON.stringify
const ordered=map=>[...map.keys()].sort()
const sameFile=(a,b)=>b.isFile()&&b.nlink===1n&&sameIdentity(a,b)&&a.size===b.size&&a.mtimeNs===b.mtimeNs

// A full content import includes evidence for the entire project. Read this
// explicit input with a separate budget from the per-module discovery budget.
export const traceOptions={'scope-manifest':{type:'string'},deep:{type:'string',multiple:true},compare:{type:'string'},'compare-operation':{type:'string'}}
function checkFocus(id){
 if(id!==undefined&&(!valid(id)||!id.trim()))throw Error('Use a non-empty operation ID for --compare-operation.')
}
export function traceInput(options){
 const compareOperation=options['compare-operation']
 checkFocus(compareOperation)
 if(compareOperation!==undefined&&options.compare===undefined)throw Error('--compare-operation requires --compare.')
 return {previous:readPreviousScan(options.compare),deep:options.deep,compareOperation,
  ...(options['scope-manifest']!==undefined?{scopeManifest:readScopeManifest(options['scope-manifest'])}:{})}
}
export function readPreviousScan(path){
 if(path===undefined)return
 let fd,parsed
 try{
  if(!path?.trim()||/^[\\/]{2}/.test(path))throw Error()
  const file=resolve(path),stat=lstatSync(file,{bigint:true})
  if(!stat.isFile()||stat.nlink!==1n||stat.size>maxBytes||realpathSync.native(file)!==file)throw Error()
  fd=openSync(file,constants.O_RDONLY|(constants.O_NOFOLLOW||0)|(constants.O_NONBLOCK||0))
  const verify=()=>{if(!sameFile(stat,fstatSync(fd,{bigint:true})))throw Error()}
  verify()
  const buffer=Buffer.alloc(Number(stat.size))
  for(let offset=0;offset<buffer.length;){
   const n=readSync(fd,buffer,offset,buffer.length-offset,offset)
   if(!n)throw Error()
   offset+=n
  }
  verify()
  parsed=strictJSON(new TextDecoder('utf-8',{fatal:true}).decode(buffer))
 }catch{throw Error('Use a local UTF-8 Genora scan or content import up to 32 MiB with unique JSON keys and no links.')}
 finally{if(fd!==undefined)closeSync(fd)}
 const scan=parsed?.importPlan?.scan??parsed
 if(!scan||(!scan.callGraph&&!Array.isArray(scan.screens)&&!Array.isArray(scan.tests)&&!Array.isArray(scan.endpoints)))
  throw Error('Expected Genora scan output or content import with importPlan.scan.')
 if(parsed!==scan&&valid(parsed.project)){
  if(scan.projectId&&scan.projectId!==parsed.project)throw Error('Conflicting project identifiers in scan.')
  scan.projectId=parsed.project
 }
 return scan
}

const roots=s=>Array.isArray(s.products?.boundaries)?
 s.products.boundaries.filter(b=>b?.included).map(b=>b.root).filter(valid).sort():null
const hasGraph=s=>Array.isArray(s?.callGraph?.entries)&&Array.isArray(s.callGraph.functions)
const limited=s=>!!(s.routeBudget?.partial||s.routeBudget?.parseFailures||s.routeBudget?.unreadable||
 s.routeBudget?.exhausted||s.routeBudget?.oversized)

// The function graph is shared by all operations. Replay each entry within
// its own traversal and remove pruned call sites BEFORE discarding line data.
function graphOf(s){
 const g=s.callGraph,edges=new Map(),partial=new Set(),nodes=new Map(),frontier=new Set()
 let incomplete=limited(s),steps=0
 for(const row of rows(g.diagnostics?.missing))partial.add(row?.id??row)
 for(const row of rows(g.diagnostics?.incomplete))partial.add(row?.id??row)
 for(const row of rows(g.frontier)){
  if(valid(row?.operationId))partial.add(row.operationId)
  else frontier.add(row?.from)
 }
 for(const fn of g.functions){
  if(!valid(fn?.path)||!valid(fn.symbol)||!Array.isArray(fn.calls)){incomplete=true;continue}
  const id=fn.path+'#'+fn.symbol
  if(nodes.has(id))incomplete=true
  nodes.set(id,fn)
 }
 const seen=new Set(),contexts=new Map()
 for(const op of g.entries){
  if(!valid(op?.id)||!valid(op.entry)){incomplete=true;continue}
  if(seen.has(op.id)||op.limits?.length||op.action&&!op.reachable)partial.add(op.id)
  seen.add(op.id)
  contexts.set(op.id,key([op.action||op.request?.action||null,Object.entries(op.request||{}).filter(([k])=>k!=='action').sort()]))
  const allowed=Array.isArray(op.reachable)?new Set([op.entry,...op.reachable]):null
  const excluded=new Set(rows(op.excluded).map(c=>key([c?.from,c?.to,c?.line])))
  const todo=new Set([op.entry])
  for(const from of todo){
   const fn=nodes.get(from)
   if(!fn||fn.incomplete||frontier.has(from))partial.add(op.id)
   for(const call of fn?.calls||[]){
    if(++steps>maxSteps){incomplete=true;break}
    const to=call?.to
    if(!valid(to)){partial.add(op.id);continue}
    if(allowed&&!allowed.has(to)||excluded.has(key([from,to,call.line])))continue
    if(!nodes.has(to)){partial.add(op.id);continue}
    todo.add(to)
    edges.set(key([op.id,from,to]),{operationId:op.id,from,to})
   }
   if(steps>maxSteps)break
  }
  if(steps>maxSteps)break
 }
 // Older snapshots may report a global limit without naming the affected entry.
 if(!partial.size&&(g.limits?.length||g.frontier?.length||Object.values(g.budget?.skips||{}).some(Boolean)))incomplete=true
 return {edges,partial,contexts,incomplete,entries:seen.size,functions:nodes.size}
}

// Keep a multiset of assertion subjects. Moving a line or changing an
// evidence hash is harmless. Losing one of two equal checks is observable.
function assertions(test){
 const hits=new Map()
 for(const a of rows(test.assertions)){
  if(!valid(a?.source)||!valid(a.symbol))continue
  const status=Number.isInteger(a.status)&&a.status>=100&&a.status<=599?a.status:undefined
  const id=key([a.source,a.symbol,valid(a.action)?a.action:null,valid(a.matcher)?a.matcher:null,...(status?[status]:[]),
   ...[a.fields,a.inputs,a.codes].map(v=>rows(v).filter(valid).sort())])
  const hit=hits.get(id)||{source:a.source,symbol:a.symbol,status,count:0,locations:[]}
  // Locations are evidence for inspection, never part of the match key.
  if(hit.locations.length<128){
   const location={}
   for(const name of ['line','callLine','helperLine','assertionLine'])if(Number.isSafeInteger(a[name])&&a[name]>0)location[name]=a[name]
   if(['asserted call','asserted dependency','asserted render'].includes(a.basis))location.basis=a.basis
   if(Object.keys(location).length)hit.locations.push(location)
  }
  hit.count++
  hits.set(id,hit)
 }
 return hits
}
// A smaller group need not have lost every previous location. Match
// occurrences before slicing; only identical source permits line-level claims.
function previousLocations(old,fresh,sameSource,partial){
 const place=l=>key([l.line,l.callLine,l.helperLine,l.assertionLine])
 const retained=new Map()
 for(const l of fresh?.locations||[])if(l.assertionLine){
  const id=place(l)
  retained.set(id,(retained.get(id)||0)+1)
 }
 const comparable=sameSource&&!partial&&(!fresh||fresh.locations.length===fresh.count)
 const list=old.locations.map(l=>{
  const id=place(l),n=retained.get(id)||0
  if(n)retained.set(id,n-1)
  const state=n?(sameSource?'retained':'same coordinates'):comparable&&l.assertionLine?'no longer linked':'previous'
  return {...l,state}
 })
 // Prefer displaced links when the group exceeds the visible limit.
 const rank=l=>l.state==='no longer linked'?0:l.state==='previous'?1:2
 if(list.length>8)list.sort((a,b)=>rank(a)-rank(b))
 return list.slice(0,8)
}
const featureIds=test=>new Set([...rows(test.featureIds),...rows(test.candidateIds),...rows(test.confirmedFeatureIds),
 ...rows(test.proposals).map(p=>p?.featureId)].filter(valid))
const established=t=>new Set([...rows(t.confirmedFeatureIds),...(t.basis==='recorded'?rows(t.featureIds):[])].filter(valid))
function testsOf(s){
 const files=new Map(),partial=new Set()
 for(const d of rows(s.dependencies?.diagnostics))if(d?.status!=='resolved'&&valid(d?.from))partial.add(d.from)
 for(const test of rows(s.tests)){
  if(!valid(test?.path))continue
  if(files.has(test.path)||test.assertionLimit||test.assertionsTruncated||test.signal==='unknown'&&!test.signals)partial.add(test.path)
  files.set(test.path,test)
 }
 for(const id of partial)if(!files.has(id))partial.delete(id)
 return {files,partial,assertionVersion:s.testBudget?.assertionVersion,incomplete:!Array.isArray(s.tests)||!!s.testBudget?.filesSkipped||!!s.dependencies?.truncated}
}

function testChanges(before,after,write,changes,added){
 const differentVersion=before.assertionVersion!==after.assertionVersion
 let remaining=4096
 const matched=t=>new Set(rows(t.declarations).filter(c=>c?.status==='matched'&&valid(c.id)).map(c=>c.id))
 for(const path of [...new Set([...before.files.keys(),...after.files.keys()])].sort()){
  const test=before.files.get(path),next=after.files.get(path)
  const old=assertions(test||{}),fresh=assertions(next||{})
  if(next&&(test||!before.incomplete)){
   // Additions are observations, not new passing tests. Count multiplicity
   // before limiting the per-file display, even when the old matcher differs.
   let links=0
   for(const [id,hit] of fresh)links+=Math.max(0,hit.count-(old.get(id)?.count||0))
   const prior=test?test.signals?.assertions:0,current=next.signals?.assertions
   const signals=Number.isSafeInteger(prior)&&prior>=0&&Number.isSafeInteger(current)?Math.max(0,current-prior):0
   if(links||signals)added({path,links,signals,partial:before.partial.has(path)||after.partial.has(path)})
  }
  if(!test)continue
  const possible=before.partial.has(path)||after.partial.has(path)||!next&&after.incomplete
  const lost=(kind,detail={},unclear=false)=>write('lostTestEvidence',{path,kind,...detail},possible||unclear)
  const links=featureIds(test),current=featureIds(next||{})
  const priorOwners=established(test),owners=established(next||{})
  const known=matched(test),total=test.signals?.assertions,now=next?.signals?.assertions
  if(!next&&(priorOwners.size||known.size||total||test.assertions?.length||test.caseIds?.length)){
   lost('file')
   continue
  }
  // Older scans can repeat a pending suggestion in featureIds, candidateIds
  // and proposals. Only recorded or explicitly confirmed pairs establish ownership.
  for(const featureId of [...links].sort()){
   if(priorOwners.has(featureId)){
    if(!current.has(featureId))lost('feature link',{featureId})
    else if(!owners.has(featureId))lost('unconfirmed feature link',{featureId})
   }else if(!current.has(featureId))write('droppedSuggestions',{path,featureId},possible)
  }
  if(!next)continue
  const declarations=matched(next),cases=new Set(rows(next.caseIds))
  for(const caseId of [...known].sort())if(!declarations.has(caseId))lost('declaration',{caseId})
  for(const caseId of [...new Set(rows(test.caseIds).filter(valid))].sort()){
   if(!cases.has(caseId)&&!known.has(caseId))lost('case link',{caseId})
  }
  // A parser change can remove a spurious setup → assertion link without
  // removing the assertion. Do not infer a stable source from equal counts.
  const sameSource=typeof test.sourceHash==='string'&&/^[a-f0-9]{64}$/.test(test.sourceHash)&&test.sourceHash===next.sourceHash
  const reclassified=differentVersion||sameSource
  const details=[]
  let detail=0,groups=0
  for(const id of ordered(old)){
   const {source,symbol,status,count}=old.get(id)
   const delta=count-(fresh.get(id)?.count||0)
   if(delta>0){
    detail+=delta
    const groupId=createHash('sha256').update(key([path,id])).digest('hex').slice(0,24)
    const visible=previousLocations(old.get(id),fresh.get(id),sameSource,possible)
    const item={source,symbol,groupId,count:delta,...(status?{status}:{}),...(visible.length?{previousLocations:visible}:{}),
     ...(visible.length<count?{locationsTruncated:true}:{})}
    if(reclassified){
     groups++
     if(remaining>0){details.push(item);remaining--}
    }else lost('assertion',item,!next.relevance&&!Array.isArray(next.assertions)&&now!==0&&next.signal!=='empty')
   }
  }
  if(groups)changes({path,groups,links:detail,sameSource,differentVersion,partial:possible,details,detailsTruncated:details.length<groups,
   ...(Number.isSafeInteger(total)?{previousAssertions:total}:{}),
   ...(Number.isSafeInteger(now)?{currentAssertions:now}:{})})
  if(Number.isSafeInteger(total)&&total>0){
   const delta=total-(now??0)-(reclassified?0:detail)
   if(delta>0)lost('assertion count',{count:delta},now==null&&next.signal!=='empty')
  }
 }
}

export function compareScans(previous,current,{compareOperation}={}){
 checkFocus(compareOperation)
 const focused=compareOperation!==undefined
 const counts={addedEdges:0,removedEdges:0,lostTestEvidence:0,assertionChanges:0,addedAssertionLinks:0,addedAssertions:0,droppedSuggestions:0,uncertain:0}
 const result={status:'unavailable',reasons:[],coverage:{},addedEdges:[],removedEdges:[],lostTestEvidence:[],assertionChanges:[],addedTestEvidence:[],droppedSuggestions:[],uncertain:[],counts,truncated:false,
  operations:[],operationsTruncated:false,...(focused?{compareOperation}:{})}
 const stop=(reason,status='unavailable')=>{result.status=status;result.reasons.push(reason);return result}
 if(!hasGraph(previous)||!hasGraph(current))return stop('Both snapshots require a call graph. No loss inferred.')
 if(previous.projectId&&current.projectId&&previous.projectId!==current.projectId)return stop('Different projects.','incompatible')
 if(previous.scope!==current.scope||key(roots(previous))!==key(roots(current)))
  return stop('Different scan scopes or selected product roots.','incompatible')
 if(!previous.projectId||!current.projectId)result.reasons.push('Project identity unavailable. Confirm both snapshots refer to the same project.')
 let incomplete=false
 function project(scan,side){
  const graph=graphOf(scan),tests=testsOf(scan)
  result.coverage[side]={entries:graph.entries,functions:graph.functions,edges:graph.edges.size,tests:tests.files.size,
   incompleteOperations:graph.partial.size,incompleteTestFiles:tests.partial.size}
  if(graph.incomplete||(focused?graph.partial.has(compareOperation):graph.partial.size)){
   incomplete=true
   result.reasons.push(side+': partial traversal, unresolved entries or scan limits.')
  }
  if(!focused&&(tests.incomplete||tests.partial.size)){
   incomplete=true
   result.reasons.push(side+': test files or assertion details incomplete.')
  }
  return {graph,tests}
 }
 const before=project(previous,'previous'),after=project(current,'current')
 // Keep coverage for both full scans. A focused comparison is limited to
 // changes in the selected operation, even when only one snapshot has it.
 if(focused&&![before.graph,after.graph].some(g=>g.contexts.has(compareOperation)||g.partial.has(compareOperation))&&
  ![previous,current].some(s=>s.callGraph.entries.some(op=>op?.id===compareOperation)))
  throw Error('Unknown --compare-operation ID. Select an operation from either scan.')
 function write(change,row,unclear,reason='Incomplete evidence for this comparison.'){
  const section=unclear?'uncertain':change
  counts[section]++
  if(result[section].length>=maxDetails){result.truncated=true;return}
  result[section].push(unclear?{change,...row,reason}:row)
 }
 const operations=new Map()
 for(const [change,a,b] of [['removedEdges',before.graph,after.graph],['addedEdges',after.graph,before.graph]]){
  for(const id of ordered(a.edges)){
   if(b.edges.has(id))continue
   const edge=a.edges.get(id),{operationId}=edge
   if(focused&&operationId!==compareOperation)continue
   const contextChanged=b.contexts.has(operationId)&&a.contexts.get(operationId)!==b.contexts.get(operationId)
   const partial=a.incomplete||b.incomplete||a.partial.has(operationId)||b.partial.has(operationId)
   const unclear=contextChanged||partial,added=change==='addedEdges'
   // Aggregate first, even after the detail budget is used up.
   if(!operations.has(operationId)){
    if(operations.size>=maxOperations)result.operationsTruncated=result.truncated=true
    else operations.set(operationId,{operationId,added:0,removed:0,uncertainAdded:0,uncertainRemoved:0,contextChanged,partial})
   }
   const summary=operations.get(operationId)
   if(summary){
    const field=unclear?(added?'uncertainAdded':'uncertainRemoved'):(added?'added':'removed')
    summary[field]++
   }
   const reason=contextChanged?(partial?'Request selector changed and operation traversal was incomplete.':'Request selector changed between scans.'):
    'Incomplete operation traversal or scan limits.'
   write(change,edge,unclear,reason)
  }
 }
 result.operations=ordered(operations).map(id=>operations.get(id))
 if(!focused)testChanges(before.tests,after.tests,write,row=>{
  counts.assertionChanges+=row.groups
  if(row.detailsTruncated)result.truncated=true
  if(result.assertionChanges.length<maxOperations)result.assertionChanges.push(row)
  else result.truncated=true
 },row=>{
  counts.addedAssertionLinks+=row.links
  counts.addedAssertions+=row.signals
  if(result.addedTestEvidence.length<maxOperations)result.addedTestEvidence.push(row)
  else result.truncated=true
 })
 if(counts.assertionChanges){
  incomplete=true
  result.reasons.push('Assertion links changed across analysis versions or for identical test source. Review attribution separately from missing tests.')
 }
 result.status=incomplete||counts.uncertain?'incomplete':Object.values(counts).some(Boolean)?'changed':'unchanged'
 return result
}
