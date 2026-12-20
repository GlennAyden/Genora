import {ownerState} from './lock-owner.mjs'
import {sameIdentity,pathInfo,handleInfo} from './file-identity.mjs'
import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto'
import {closeSync,opendirSync,constants,fsyncSync,mkdirSync,openSync,readSync,realpathSync,renameSync,unlinkSync,writeFileSync} from 'node:fs'
import {hostname,homedir} from 'node:os'
import {basename,dirname,join,resolve} from 'node:path'
import {deserialize,serialize} from 'node:v8'
import {checksum} from './checkpoints.mjs'
import {within} from './source-policy.mjs'

export const cacheLimit=24*1024*1024
const version=1,nonceBytes=12,tagBytes=16,maxBytes=cacheLimit
const stat=file=>pathInfo(file,{throwIfNoEntry:false})
const same=(a,b)=>sameIdentity(a,b)
const unsafe=()=>{throw Error('Local cache unavailable')}
function protect(file,info,mode){
 if(info.isSymbolicLink()||realpathSync(file)!==file)unsafe()
 // On Windows the private profile's ACLs govern access. Unix cache
 // directories and keys must also be private to the current user.
 if(process.platform!=='win32'&&(info.uid!==process.getuid()||(info.mode&mode)))unsafe()
}
function regular(file){
 const info=stat(file)
 if(!info)return
 if(!info.isFile()||info.nlink!==1)unsafe()
 protect(file,info,0o077)
 return info
}
function read(file,before){
 const fd=openSync(file,constants.O_RDONLY|(constants.O_NOFOLLOW||0)|(constants.O_NONBLOCK||0))
 try{
  const current=handleInfo(fd)
  if(!same(before,current)||current.size!==before.size||current.nlink!==1||!current.isFile()||current.size>maxBytes)unsafe()
  const bytes=Buffer.alloc(current.size)
  for(let i=0;i<bytes.length;){
   const n=readSync(fd,bytes,i,bytes.length-i)
   if(!n)unsafe()
   i+=n
  }
  if(handleInfo(fd).size!==bytes.length||!same(current,regular(file)))unsafe()
  return bytes
 }finally{closeSync(fd)}
}
function writeNew(path,bytes,stage){
 const fd=openSync(path,'wx',0o600)
 let created,complete=false
 try{
  created=handleInfo(fd)
  stage?.('created')
  writeFileSync(fd,bytes)
  stage?.('written')
  fsyncSync(fd)
  complete=true
  return created
 }finally{
  closeSync(fd)
  if(!complete&&created)try{if(same(created,regular(path)))unlinkSync(path)}catch{}
 }
}
function getKey(path,create){
 if(create&&!stat(path)){
  try{writeNew(path,randomBytes(32))}
  catch(e){if(e.code!=='EEXIST')throw e}
 }
 const info=regular(path)
 if(info?.size!==32)unsafe()
 return read(path,info)
}

