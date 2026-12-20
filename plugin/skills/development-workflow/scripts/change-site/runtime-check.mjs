import {grammarFiles} from './grammar-inventory.mjs'
// Node built-ins only. Doctor also works before npm or any runtime is installed.
import {createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {accessSync,constants,existsSync,readFileSync,statfsSync,statSync,readdirSync,lstatSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {homedir} from 'node:os'

export const sha=data=>createHash('sha256').update(data).digest('hex')
export const readJSON=file=>JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,''))
export function supported(version){
 const [major,minor]=version.replace(/^v/,'').split('.').map(Number)
 return major>22||major===22&&minor>=12
}
export function platformInfo(){
 const {platform,arch,versions:{modules:abi,node}}=process
 let libc='none'
 if(platform==='linux'){
  const report=process.report.getReport()
  libc=report.header.glibcVersionRuntime?'glibc':report.sharedObjects.some(f=>f.includes('musl'))?'musl':'unknown'
 }
 return {platform,arch,libc,abi,node,nodeSupported:supported(node),target:[platform,arch,libc,abi].join('-')}
}
export function installation(dir,base){
 const pkg=readJSON(join(dir,'package.json')),lock=readFileSync(join(dir,'package-lock.json'))
 const lockHash=sha(lock),info=platformInfo(),version=pkg.version
 const root=join(base||join(homedir(),'.genora',version),lockHash.slice(0,12))
 return {...info,version,root,lockHash,dir,pkg,lock:JSON.parse(lock)}
}
export function npmCommand(args,options){
 const win=process.platform==='win32'
 // Callers supply fixed flags only. All paths travel via cwd or the environment.
 return spawnSync(win?'cmd.exe':'npm',win?['/d','/c','npm '+args.join(' ')]:args,{windowsHide:true,encoding:'utf8',...options})
}
function storage(root){
 try{
  let path=root
  while(!existsSync(path)&&dirname(path)!==path)path=dirname(path)
  if(!statSync(path).isDirectory())throw Error()
  accessSync(path,constants.W_OK)
  const stat=statfsSync(path)
  return {writable:true,freeBytes:stat.bavail*stat.bsize}
 }catch{return {writable:false,freeBytes:null}}
}
// Probe only capabilities available to this generation. A new optional
// compiler is not required by a checkpoint from before syntax analysis.
export function expectsCompiler(spec){
 return Object.hasOwn(spec.pkg.dependencies||{},'typescript')
}
export function scannerIssues(spec,path){
 if(!Object.hasOwn(spec.pkg.dependencies||{},'web-tree-sitter'))return []
 const issues=[]
 let meta,required=grammarFiles
 try{
  const bytes=readFileSync(join(spec.dir,'scanner-distribution.json'))
  meta=JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,''))
  // The first 4.4.0 kit predates grammar-inventory.mjs. Only its exact
  // historical manifest may require fewer assets during update or restore.
  if(spec.dir!==import.meta.dirname&&!existsSync(join(spec.dir,'grammar-inventory.mjs'))&&
     sha(bytes)==='7e51bdc144d92dc3d3657a4aaaaa032f67ebb5e4d6c5bf7c8e6c22a9a4587fa7')
   required=Object.keys(meta.grammars)
  if(!meta?.grammars||!meta.runtime)throw Error('Incomplete inventory')
 }
 catch{return ['Scanner inventory missing. Reinstall the complete Genora package.']}
 function check(folder,names,expected,repair){
  for(const name of names){
   try{
    const file=join(folder,name)
    if(lstatSync(file).isFile()&&sha(readFileSync(file))===expected?.[name])continue
   }catch{}
   issues.push('Missing or changed '+name+'. '+repair)
  }
 }
 check(spec.dir,required,meta.grammars,'Reinstall the complete Genora package.')
 if(path)check(join(path,'node_modules','web-tree-sitter'),['tree-sitter.js','tree-sitter.wasm'],meta.runtime,'Restore a verified offline kit or repair the runtime.')
 return issues
}
export function inspectModules(spec,path){
 const issues=[]
 try{
  if(sha(readFileSync(join(path,'package-lock.json')))!==spec.lockHash)issues.push('Lockfile mismatch')
 }catch{issues.push('Lockfile unavailable')}
 for(const name of Object.keys(spec.pkg.dependencies||{})){
  try{
   const pkg=readJSON(join(path,'node_modules',name,'package.json'))
   if(pkg.version!==spec.lock.packages['node_modules/'+name]?.version)issues.push('Version mismatch: '+name)
  }catch{issues.push('Missing package: '+name)}
 }
 issues.push(...scannerIssues(spec,path))
 if(!issues.length){
  const result=spawnSync(process.execPath,['--input-type=module','-e',`
   if(${expectsCompiler(spec)})await import('typescript')
   if(${Object.hasOwn(spec.pkg.dependencies||{},'web-tree-sitter')}){
    const {Parser}=await import('web-tree-sitter')
    await Parser.init()
   }
   await Promise.all(['markdown-it','gpt-tokenizer/encoding/o200k_base','pngjs','pixelmatch','@dagrejs/dagre'].map(n=>import(n)))
   await import('playwright')
   const mermaid=(await import('mermaid')).default
   if(typeof mermaid?.render!=='function')throw Error('Mermaid renderer missing')
   const {buildSync}=await import('esbuild')
   buildSync({stdin:{contents:"import React from 'react';import {createRoot} from 'react-dom/client';import {ReactFlow} from '@xyflow/react';console.log(React,createRoot,ReactFlow)",resolveDir:process.cwd()},write:false,bundle:true,minify:true,logLevel:'silent'})
  `],{cwd:path,timeout:20000,windowsHide:true,stdio:'ignore'})
  if(result.status!==0)issues.push('Runtime import or native build failed')
 }
 return issues
}
export const managedRoot=spec=>join(spec.root,'targets',spec.target)
export function generations(spec){
 const dir=managedRoot(spec)
 if(!existsSync(dir))return []
 return readdirSync(dir,{withFileTypes:true}).filter(f=>f.isDirectory()&&/^release-\d{13}-[a-f0-9-]+$/.test(f.name))
  .map(f=>join(dir,f.name)).sort().reverse()
}
export function locate(spec){
 const failures=[]
 const options=[...generations(spec).map(path=>({path,source:'managed'})),...([spec.root,join(spec.root,'dependencies')].map(path=>({path,source:'legacy'})))]
 for(const {path,source} of options){
  if(!existsSync(join(path,'.ready')))continue
  try{
   if(!lstatSync(path).isDirectory()||!lstatSync(join(path,'node_modules')).isDirectory())throw Error()
   if(source==='managed'){
    const record=readJSON(join(path,'.ready'))
    if(record.target!==spec.target||record.lock!==spec.lockHash)throw Error()
   }
   const issues=inspectModules(spec,path)
   if(issues.length){failures.push(...issues);continue}
   return {path,state:'ready',source,verified:true,issues:failures.length?['Earlier candidate skipped after failed verification']:[]}
  }catch{failures.push('Incomplete runtime folder')}
 }
 return {state:failures.length?'invalid':'missing',source:'none',verified:false,issues:failures.length?[...new Set(failures)]:['Runtime not prepared']}
}
export function doctor(dir,base,selected){
 const spec=installation(dir,base)
 const {version,platform,arch,libc,node,nodeSupported,target}=spec
 const v=npmCommand(['--version'],{timeout:7000,env:{...process.env,npm_config_offline:'true',npm_config_update_notifier:'false'}})
 const npm=v.status===0?v.stdout.trim():null
 const disk=storage(spec.root)
 const {path,...check}=selected||locate(spec)
 const issues=scannerIssues(spec,path)
 if(issues.length){
  check.verified=false
  check.state='invalid'
  check.issues=[...new Set([...(check.issues||[]),...issues])]
 }
 return {version,platform,arch,libc,node,nodeSupported,npm,storage:disk,
  runtime:{...check,target},offlineReady:nodeSupported&&disk.writable&&check.verified,
  checkedAt:new Date().toISOString()}
}

export function readyForOffline(report){
 return report?.offlineReady===true&&report.runtime?.verified===true&&report.runtime?.state==='ready'
}

// The Kotlin grammar has a very large generated parser function. Restrict
// optimization to baseline WebAssembly in Genora's own CLI/build children.
// Never change V8 flags in an embedding application or the user's shell.
export const scannerNodeArgs=['--liftoff-only']
