import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto'
import {closeSync,constants,fstatSync,fsyncSync,lstatSync,mkdirSync,openSync,readSync,realpathSync,renameSync,unlinkSync,writeFileSync} from 'node:fs'
import {homedir} from 'node:os'
import {basename,dirname,join,resolve} from 'node:path'
import {deserialize,serialize} from 'node:v8'
import {checksum} from './checkpoints.mjs'
import {within} from './source-policy.mjs'

const version=1,nonceBytes=12,tagBytes=16,maxBytes=24*1024*1024
const stat=file=>lstatSync(file,{throwIfNoEntry:false})
const same=(a,b)=>a&&b&&a.dev===b.dev&&a.ino===b.ino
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
  const current=fstatSync(fd)
  if(!same(before,current)||current.size!==before.size||current.nlink!==1||!current.isFile()||current.size>maxBytes)unsafe()
  const bytes=Buffer.alloc(current.size)
  for(let i=0;i<bytes.length;){
   const n=readSync(fd,bytes,i,bytes.length-i)
   if(!n)unsafe()
   i+=n
  }
  if(fstatSync(fd).size!==bytes.length||!same(current,regular(file)))unsafe()
  return bytes
 }finally{closeSync(fd)}
}
function writeNew(path,bytes){
 const fd=openSync(path,'wx',0o600)
 try{
  const created=fstatSync(fd)
  writeFileSync(fd,bytes)
  fsyncSync(fd)
  return created
 }finally{closeSync(fd)}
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
 function load(){
  try{
   const p=paths()
   const info=p&&regular(p.file)
   if(!info)return {state:'cold'}
   if(info.size<=1+nonceBytes+tagBytes||info.size>maxBytes)return {state:'invalid'}
   const bytes=read(p.file,info)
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
  }catch{return {state:'unavailable'}}
 }
 function save(value){
  let temp,created,key
  try{
   if(!value||typeof value!=='object')return false
   const data=serialize(value)
   if(data.length+1+nonceBytes+tagBytes>maxBytes)return false
   const p=paths(true),before=regular(p.file)
   key=getKey(p.key,!before)
   const nonce=randomBytes(nonceBytes)
   const cipher=createCipheriv('aes-256-gcm',key,nonce,{authTagLength:tagBytes})
   cipher.setAAD(p.aad)
   const bytes=Buffer.concat([Buffer.from([version]),nonce,cipher.update(data),cipher.final(),cipher.getAuthTag()])
   temp=join(p.dir,'.'+randomBytes(16).toString('hex')+'.tmp')
   created=writeNew(temp,bytes)
   if(paths()?.file!==p.file||!same(created,regular(temp)))return false
   const current=regular(p.file)
   if(before?!same(before,current):current)return false
   renameSync(temp,p.file)
   created=null
   return true
  }catch{return false}
  finally{
   key?.fill(0)
   if(created)try{if(same(created,regular(temp)))unlinkSync(temp)}catch{/* Never remove a replacement. */}
  }
 }
 function clear(){
  try{
   const p=paths()
   if(p&&regular(p.file))unlinkSync(p.file)
   return true
  }catch{return false}
 }
 return {load,save,clear}
}
