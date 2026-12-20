import {createHash,randomUUID} from 'node:crypto'
import {scannerIssues,npmCommand,installation,managedRoot,locate,inspectModules,readJSON,sha} from './runtime-check.mjs'
import {join,dirname,resolve,basename} from 'node:path'
import {lstatSync,readFileSync,writeFileSync,existsSync,mkdirSync,mkdtempSync,readdirSync,renameSync,rmSync} from 'node:fs'

// Publish complete directories only. Simultaneous starters can safely reuse the winner.
function publish(parent,name,prepare,valid){
 const dest=join(parent,name),ready=join(dest,'.ready')
 if(existsSync(ready)&&valid(dest))return dest
 if(existsSync(dest))return publish(parent,name+'-repair-'+randomUUID(),prepare,valid)
 mkdirSync(parent,{recursive:true})
 const stage=mkdtempSync(join(parent,'.stage-'))
 try{
  prepare(stage)
  writeFileSync(join(stage,'.ready'),name,{flag:'wx'})
  try{renameSync(stage,dest)}
  catch(error){if(!existsSync(ready)||!valid(dest))throw error}
  return dest
 }finally{
  if(dirname(stage)===resolve(parent)&&basename(stage).startsWith('.stage-')&&existsSync(stage))
   rmSync(stage,{recursive:true,force:true,maxRetries:3})
 }
}
// No active directory is removed or replaced. Staging and commit use one filesystem.
export function installGeneration(spec,prepare,{force=false}={}){
 const parent=managedRoot(spec)
 mkdirSync(parent,{recursive:true})
 const stage=mkdtempSync(join(parent,'.stage-'))
 try{
  for(const name of ['package.json','package-lock.json'])writeFileSync(join(stage,name),readFileSync(join(spec.dir,name)))
  prepare(stage)
  const issues=inspectModules(spec,stage)
  if(issues.length)throw Error('Runtime not activated. '+issues.join(', '))
  if(!force){
   const concurrent=locate(spec)
   if(concurrent.verified)return concurrent
  }
  const path=join(parent,'release-'+Date.now()+'-'+randomUUID())
  writeFileSync(join(stage,'.ready'),JSON.stringify({target:spec.target,lock:spec.lockHash}),{flag:'wx'})
  renameSync(stage,path)
  return {path,state:'ready',source:'managed',verified:true,issues:[]}
 }finally{
  if(dirname(stage)===resolve(parent)&&basename(stage).startsWith('.stage-')&&existsSync(stage))
   rmSync(stage,{recursive:true,force:true,maxRetries:3})
 }
}
export function ensure(spec,{offline=false,force=false}={}){
 if(!spec.nodeSupported)throw Error('Node.js 22.12+ required. Run node open.mjs doctor.')
 const problems=scannerIssues(spec)
 if(problems.length)throw Error(problems.join(' '))
 const found=locate(spec)
 if(!force&&found.verified)return found
 const args=['ci','--no-audit','--no-fund','--include=optional',...(offline?['--offline']:[])]
 return installGeneration(spec,stage=>{
  const result=npmCommand(args,{cwd:stage,stdio:['ignore',2,2],env:{...process.env,npm_config_update_notifier:'false'}})
  if(result.status!==0)throw Error('Cannot prepare Studio. Check npm and available cache, or import a matching offline kit. Run node open.mjs doctor.')
 },{force})
}
export function runtime(base,dir,guides,write=writeFileSync,selection){
 const parent=(selection||ensure(installation(dir,base))).path
 return publishSources(parent,dir,guides,write)
}
export function publishSources(parent,dir,guides,write=writeFileSync){
 const files=new Map()
 function collect(folder,prefix,pattern){
  if(lstatSync(folder).isSymbolicLink())throw Error('Linked runtime folder')
  for(const f of readdirSync(folder).sort())if(pattern.test(f)){
   const path=join(folder,f)
   if(!lstatSync(path).isFile())throw Error('Invalid runtime source')
   files.set(prefix+f,readFileSync(path))
  }
 }
 // Keep legacy flat runtimes usable. A packaged runtime may contain nested
 // modules, but only the package inventory can authorize those extra paths.
 const code=/\.(mjs|jsx|js|css|json|wasm)$/
 const base=resolve(dir,'../../../..'),manifest=join(base,'source-snapshot.json')
 const prefix='skills/development-workflow/scripts/change-site/'
 if(resolve(dir)===resolve(base,prefix)&&existsSync(manifest)){
  if(lstatSync(manifest).isSymbolicLink())throw Error('Linked runtime manifest')
  const listed=readJSON(manifest).genora_release.packaged_files
  const guidePrefix='skills/development-workflow/references/Guidelines/'
  const seen=new Set()
  for(const {target,sha256} of listed){
   let name
   if(target.startsWith(prefix)){
    name=target.slice(prefix.length)
    if(!code.test(name)||/^demo\//i.test(name))continue
   }else if(target==='SCANNER-NOTICES.md')name=target
   else if(target.startsWith(guidePrefix)&&target.endsWith('.md'))name='Guidelines/'+target.slice(guidePrefix.length)
   else if(/^standards\/\d{2}-[^/]+\/.+\.md$/.test(target))name=target
   else continue
   const parts=target.split('/'),folded=name.toLowerCase()
   if(seen.has(folded)||parts.some(p=>!p||p.startsWith('.')||/[\\:]/.test(p)||p.toLowerCase()==='node_modules'))
    throw Error('Invalid runtime source path')
   seen.add(folded)
   let path=base
   for(const part of parts){
    path=join(path,part)
    if(lstatSync(path).isSymbolicLink())throw Error('Linked runtime source')
   }
   if(!lstatSync(path).isFile())throw Error('Invalid runtime source')
   const data=readFileSync(path)
   if(sha(data)!==sha256)throw Error('Runtime source mismatch: '+name)
   files.set(name,data)
  }
  for(const name of readdirSync(dir))if(code.test(name)&&!files.has(name))throw Error('Unlisted runtime source: '+name)
 }else{
  collect(dir,'',code)
  const notice=[join(dir,'SCANNER-NOTICES.md'),join(base,'SCANNER-NOTICES.md')].find(f=>existsSync(f))
  if(notice&&lstatSync(notice).isFile())files.set('SCANNER-NOTICES.md',readFileSync(notice))
  collect(guides,'Guidelines/',/\.md$/)
  const library=[resolve(dir,'../../../../standards'),join(dir,'standards')].find(x=>existsSync(x))
  if(library)for(const entry of readdirSync(library).sort())if(/^\d{2}-/.test(entry))
   collect(join(library,entry),'standards/'+entry+'/',/\.md$/)
 }
 const digest=createHash('sha256')
 for(const [name,data] of files)digest.update(JSON.stringify([name,data.length])).update(data)
 const id=digest.digest('hex').slice(0,24),root=join(parent,'runtimes')
 const folders=new Set()
 for(const name of files.keys()){
  const parts=name.split('/')
  for(let i=1;i<parts.length;i++)folders.add(parts.slice(0,i).join('/'))
 }
 const valid=dest=>{
  let count=0
  function walk(folder,prefix=''){
   if(!lstatSync(folder).isDirectory())return false
   for(const entry of readdirSync(folder,{withFileTypes:true})){
    const name=prefix+entry.name,path=join(folder,entry.name)
    if(entry.isSymbolicLink())return false
    if(entry.isDirectory()){
     if(!folders.has(name)||!walk(path,name+'/'))return false
    }else{
     if(!entry.isFile())return false
     if(name==='.ready')continue
     const data=files.get(name)
     if(!data||!readFileSync(path).equals(data))return false
     count++
    }
   }
   return true
  }
  try{return walk(dest)&&count===files.size}catch{return false}
 }
 if(existsSync(root))for(const name of readdirSync(root))if(name.startsWith(id+'-repair-')&&existsSync(join(root,name,'.ready'))&&valid(join(root,name)))return join(root,name)
 return publish(root,id,stage=>{
  for(const [name,data] of files){
   const file=join(stage,name)
   mkdirSync(dirname(file),{recursive:true})
   write(file,data,{flag:'wx'})
  }
  if(!valid(stage))throw Error('Runtime source staging failed')
 },valid)
}
