import {extname} from 'node:path'
import {createHash} from 'node:crypto'
import {discoveryReader,discoveryPath,sourceFile,testCandidate} from './test-sources.mjs'
import {sourceAllowed} from './source-policy.mjs'
import {syntaxProgram} from './syntax-program.mjs'
import {syntaxSymbols} from './syntax-symbols.mjs'
import {syntaxBehavior} from './syntax-behavior.mjs'

const supported=/\.(?:[cm]?[jt]s|[jt]sx)$/i
const signature='typescript-5.9.3/1'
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
 const unusedCandidates=result.symbols.filter(s=>!s.exported&&!s.declarationOnly&&!s.name.startsWith('<')&&
  ['function','arrow'].includes(s.kind)&&!called.has(s.id)&&!testCandidate(s.path))
  .map(s=>s.id)
 return {shared,unusedCandidates}
}
export function syntaxAnalysis(root,paths,{priority=[],resolver,inspect}={}){
 const read=discoveryReader(root,{byteLimit:4*1024*1024}),sources=new Map(),inventory=new Set(paths)
 const languages=new Map(),limits=new Set(),digests=new Map()
 let eligible=0,skipped=0,unsupported=0,inspected=0
 for(const path of new Set([...priority,...paths])){
  if(!inventory.has(path)||!discoveryPath(path)||!sourceAllowed(path,'checkpoint')||!sourceFile(path))continue
  const ext=extname(path).toLowerCase()
  if(!languages.has(ext))languages.set(ext,{ext,selected:0,parsed:0,parser:supported.test(path)?'TypeScript':'unavailable'})
  languages.get(ext).selected++
  if(!supported.test(path)){unsupported++;continue}
  eligible++
  if(sources.size>=300){limits.add('AST file budget reached (300).');continue}
  try{
   const text=read(path)
   if(text.includes('\u0000'))throw Error('Not a text module')
   sources.set(path,text)
   digests.set(path,createHash('sha256').update(text).digest('hex'))
  }catch{limits.add('Some sources were unavailable or exceeded the per-file or total AST byte budget.')}
 }
 let graph=empty(),remaining=12000,visited=0
 if(unsupported)limits.add('Some selected languages have no AST parser. Refer to language-specific inventory checks.')
 if(sources.size)try{
  const ctx=syntaxProgram(sources,resolver&&((from,name)=>{
   const result=resolver.resolve(from,name)
   if(result?.status==='resolved')return result.path
   if(result?.status!=='missing')return null
  }))
  for(const limit of ctx.limits)limits.add(limit)
  for(const path of ctx.files.keys())languages.get(extname(path).toLowerCase()).parsed++
  inspected=ctx.files.size
  const nodes=inspect?new Map():undefined
  const parsed=syntaxSymbols({...ctx,onResolver(resolve){ctx.resolveExpression=resolve},onSymbol(row,node){
   nodes?.set(row.id,node)
   // Do not roll up the same function branches under its class or module.
   visited+=node.end-node.pos
   if(visited>24*1024*1024){
    limits.add('The nested symbol comparison budget was reached.')
    return
   }
   const info=syntaxBehavior(ctx.ts,node)
   for(const limit of info.limits)limits.add(limit)
   for(const key of ['branches','outcomes']){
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
  const {symbols,calls,unresolved}=parsed
  graph={symbols,calls,unresolved,...consumers(parsed)}
  inspect?.(ctx,graph,nodes)
 }catch{
  inspected=0
  for(const language of languages.values())language.parsed=0
  limits.add('AST traversal could not finish. Review dependencies, input complexity and runtime availability.')
 }
 skipped=eligible-inspected
 const coverage={eligible,inspected,skipped,unsupported,bytes:read.usage().bytesRead,languages:[...languages.values()]}
 return {signature,scope:'Static symbols and local references. No execution. References through dynamic dispatch, callbacks, framework entrypoints or external libraries may be missing.',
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
 return {signature,coverage,limits,symbols}
}
export function syntaxDiff(before,after){
 const unavailable={status:'unavailable',changes:[],limits:['A matching syntax baseline is required.']}
 if(before?.signature!==signature||after?.signature!==signature||
   !Array.isArray(before.symbols)||before.symbols.length>12000||
   !before.symbols.every(s=>s&&/^SYM-[a-f0-9]{20}$/.test(s.id)&&typeof s.path==='string'&&sourceAllowed(s.path,'checkpoint')&&
    discoveryPath(s.path)&&supported.test(s.path)&&[s.syntaxHash,s.behaviorHash].every(h=>typeof h==='string'&&/^[a-f0-9]{16,64}$/.test(h))))return unavailable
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
 return {status:limits.size?'partial':changes.length?'changed':'unchanged',changes,limits:[...limits],
  scope:'Syntax changes only. A refactor candidate does not establish behavioral equivalence.'}
}
