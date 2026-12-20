// Local transport for dependencies only. Never install without a trusted external digest.
import {openSync,closeSync,writeFileSync,readSync,readFileSync,fstatSync,mkdirSync,readdirSync,statSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {createHash} from 'node:crypto'
import {deflateRawSync,inflateRawSync} from 'node:zlib'
import {noticeName,notices} from './third-party.mjs'
import {locate,sha} from './runtime-check.mjs'
import {installGeneration} from './studio-runtime.mjs'

const MiB=1024**2,noticePath='node_modules/'+noticeName
export function kitPath(name){
 if(typeof name!=='string'||!name.startsWith('node_modules/')||name.length>1024||
    name.split('/').some(p=>!p||/[. ]$|[\\:\x00-\x1f<>|"*?]|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(p)))
  throw Error('Invalid kit entry')
 return name
}
function manifest(spec){
 const {target,version,lockHash}=spec
 return {format:'genora-runtime-1',target,version,lockHash,node:'>=22.12',requiresNpm:false}
}
function pack(spec,file){
 const selected=locate(spec)
 if(!selected.verified)throw Error('Run prepare on the source computer first')
 const packages=[],files=[]
 function walk(dir){
  for(const item of readdirSync(join(selected.path,dir),{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
   if(['.bin','.package-lock.json'].includes(item.name))continue
   const name=kitPath(dir+'/'+item.name),pkg=spec.lock.packages[name]
   if(name===noticePath&&item.isFile())continue
   if(pkg)packages.push({name,version:pkg.version,license:pkg.license||'See package files'})
   if(item.isDirectory())walk(name)
   else if(item.isFile())files.push(name)
   else throw Error('Only regular files can be packed')
  }
 }
 walk('node_modules')
 const {text,summary}=notices(selected.path,spec.lock,packages.map(pkg=>pkg.name))
 files.push(noticePath)
 const fd=openSync(file,'wx',0o600)
 function json(data){
  const bytes=Buffer.from(JSON.stringify(data)),len=Buffer.alloc(4)
  len.writeUInt32BE(bytes.length)
  writeFileSync(fd,len);writeFileSync(fd,bytes)
 }
 try{
  json({...manifest(spec),packages,count:files.length,notices:{path:noticePath,...summary}})
  for(const name of files){
   const path=join(selected.path,name),data=name===noticePath?Buffer.from(text):readFileSync(path)
   const body=data.length>512?deflateRawSync(data,{level:3}):data
   json({name,size:data.length,bytes:body.length,exec:name!==noticePath&&!!(statSync(path).mode&0o111),sha256:sha(data)})
   writeFileSync(fd,body)
  }
 }finally{closeSync(fd)}
}
function stream(fd){
 const hash=createHash('sha256')
 let pos=0
 function take(n,max=64*MiB){
  if(!Number.isSafeInteger(n)||n<0||n>max)throw Error('Invalid kit length')
  const buf=Buffer.alloc(n)
  for(let i=0;i<n;){
   const count=readSync(fd,buf,i,n-i,pos)
   if(!count)throw Error('Truncated kit. Obtain a complete copy for this host and verify its SHA-256 against a trusted source before retrying.')
   i+=count;pos+=count
  }
  hash.update(buf)
  return buf
 }
 function json(){
  const bytes=take(take(4).readUInt32BE(),2*MiB)
  try{
   const value=JSON.parse(bytes)
   if(value&&typeof value==='object'&&!Array.isArray(value))return value
  }catch{}
  throw Error('Damaged kit metadata. Replace the kit and verify its SHA-256 before retrying.')
 }
 return {take,json,finish:()=>{
  if(pos!==fstatSync(fd).size)throw Error('Unexpected trailing data')
  return hash.digest('hex')
 }}
}
function verify(spec,fd,stage){
 const {take,json,finish}=stream(fd),header=json(),seen=new Set()
 for(const [k,v] of Object.entries(manifest(spec)))if(header[k]!==v)throw Error('Incompatible kit: '+k)
 if(!Array.isArray(header.packages)||!Number.isInteger(header.count)||header.count<1||header.count>100000)throw Error('Invalid kit inventory')
 let total=0,noticeHash
 for(let i=0;i<header.count;i++){
  const entry=json(),name=kitPath(entry.name),key=name.toLowerCase()
  if(seen.has(key)||!Number.isInteger(entry.size)||entry.size<0||entry.size>64*MiB||(total+=entry.size)>1024*MiB)throw Error('Duplicate or oversized entry')
  seen.add(key)
  const body=take(entry.bytes)
  let data
  try{data=entry.size>512?inflateRawSync(body,{maxOutputLength:entry.size}):body}
  catch{throw Error('Damaged kit compression. Replace the kit and verify its SHA-256 before retrying.')}
  if(data.length!==entry.size||sha(data)!==entry.sha256)throw Error('Damaged kit file. Replace the kit and verify its SHA-256 before retrying.')
  if(name===noticePath)noticeHash=entry.sha256
  if(stage){
   const dest=join(stage,name)
   mkdirSync(dirname(dest),{recursive:true})
   writeFileSync(dest,data,{flag:'wx',mode:entry.exec?0o755:0o644})
  }
 }
 if(header.notices&&(!noticeHash||header.notices.path!==noticePath||header.notices.sha256!==noticeHash))throw Error('Invalid kit notices')
 return {...header,unpackedBytes:total,sha256:finish()}
}
export function kit(spec,[action,file,flag,expected,...extra],publish=installGeneration){
 const install=action==='install'
 if(!['pack','inspect','install'].includes(action)||!file||extra.length||
    (install?flag!=='--sha256'||!/^[\da-f]{64}$/i.test(expected):flag!==undefined))
  throw Error('offline pack|inspect <file> or offline install <file> --sha256 <trusted digest>')
 if(!spec.nodeSupported||spec.libc==='unknown')throw Error('Unsupported runtime target')
 if(action==='pack')pack(spec,file)
 const fd=openSync(file,'r')
 try{
  const report=verify(spec,fd)
  if(install){
   if(report.sha256!==expected.toLowerCase())throw Error('Kit SHA-256 mismatch. Stop and confirm the expected digest with the kit provider before replacing the file.')
   publish(spec,stage=>{
    if(verify(spec,fd,stage).sha256!==report.sha256)throw Error('Kit changed during installation')
   },{force:true})
  }
  return {...report,installed:install}
 }finally{closeSync(fd)}
}
