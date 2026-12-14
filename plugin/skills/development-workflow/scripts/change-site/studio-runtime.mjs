import {createHash,randomUUID} from 'node:crypto'
import {npmCommand,installation,managedRoot,locate,inspectModules} from './runtime-check.mjs'
import {join,dirname,resolve,basename} from 'node:path'
import {readFileSync,writeFileSync,existsSync,mkdirSync,mkdtempSync,readdirSync,renameSync,rmSync} from 'node:fs'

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
  for(const f of readdirSync(folder).sort())if(pattern.test(f))files.set(prefix+f,readFileSync(join(folder,f)))
 }
 collect(dir,'',/\.(mjs|jsx|js|css|json)$/)
 collect(guides,'Guidelines/',/\.md$/)
 const library=[resolve(dir,'../../../../standards'),join(dir,'standards')].find(x=>existsSync(x))
 if(library)for(const entry of readdirSync(library).sort())if(/^\d{2}-/.test(entry))
  collect(join(library,entry),'standards/'+entry+'/',/\.md$/)
 const digest=createHash('sha256')
 for(const [name,data] of files)digest.update(JSON.stringify([name,data.length])).update(data)
 const id=digest.digest('hex').slice(0,24),root=join(parent,'runtimes')
 const valid=dest=>{
  try{return [...files].every(([name,data])=>readFileSync(join(dest,name)).equals(data))}catch{return false}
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
