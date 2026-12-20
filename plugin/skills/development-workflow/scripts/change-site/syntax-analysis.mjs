import {parserIssues} from './parser-contract.mjs'
import {sourceQueue,sourceGroups,consumeGroups} from './source-queue.mjs'
import {scanBudget} from './scan-budget.mjs'
import {sourceLedger} from './source-ledger.mjs'
import {extname} from 'node:path'
import {createHash} from 'node:crypto'
import {discoveryReader,discoveryPath,testCandidate} from './test-sources.mjs'
import {sourceAllowed} from './source-policy.mjs'
import {scriptPartitions,syntaxProgram} from './syntax-program.mjs'
import {syntaxSymbols} from './syntax-symbols.mjs'
import {syntaxBehavior} from './syntax-behavior.mjs'

import {scriptPath as supported,parserFor as languageFor,languageMatrix} from './language-profiles.mjs'
import {parseLanguages} from './language-pass.mjs'
export const signature='typescript-5.9.3/tree-sitter-0.25/2'
const group=(index,id,value)=>{
 if(!index.has(id))index.set(id,new Set())
 index.get(id).add(value)
}
const empty=()=>({symbols:[],calls:[],unresolved:[],shared:[],unusedCandidates:[]})
// Do not add inferred AST relationships to the recorded ownership graph.
// A shared consumer and the direct author of an operation are distinct.
function consumers(result){
 const byId=new Map(result.symbols.map(s=>[s.id,s]))
 const called=new Set(),files=new Map()
 for(const edge of result.calls){
  if(edge.from===edge.to)continue
  const caller=byId.get(edge.from),target=byId.get(edge.to)
  if(!target||!caller)continue
  called.add(edge.to)
  if(caller.path!==target.path)group(files,edge.to,caller.path)
 }
 const shared=[...files].filter(([,paths])=>paths.size>=2).map(([id,paths])=>({
  id,consumers:[...paths].sort().slice(0,48),total:paths.size}))
 const unusedCandidates=result.symbols.filter(s=>!s.language&&!s.exported&&!s.declarationOnly&&!s.name.startsWith('<')&&
  ['function','arrow'].includes(s.kind)&&!called.has(s.id)&&!testCandidate(s.path))
  .map(s=>s.id)
 return {shared,unusedCandidates}
}
export function syntaxAnalysis(root,paths,{budget,priority=[],signal,workers=1,resolver,inspect,languagesCache,boundaries=[],owner=()=>'.'}={}){
 if(![1,2].includes(workers))throw new RangeError('Use one or two language workers.')
 const allocation=scanBudget(budget),{caps,hit}=allocation
 const read=discoveryReader(root,{byteLimit:caps.bytes,fileBytes:Math.min(caps.fileBytes,caps.groupBytes)}),sources=new Map()
 const extra=new Map(),languages=new Map(),limits=new Set(),digests=new Map()
 const ledger=sourceLedger()
 let languageParses=0,eligible=0,skipped=0,unsupported=0,inspected=0
 let accepted=0
 function load(path){
  const ext=extname(path).toLowerCase()
  if(!languages.has(ext))languages.set(ext,{ext,selected:0,parsed:0,parser:languageFor(path)})
  languages.get(ext).selected++
  if(languageFor(path)==='unavailable'){ledger.mark(path,'unsupported','parser');unsupported++;return}
  eligible++
  if(signal?.aborted){ledger.mark(path,'deferred','cancelled');limits.add('Source scan cancelled.');return}
  if(accepted>=caps.files){
   hit('inventory','files',accepted,path)
   ledger.mark(path,'deferred','files')
   limits.add('AST file budget reached ('+caps.files+').')
   return
  }
  let input
  try{input=read.prepare(path)}catch(err){failure(path,err);return}
  return {path,size:input.size,consume(){
   try{this.text=input.consume();accepted++;return true}
   catch(err){failure(path,err);return false}
  }}
 }
 function failure(path,err){
   if(err.code==='BUDGET')hit('inventory','bytes',read.usage().bytesRead,path)
   if(err.code==='FILE_LIMIT'&&err.size<=caps.fileBytes){
    deferGroup(path,err.size)
    return
   }
   if(err.code==='FILE_LIMIT')hit('inventory','fileBytes',err.size,path)
   ledger.readFailure(path,err)
   limits.add('Some sources were unavailable or exceeded the per-file or total AST byte budget.')
 }
 function deferGroup(path,size){
  hit('inventory','groupBytes',size,path)
  ledger.mark(path,'deferred','groupBytes')
  limits.add('Some sources exceeded the group byte limit.')
 }
 const groups=sourceGroups(sourceQueue(paths,priority),load,caps,deferGroup)
 const batches=consumeGroups(groups,({entries})=>{
  for(const {path,text} of entries){
   ledger.mark(path,'failed','syntax-or-parser')
   if(!supported(path)){extra.set(path,text);continue}
   sources.set(path,text)
   digests.set(path,createHash('sha256').update(text).digest('hex'))
  }
 })
 let graph=empty(),remaining=12000,visited=0
 if(unsupported)limits.add('Some selected languages have no AST parser. Refer to language-specific inventory checks.')
 const resolve=resolver&&((from,name)=>{
  const result=resolver.resolve(from,name)
  if(result?.status==='resolved')return result.path
  if(result?.status!=='missing')return null
 })
 const partitions=scriptPartitions(sources,resolve,caps,limits)
 batches.compilerGroups=partitions.length
 batches.peakCompilerFiles=0
 graph.imports=[]
 for(const scripts of partitions)try{
  if(signal?.aborted){
   for(const path of scripts.keys())ledger.mark(path,'deferred','cancelled')
   limits.add('Source scan cancelled.')
   continue
  }
  const ctx=syntaxProgram(scripts,resolve)
  batches.peakCompilerFiles=Math.max(batches.peakCompilerFiles,ctx.files.size)
  for(const limit of ctx.limits)limits.add(limit)
  const nodes=inspect?new Map():undefined
  const remainingCaps={...caps}
  for(const key of ['symbols','calls','unresolved'])remainingCaps[key]-=graph[key].length
  const local={caps:remainingCaps,hit(scope,resource,used,path){
   const prior=resource==='pending'?graph.calls.length+graph.unresolved.length:graph[resource]?.length||0
   hit(scope,resource,prior+used,path)
  }}
  const parsed=syntaxSymbols({...ctx,dependency:resolver?.resolve,allocation:local,onResolver(resolve){ctx.resolveExpression=resolve},onSymbol(row,node){
   row.product=owner(row.path)
   nodes?.set(row.id,node)
   // Do not roll up the same function branches under its class or module.
   visited+=node.end-node.pos
   if(visited>24*1024*1024){
    ledger.mark(row.path,'partial','comparison')
    limits.add('The nested symbol comparison budget was reached.')
    return
   }
   const info=syntaxBehavior(ctx.ts,node)
   if(info.limits.length)ledger.mark(row.path,'partial','behavior')
   for(const limit of info.limits)limits.add(limit)
   for(const key of ['branches','outcomes']){
    if(info[key].length>remaining)ledger.mark(row.path,'partial','details')
    if(info[key].length>remaining)limits.add('Only the first 12,000 control-flow details are shown.')
    if(remaining&&info[key].length){
     row[key]=info[key].slice(0,remaining)
     remaining-=row[key].length
    }
   }
   row.syntaxHash=info.syntaxHash
   row.behaviorHash=info.behaviorHash
   if(row.kind==='module')row.fileHash=digests.get(row.path)
  }})
  for(const limit of parsed.limits)limits.add(limit)
  inspect?.(ctx,parsed,nodes,partitions.length>1)
  for(const key of ['symbols','calls','unresolved','imports'])graph[key].push(...parsed[key])
  for(const path of ctx.files.keys())languages.get(extname(path).toLowerCase()).parsed++
  inspected+=ctx.files.size
  ledger.finish(ctx.files.keys(),parsed.limits.filter(x=>!x.includes('excluded due to syntax')),'script-analysis')
 }catch{
  for(const path of scripts.keys())ledger.mark(path,'failed','script-analysis')
  limits.add('AST traversal could not finish. Review dependencies, input complexity and runtime availability.')
 }
 if(extra.size)try{
  const shared=new Set(boundaries.filter(b=>b.kind==='shared'&&b.included).map(b=>b.root))
  const owners=new Map([...extra.keys()].map(path=>{
   const product=owner(path)
   return [path,shared.has(product)?{product,shared:true}:product]
  }))
  const parse=(files,products)=>parseLanguages(files,products,caps,{signal,workers})
  const result=languagesCache&&!budget&&!signal?languagesCache(extra,owners,parse):parse(extra,owners)
  for(const row of result.overflows||[])hit('languages',row.resource,row.used,row.path)
  for(const row of result.deferred||[])ledger.mark(row.path,'deferred',row.reason)
  batches.peakLanguageWorkers=result.peakWorkers
  batches.loadedGrammars=result.loaded||[]
  batches.missingGrammars=result.unavailable||[]
  languageParses=result.parseCount
  for(const path of result.parsed)ledger.finish([path],result.limits.filter(x=>x.endsWith(': '+path)),'language-analysis')
  for(const path of result.parsed)languages.get(extname(path).toLowerCase()).parsed++
  inspected+=result.parsed.length
  for(const limit of result.limits)limits.add(limit)
  for(const key of ['symbols','calls','unresolved'])graph[key].push(...result[key])
  if(result.handlers?.length)graph.handlers=result.handlers
  graph.imports=[...(graph.imports||[]),...result.imports]
 }catch{
  limits.add('Bundled language parser unavailable or timed out. Check the Genora installation.')
 }
 Object.assign(graph,consumers(graph))
 skipped=eligible-inspected
 const coverage={...ledger.report(),budget:allocation.report(),batches,...(extra.size?{languageParses}:{}),eligible,inspected,skipped,unsupported,bytes:read.usage().bytesRead,languages:languageMatrix(languages,graph)}
 for(const issue of parserIssues(graph,coverage))limits.add(issue)
 return {signature,coordinates:{base:1,columnUnit:'UTF-16',end:'exclusive',initialBOM:'excluded'},scope:'Static symbols and local references. No execution. References through dynamic dispatch, callbacks, framework entrypoints or external libraries may be missing.',
  confidence:{calls:'Resolved in the selected syntax tree',unresolved:'No unique local target proved',unusedCandidates:'No observed direct caller. Review references before considering removal.'},
  coverage,...graph,limits:[...limits]}
}

