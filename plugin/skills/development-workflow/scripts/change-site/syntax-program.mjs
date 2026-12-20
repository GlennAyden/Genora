import {createRequire} from 'node:module'
import {posix} from 'node:path'
import {sourceAllowed} from './source-policy.mjs'

const extensions=['.ts','.tsx','.js','.jsx','.mts','.cts','.mjs','.cjs']
const substitutions=new Map([['.js',['.ts','.tsx','.jsx']],['.jsx',['.tsx']],['.mjs',['.mts']],['.cjs',['.cts']]])
const maxFiles=2000,maxFileBytes=1024*1024,maxBytes=24*maxFileBytes,maxImports=50000

function permitted(name){
 return typeof name==='string'&&name.length<=1024&&!name.includes('\\')&&
  extensions.includes(posix.extname(name))&&sourceAllowed(name,'checkpoint')
}

// The inventory resolver owns aliases and product boundaries. The fallback
// only looks inside this particular set of reviewed in-memory scripts.
function moduleLookup(texts,resolve,limits){
 let count=0
 function unique(stem,suffixes){
  const matches=suffixes.map(s=>stem+s).filter(path=>texts.has(path))
  if(matches.length>1)limits.add('Ambiguous local script imports were not inferred.')
  return matches.length===1?matches[0]:undefined
 }
 function lookup(from,specifier){
  if(++count>maxImports){
   limits.add('The script import limit was reached.')
   return
  }
  if(!specifier||specifier.length>1024||/^[\\/]|[:\\\x00-\x1f]/.test(specifier))return
  const local=/^\.{1,2}(?:\/|$)/.test(specifier)
  const target=local?posix.join(posix.dirname(from),specifier):undefined
  if(local&&(target==='..'||target.startsWith('../')))return
  if(resolve){
   try{
    const declared=resolve(from,specifier)
    if(declared!==undefined)return texts.has(declared)?declared:undefined
   }catch{
    limits.add('The inventory resolver could not resolve some script imports.')
    return
   }
  }
  if(!local)return
  if(texts.has(target))return target
  const suffix=posix.extname(target)
  if(substitutions.has(suffix))return unique(target.slice(0,-suffix.length),substitutions.get(suffix))
  if(!target.endsWith('/')&&target!=='.'&&extensions.some(ext=>texts.has(target+ext))){
   return unique(target,extensions)
  }
  return unique(posix.join(target,'index'),extensions)
 }
 return (literals,containing,redirected,options,source)=>literals.map(({text})=>{
  const path=lookup(source.fileName,text)
  return {resolvedModule:path?{resolvedFileName:path,extension:posix.extname(path),isExternalLibraryImport:false}:undefined}
 })
}

function compile(ts,texts,resolve,limits){
 const options={
  target:ts.ScriptTarget.ESNext,module:ts.ModuleKind.Preserve,moduleResolution:ts.ModuleResolutionKind.Bundler,
  allowJs:true,allowImportingTsExtensions:true,jsx:ts.JsxEmit.Preserve,
  noLib:true,types:[],typeRoots:[],noEmit:true,skipLibCheck:true
 }
 const files=new Map(),invalid=new Set()
 // Do not inherit ts.sys, a disk-backed compiler host, or automatic resolution
 // of tsconfig, package metadata, ambient types and triple-slash libraries.
 const host={
  getCurrentDirectory:()=>'/',
  getDefaultLibFileName:()=>'',getDefaultLibLocation:()=>'/',
  getCanonicalFileName:name=>name,useCaseSensitiveFileNames:()=>true,
  getNewLine:()=>'\n',writeFile:()=>{},
  fileExists:name=>texts.has(name),readFile:name=>texts.get(name),
  readDirectory:()=>[],getDirectories:()=>[],directoryExists:()=>false,
  resolveModuleNameLiterals:moduleLookup(texts,resolve,limits),
  resolveTypeReferenceDirectiveReferences:refs=>refs.map(()=>({resolvedTypeReferenceDirective:undefined})),
  resolveLibrary:()=>({resolvedModule:undefined}),
  getSourceFile(name,settings){
   if(!texts.has(name)||invalid.has(name))return
   if(files.has(name))return files.get(name)
   try{
    const file=ts.createSourceFile(name,texts.get(name),settings,true)
    if(!file.parseDiagnostics.length){
     files.set(name,file)
     return file
    }
   }catch{/* A malformed or excessively nested input is never evidence. */}
   invalid.add(name)
  }
 }
 const program=ts.createProgram([...texts.keys()],options,host)
 // The compiler also detects TS-only constructs in plain JavaScript here.
 // Semantic diagnostics would be misleading without external dependencies.
 for(const [name,file] of files){
  try{if(program.getSyntacticDiagnostics(file).length)invalid.add(name)}
  catch{invalid.add(name)}
 }
 return {program,files,invalid}
}

