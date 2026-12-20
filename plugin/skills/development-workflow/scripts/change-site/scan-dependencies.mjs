import {dependencyClass,excludedImport} from './scope-audit.mjs'
import {posix} from 'node:path'
import {createHash} from 'node:crypto'
import {dependencyIndex} from './architecture.mjs'
import {discoveryPath,discoveryReader,testCandidate} from './test-sources.mjs'
import {workspacePackages} from './workspace-packages.mjs'
import {strictJSON} from './strict-json.mjs'

// Resolve names against the inventory only. A boundary can be identified
// without opening a file or widening the caller's selected products.
const maxEdges=50000,maxDetails=500,maxConfigs=64
const pathSyntax=/^[\p{L}\p{N}_./@\[\]()~-]{1,512}$/u
const safePath=p=>pathSyntax.test(p)&&!p.startsWith('/')&&!p.split('/').includes('node_modules')
const local=name=>name.startsWith('./')||name.startsWith('../')
const unsupported=(reason,reasonCode='unsupported')=>({status:'unsupported',reason,reasonCode})
const ambiguous=reason=>({status:'ambiguous',reason,reasonCode:'multiple-targets'})

function aliasRules(root,known,included,limits){
 const read=root?discoveryReader(root,{byteLimit:1024*1024}):null
 const cache=new Map()
 let count=0
 function rulesAt(path){
  if(cache.has(path))return cache.get(path)
  const rules=[]
  cache.set(path,rules)
  try{
   if(++count>maxConfigs||!read)throw Error()
   const config=strictJSON(read(path))
   const {baseUrl='.',paths}=config.compilerOptions||{}
   if(config.extends)limits.add('Inherited path configurations were not loaded.')
   if(!paths)return rules
   if(typeof baseUrl!=='string'||!safePath(baseUrl))throw Error()
   const dir=posix.join(posix.dirname(path),baseUrl)
   for(const [key,targets] of Object.entries(paths)){
    if(rules.length>=64){limits.add('Only 64 alias rules per configuration were examined.');break}
    const wildcard=key.endsWith('/*')
    const prefix=wildcard?key.slice(0,-1):key
    if(!safePath(prefix)||!Array.isArray(targets)||targets.length>16||
      targets.some(t=>typeof t!=='string'||(wildcard&&!t.endsWith('*'))||!safePath(wildcard?t.slice(0,-1):t))){
     limits.add('Some non-local or complex path rules were skipped.')
     continue
    }
    rules.push({prefix,wildcard,targets,dir})
   }
   rules.sort((a,b)=>Number(a.wildcard)-Number(b.wildcard)||b.prefix.length-a.prefix.length)
  }catch{limits.add('Some path configurations were unreadable, non-JSON or beyond the alias budget.')}
  return rules
 }
 return from=>{
  for(let dir=posix.dirname(from);;dir=posix.dirname(dir)){
   for(const name of ['tsconfig.json','jsconfig.json']){
    const path=posix.join(dir,name)
    if(known.has(path)&&included(path))return rulesAt(path)
   }
   if(dir==='.')return []
  }
 }
}