// The incremental cache needs only equality information. Never store ASTs,
// literal values, compiler diagnostics or raw module bodies.
export function syntaxSnapshot(analysis){
 if(!analysis)return
 const {signature,coverage,limits}=analysis
 const symbols=analysis.symbols.map(({id,syntaxHash,behaviorHash,fileHash,path,kind})=>
  ({id,syntaxHash,behaviorHash,fileHash,path,kind}))
 const references=(analysis.calls||[]).map(({from,to,kind,line,column,endLine,endColumn})=>({from,to,kind,line,column,endLine,endColumn}))
 return {signature,coverage,limits,symbols,references}
}
export function syntaxDiff(before,after){
 const unavailable={status:'unavailable',changes:[],limits:['A matching syntax baseline is required.']}
 if(before?.signature!==signature||after?.signature!==signature||
   !Array.isArray(before.symbols)||before.symbols.length>24000||
   !before.symbols.every(s=>s&&/^SYM-[a-f0-9]{20}$/.test(s.id)&&typeof s.path==='string'&&sourceAllowed(s.path,'checkpoint')&&
    discoveryPath(s.path)&&languageFor(s.path)!=='unavailable'&&[s.syntaxHash,s.behaviorHash].every(h=>typeof h==='string'&&/^[a-f0-9]{16,64}$/.test(h))))return unavailable
 const old=new Map(before.symbols.map(s=>[s.id,s]))
 if(old.size!==before.symbols.length)return unavailable
 const limits=new Set()
 if(!before.coverage?.inspected&&!after.coverage?.inspected)return unavailable
 const partial=!!(before.limits?.length||after.limits?.length||before.coverage?.skipped||after.coverage?.skipped)
 if(partial)limits.add('Partial language or source coverage. Missing symbols are unconfirmed.')
 const changes=[]
 function report(s,kind){
  if(changes.length>=1000){limits.add('Only the first 1,000 syntax changes are shown.');return}
  changes.push({id:s.id,path:s.path,kind})
 }
 for(const s of after.symbols){
  const p=old.get(s.id)
  old.delete(s.id)
  if(!p)report(s,partial?'newly observed':'added')
  else if(p.syntaxHash!==s.syntaxHash)report(s,p.behaviorHash===s.behaviorHash?'possible refactor':'behavior review')
  else if(s.fileHash&&p.fileHash&&s.fileHash!==p.fileHash)report(s,'format or comments')
 }
 for(const s of old.values())report(s,partial?'not observed':'removed')
 const references=[]
 const prior=before.references??before.calls
 if(Array.isArray(prior)){
  const known=new Set(before.symbols.map(s=>s.id))
  const current=new Set(after.symbols.map(s=>s.id))
  const site=r=>JSON.stringify([r.from,r.line,r.column,r.kind,r.endLine,r.endColumn])
  const present=new Map((after.calls||[]).map(r=>[site(r),r.to]))
  const missing=new Set((after.unresolved||[]).map(site))
  if(prior.length>100000)limits.add('Prior references capped. Review the complete scan.')
  for(const row of prior.slice(0,100000)){
   if(!row||!known.has(row.from)||!known.has(row.to)||!current.has(row.from)||
      typeof row.kind!=='string'||row.kind.length>48||![row.line,row.column,row.endLine,row.endColumn].every(n=>Number.isSafeInteger(n)&&n>0))continue
   const key=site(row)
   if(present.get(key)===row.to)continue
   if(references.length>=1000){limits.add('Only the first 1,000 changed references are shown.');break}
   const state=present.has(key)?'different target at location':missing.has(key)?'unresolved':
    partial?'not observed':'site absent'
   references.push({from:row.from,previousTarget:row.to,line:row.line,column:row.column,endLine:row.endLine,endColumn:row.endColumn,state,
    targetPresent:current.has(row.to)?true:partial?null:false})
  }
 }
 return {status:limits.size?'partial':changes.length||references.length?'changed':'unchanged',changes,references,limits:[...limits],
  scope:'Syntax changes only. A refactor candidate does not establish behavioral equivalence.'}
}