// The caller supplies bounded scan facts only, never project file bodies.
// Scope, runtime and format are authenticated so entries cannot be exchanged
// between projects or interpreted under an incompatible V8 runtime.
export function cacheStore(root,scopeKey,{home=homedir()}={}){
 function paths(create=false){
  if(typeof scopeKey!=='string'||!scopeKey||typeof root!=='string'||!root)unsafe()
  const project=realpathSync(root)
  if(!stat(project)?.isDirectory())unsafe()
  const base=resolve(home)
  if(!home||stat(base)?.isSymbolicLink())unsafe()
  const user=stat(base)?realpathSync(base):join(realpathSync(dirname(base)),basename(base))
  const area=join(user,'.genora'),dir=join(area,'scan-cache')
  if(within(project,dir)||within(dir,project))unsafe()
  for(const path of [user,area,dir]){
   if(!stat(path)){
    if(!create)return
    mkdirSync(path,{mode:0o700})
   }
   const info=stat(path)
   if(!info.isDirectory())unsafe()
   protect(path,info,path===dir?0o077:0o022)
  }
  const id=checksum(JSON.stringify([project,scopeKey]))
  const aad=Buffer.from(JSON.stringify(['genora-scan',version,process.versions.node,process.versions.v8,id]))
  return {dir,aad,file:join(dir,id+'.bin'),key:join(dir,'.key')}
 }
 function decode(p,bytes){
  if(bytes[0]!==version)return {state:'invalid'}
  const key=getKey(p.key,false)
  try{
   const decipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(1,1+nonceBytes),{authTagLength:tagBytes})
   decipher.setAAD(p.aad)
   decipher.setAuthTag(bytes.subarray(-tagBytes))
   const data=decipher.update(bytes.subarray(1+nonceBytes,-tagBytes))
   const tail=decipher.final()
   const value=deserialize(tail.length?Buffer.concat([data,tail]):data)
   if(!value||typeof value!=='object')return {state:'invalid'}
   return {state:'ready',value}
  }catch{return {state:'invalid'}}
  finally{key.fill(0)}
 }
 function load({stage}={}){
  for(let attempt=0;attempt<3;attempt++){
   let p,info
   try{
    p=paths()
    info=p&&regular(p.file)
    stage?.('located',attempt)
    if(!info)return {state:'cold'}
    if(info.size<=1+nonceBytes+tagBytes||info.size>maxBytes)return {state:'invalid'}
    return decode(p,read(p.file,info))
   }catch{
    try{
     if(info&&paths()?.file===p.file&&!same(info,regular(p.file)))continue
    }catch{}
    break
   }
  }
  return {state:'unavailable'}
 }
 function exclusive(p,action){
  const lock=p.file+'.lock'
  const token=Buffer.from(JSON.stringify({pid:process.pid,host:hostname(),id:randomBytes(16).toString('hex')}))
  let owned
  try{owned=writeNew(lock,token)}
  catch(error){
   if(error.code!=='EEXIST')throw error
   const prior=regular(lock)
   if(!prior||prior.size>1024)return false
   const expected=read(lock,prior).toString('utf8')
   if(ownerState(expected)!=='Stopped'||!/^\{"pid":\d+,"host":"[^"]+","id":"[a-f0-9]{32}"\}$/.test(expected))return false
   const claim=lock+'.claim'
   const held=writeNew(claim,token)
   try{
    if(paths()?.file!==p.file||!same(prior,regular(lock))||read(lock,prior).toString('utf8')!==expected||
       ownerState(expected)!=='Stopped')return false
    unlinkSync(lock)
    owned=writeNew(lock,token)
   }finally{if(same(held,regular(claim)))unlinkSync(claim)}
  }
  const valid=()=>paths()?.file===p.file&&same(owned,regular(lock))&&read(lock,regular(lock)).equals(token)
  try{return action(valid)}
  finally{if(valid())unlinkSync(lock)}
 }
 function save(value,{limit=maxBytes,stage}={}){
  let temp,created,key
  try{
   if(!value||typeof value!=='object')return false
   const data=serialize(value)
   if(!Number.isSafeInteger(limit)||data.length+1+nonceBytes+tagBytes>Math.min(limit,maxBytes))return false
   const p=paths(true),before=regular(p.file)
   key=getKey(p.key,!before)
   const nonce=randomBytes(nonceBytes)
   const cipher=createCipheriv('aes-256-gcm',key,nonce,{authTagLength:tagBytes})
   cipher.setAAD(p.aad)
   const bytes=Buffer.concat([Buffer.from([version]),nonce,cipher.update(data),cipher.final(),cipher.getAuthTag()])
   stage?.('encoded')
   temp=p.file+'.'+checksum(hostname()).slice(0,12)+'.'+process.pid+'.'+randomBytes(16).toString('hex')+'.tmp'
   created=writeNew(temp,bytes,stage)
   stage?.('flushed')
   const staged=regular(temp)
   if(paths()?.file!==p.file||!same(created,staged)||!bytes.equals(read(temp,staged)))return false
   stage?.('verified')
   return exclusive(p,valid=>{
    stage?.('publishing')
    if(!valid())return false
    const ready=regular(temp)
    if(!same(created,ready)||!bytes.equals(read(temp,ready)))return false
    const current=regular(p.file)
    if(before?!same(before,current):current)return false
    renameSync(temp,p.file)
    created=null
    return true
   })
  }catch{return false}
  finally{
   key?.fill(0)
   if(created)try{if(same(created,regular(temp)))unlinkSync(temp)}catch{/* Never remove a replacement. */}
  }
 }
 function clear(){
  try{
   const p=paths()
   if(!p||!regular(p.file))return true
   return exclusive(p,valid=>{
    if(!valid())return false
    if(regular(p.file))unlinkSync(p.file)
    return true
   })
  }catch{return false}
 }
 function prune(){
  let dir,removed=0
  try{
   const p=paths()
   if(!p)return 0
   const prefix=basename(p.file)+'.'+checksum(hostname()).slice(0,12)+'.'
   dir=opendirSync(p.dir)
   for(let i=0;i<1024&&removed<8;i++){
    const entry=dir.readSync()
    if(!entry)break
    if(!entry.isFile()||!entry.name.startsWith(prefix))continue
    const match=/^([1-9]\d{0,9})\.([a-f0-9]{32})\.tmp$/.exec(entry.name.slice(prefix.length))
    if(!match||ownerState(JSON.stringify({pid:Number(match[1]),host:hostname(),id:match[2]}))!=='Stopped')continue
    const file=join(p.dir,entry.name)
    try{
     const prior=regular(file)
     if(!prior||Date.now()-Number(prior.mtimeMs)<86400000||prior.size>maxBytes)continue
     if(decode(p,read(file,prior)).state!=='ready')continue
     const current=regular(file)
     if(paths()?.file===p.file&&same(prior,current)&&prior.ctimeMs===current.ctimeMs){
      unlinkSync(file);removed++
     }
    }catch{/* Leave unverified data untouched. */}
   }
  }catch{/* Retention must not invalidate the current generation. */}
  finally{dir?.closeSync()}
  return removed
 }
 function stamp(){
  try{
   const p=paths(),s=p&&regular(p.file)
   if(!s)return null
   return checksum([s.dev,s.ino,s.size,s.mtimeNs??s.mtimeMs,s.ctimeNs??s.ctimeMs].join('/'))
  }catch{return null}
 }
 return {load,save,clear,prune,stamp}
}