export function syntaxProgram(sources,resolve){
 const ts=createRequire(import.meta.url)('typescript')
 const texts=new Map(),limits=new Set()
 let bytes=0
 for(const [name,text] of sources){
  if(!permitted(name)||typeof text!=='string')continue
  const size=Buffer.byteLength(text,'utf8')
  if(texts.size>=maxFiles||size>maxFileBytes||bytes+size>maxBytes){
   limits.add('Some scripts exceeded the in-memory analysis budget.')
   continue
  }
  texts.set(name,text)
  bytes+=size
 }
 try{
  let result=compile(ts,texts,resolve,limits)
  if(result.invalid.size){
   limits.add(result.invalid.size+' script(s) excluded due to syntax or parser errors.')
   for(const name of result.invalid)texts.delete(name)
   // Invalid files must not survive indirectly as targets in the checker.
   result=compile(ts,texts,resolve,limits)
   if(result.invalid.size)throw Error('Unstable script syntax')
  }
  const {program,files}=result
  return {ts,program,checker:program.getTypeChecker(),files,limits:[...limits]}
 }catch{
  limits.add('The compiler could not safely analyze this script set.')
  const {program,files}=compile(ts,new Map(),undefined,limits)
  return {ts,program,checker:program.getTypeChecker(),files,limits:[...limits]}
 }
}

// Keep connected imports in one compiler context. Parse independent islands
// sequentially. A connected component is atomic even if larger than a group.
// The outer scan file and byte limits still apply to the entire set.
export function scriptPartitions(sources,resolve,caps,limits){
 const keys=[...sources.keys()]
 if(!keys.length)return []
 if(keys.length<=caps.groupFiles&&keys.reduce((b,p)=>b+Buffer.byteLength(sources.get(p)),0)<=caps.groupBytes)return [sources]
 const ts=createRequire(import.meta.url)('typescript')
 const parents=new Map(keys.map(k=>[k,k]))
 function root(key){
  while(key!==parents.get(key)){
   parents.set(key,parents.get(parents.get(key)))
   key=parents.get(key)
  }
  return key
 }
 const link=(x,y)=>parents.set(root(x),root(y))
 const partitionLimits=new Set()
 const lookup=moduleLookup(sources,resolve,partitionLimits)
 let global
 try{
  for(const [path,text] of sources){
   // The compiler may bind a script's globals in any module. Preserve that
   // context for projects with ambient declarations or conventional scripts.
   const info=ts.preProcessFile(text,true,true)
   if(info.isLibFile||info.ambientExternalModules?.length||info.referencedFiles.length||
     /\bdeclare\s+global\b/.test(text))return [sources]
   const file=ts.createSourceFile(path,text,ts.ScriptTarget.ESNext,false)
   const commonJS=file.statements.some(s=>{
    if(!ts.isExpressionStatement(s)||!ts.isBinaryExpression(s.expression)||
       s.expression.operatorToken.kind!==ts.SyntaxKind.EqualsToken)return false
    const target=s.expression.left
    if(!ts.isPropertyAccessExpression(target))return false
    return target.expression.text==='exports'||target.expression.text==='module'&&target.name.text==='exports'||
     ts.isPropertyAccessExpression(target.expression)&&target.expression.expression.text==='module'&&target.expression.name.text==='exports'
   })
   if(!ts.isExternalModule(file)&&!commonJS){
    if(global)link(path,global)
    else global=path
   }
   for(const {resolvedModule} of lookup(info.importedFiles.map(x=>({text:x.fileName})),path,null,null,{fileName:path})){
    if(resolvedModule)link(path,resolvedModule.resolvedFileName)
   }
  }
 }catch{
  limits.add('Script partition analysis unavailable. Using one bounded compiler context.')
  return [sources]
 }
 if(partitionLimits.size){
  for(const issue of partitionLimits)limits.add(issue)
  return [sources]
 }
 const units=new Map()
 for(const path of keys){
  const id=root(path)
  if(!units.has(id))units.set(id,[])
  units.get(id).push(path)
 }
 const batches=[]
 let group=new Map(),bytes=0
 for(const members of units.values()){
  const size=members.reduce((n,path)=>n+Buffer.byteLength(sources.get(path)),0)
  if(group.size&&(group.size+members.length>caps.groupFiles||bytes+size>caps.groupBytes)){
   batches.push(group);group=new Map();bytes=0
  }
  for(const path of members)group.set(path,sources.get(path))
  bytes+=size
 }
 if(group.size)batches.push(group)
 return batches
}