export function createResolver(root,inventory,scope){
 const known=new Set(inventory.filter(discoveryPath))
 const manifest=scope?.scopeManifest
 const omitted=manifest?.excluded
 const absent=omitted?.size?dependencyIndex(Array.from(omitted,path=>({path}))):null
 const classification={source:0,build:0,runtimeBuild:0,generated:0,external:0,omitted:0,unexamined:0,protected:0,outsideProduct:0,missing:0,ambiguous:0}
 const {lookup}=dependencyIndex(Array.from(known,path=>({path})))
 const included=scope?.include||((path)=>known.has(path))
 const owner=scope?.owner||(()=>'.')
 const cache=new Map(),limits=new Set(),diagnostics=[],byImport=new Map()
 const packages=workspacePackages(root,known,included,limits)
 const aliases=aliasRules(root,known,included,limits)
 const certainty={resolved:0,candidate:0,versionMismatch:0,unknown:0,external:0}
 const counts={resolved:0,excluded:0,missing:0,ambiguous:0,unsupported:0}
 let truncated=false,crossProduct=0
 function find(from,specifier,product){
  const candidates=[]
  let localPackage
  if(local(specifier))candidates.push(posix.join(posix.dirname(from),specifier))
  else{
   const rule=aliases(from).find(r=>r.wildcard?specifier.startsWith(r.prefix):specifier===r.prefix)
   if(rule){
    const tail=specifier.slice(rule.prefix.length)
    for(const t of rule.targets)candidates.push(posix.join(rule.dir,rule.wildcard?t.slice(0,-1)+tail:t))
   }else if(specifier.startsWith('@/')){
    for(const dir of ['src','.'])candidates.push(posix.join(product,dir,specifier.slice(2)))
   }else if(specifier.startsWith('~/'))return unsupported('No local path rule for this alias','unconfigured-alias')
   else{
    const match=packages(from,specifier)
    if(!match)return unsupported('External package or unknown alias','external')
    if(match.status)return match
    candidates.push(match.target)
    localPackage=match.meta
   }
  }
  const paths=new Set()
  let filtered=false
  for(const target of candidates){
   const key=target.replace(/\/$/,'')
   // The index contains permitted *files* only. A stem such as reports
   // can denote reports.ts even when a reports/ directory is off limits.
   // Never relax discoveryPath for a real directory or read a guessed path.
   const hit=lookup(target.endsWith('/')?key+'/index':key)
   if(hit.status==='ambiguous')return ambiguous('Multiple local modules match')
   if(!hit.path&&!discoveryPath(key))filtered=true
   if(hit.path)paths.add(hit.path)
  }
  if(paths.size>1)return ambiguous('Multiple local alias targets match')
  if(!paths.size&&filtered){
   if(local(specifier)&&candidates.length===1){
    const result=excludedImport(candidates[0],testCandidate(from))
    if(result)return result
   }
   return unsupported('Outside the permitted inventory','filtered-path')
  }
  if(!paths.size&&manifest){
   const planned=candidates.length===1&&absent?.lookup(candidates[0])
   if(planned?.path&&!known.has(planned.path))return {status:'excluded',reason:'Declared omission from a snapshot',reasonCode:'snapshot-excluded'}
   return unsupported('Target absent from a partial snapshot. Check the original inventory.','not-inspected')
  }
  if(!paths.size)return {status:'missing',reason:'No target in the inventory',reasonCode:'not-in-inventory'}
  const path=paths.values().next().value,toProduct=owner(path)
  const picked=included(path)
  return {path,toProduct,...localPackage&&picked&&{localPackage},status:picked?'resolved':'excluded',
   reasonCode:!picked?'outside-products':product!==toProduct?'cross-product':'local',
   reason:!picked?'Target outside selected products':product!==toProduct?'Dependency crosses products':'Unique local match'}
 }
 function resolve(from,specifier,{line}={}){
  if(!known.has(from)||!included(from))return unsupported('Origin outside selected products')
  if(typeof specifier!=='string'||!safePath(specifier))return unsupported('Unsupported module specifier')
  const key=from+'\0'+specifier
  const location=Number.isSafeInteger(line)&&line>0?line:undefined
  if(cache.has(key)){
   const item=byImport.get(key)
   if(item&&location&&(!item.line||location<item.line))item.line=location
   return cache.get(key)
  }
  if(cache.size>=maxEdges){
   limits.add('Module resolution limit reached.')
   truncated=true
   return unsupported('Resolution limit reached')
  }
  const fromProduct=owner(from)
  const result={fromProduct,...find(from,specifier,fromProduct)}
  result.certainty=result.reasonCode==='package-version'?'versionMismatch':
   result.reasonCode==='external'?'external':result.status==='ambiguous'||result.reasonCode==='package-range'||result.localPackage?.optional?'candidate':
   result.status==='resolved'?'resolved':'unknown'
  certainty[result.certainty]++
  classification[dependencyClass(result)]++
  cache.set(key,result)
  counts[result.status]++
  const crosses=result.toProduct!==undefined&&result.toProduct!==fromProduct
  if(crosses)crossProduct++
  if(result.reasonCode?.startsWith('package-'))limits.add(result.reason)
  else if(result.status==='unsupported'&&!['external','build-output','not-inspected'].includes(result.reasonCode))
   limits.add('Some internal imports use a filtered path or an unconfigured alias.')
  if(crosses||result.localPackage||result.status!=='resolved'&&result.reasonCode!=='external'){
   if(diagnostics.length<maxDetails){
    // Repeated callers keep independent locations. Unverified strings are
    // identified by a digest instead of printing potential private values.
    const item={from,classification:dependencyClass(result),kind:local(specifier)?'relative':'alias',specifier:result.path?specifier:'[unresolved]',...result}
    if(location)item.line=location
    if(!result.path)item.importId=createHash('sha256').update(specifier).digest('hex').slice(0,16)
    diagnostics.push(item)
    byImport.set(key,item)
   }else truncated=true
  }
  return result
 }
 return {resolve,report:()=>({certainty:{...certainty},counts:{...counts},classification:{...classification},crossProduct,diagnostics:diagnostics.map(d=>({...d})),truncated,limits:[...limits]})}
}
