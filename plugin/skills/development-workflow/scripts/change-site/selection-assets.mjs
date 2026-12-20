import {sameIdentity} from './file-identity.mjs'
import {protectFile} from './checkpoints.mjs'
import {createHash} from 'node:crypto'
import {closeSync,constants,fstatSync,fsyncSync,lstatSync,mkdirSync,openSync,readFileSync,realpathSync,unlinkSync,writeFileSync} from 'node:fs'
import {extname,join} from 'node:path'
import {variantKey} from './platform-views.mjs'

const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const fold=s=>s.normalize('NFC').toLowerCase().replaceAll('\\','/').replace(/\/(?:\.?\/)+/g,'/')
const reserved=/^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i
const safeId=s=>typeof s==='string'&&/^[\w-]+$/.test(s)&&!reserved.test(s)
function image(path){
 if(typeof path!=='string'||!/\.(?:png|webp|jpe?g)$/i.test(path))throw Error('Aset desain tidak valid')
 const parts=path.replaceAll('\\','/').split('/')
 while(parts[0]==='.')parts.shift()
 if(parts.some(x=>!x||/[. ]$|[<>:"|?*\x00-\x1f]/.test(x)||reserved.test(x)||/^(?:\.git|\.genora|\.env.*|credentials|secrets|node_modules)$/i.test(x)))
  throw Error('Lokasi aset tidak aman · '+path)
 return parts.join('/')
}
function managed(screen,option,path){
 if(option.managed!==true||!['A','B','C'].includes(option.id))return false
 const parts=path.split('/')
 if(parts.some(x=>!/^[\w-][\w .-]*$/.test(x)))return false
 if(parts[0]==='alternatives')return parts.length===3&&parts[1]===option.id
 return safeId(screen.explorationId)&&path.startsWith('assets/explorations/'+screen.explorationId+'/'+option.id+'/')
}
function references(model,texts){
 const raw=[JSON.stringify(model),...texts].join('\n')
 const decoded=raw.replace(/(?:%[a-f0-9]{2})+/gi,x=>{try{return decodeURIComponent(x)}catch{return x}})
 const all=fold(raw+'\n'+decoded)
 return path=>{
  const key=fold(path)
  if(all.includes(key))return true
  const parts=key.split('/')
  // Relative artwork links and Obsidian's short links can omit leading folders.
  for(let i=1;i<parts.length;i++){
   const tail=parts.slice(i).join('/')
   if(['[[','](','<','"',"'","../"].some(prefix=>all.includes(prefix+tail)))return true
  }
  return false
 }
}
const same=(a,b)=>sameIdentity(a,b)&&a.birthtimeNs===b.birthtimeNs
const stamp=stat=>[stat.dev,stat.ino,stat.birthtimeNs,stat.mtimeNs,stat.ctimeNs,stat.size,stat.nlink].join('-')

// Planning is read-only. Publish references only after all active copies are durable.
export function assetPlan(folder){
 const root=realpathSync.native(folder)
 const inputs=new Map(),copies=new Map(),discarded=new Set(),keep=new Set(),created=new Map()
 let report,staged=false,closed=false
 function locate(path,create=false){
  let dir=root
  const parts=path.split('/')
  for(const part of parts.slice(0,-1)){
   dir=join(dir,part)
   if(create&&!lstatSync(dir,{throwIfNoEntry:false}))mkdirSync(dir)
   const st=lstatSync(dir,{bigint:true})
   if(!st.isDirectory()||st.isSymbolicLink()||realpathSync.native(dir)!==dir)throw Error('Direktori aset tidak aman · '+path)
  }
  return join(dir,parts.at(-1))
 }
 function inspect(path,expected){
  const file=locate(path)
  const st=lstatSync(file,{bigint:true})
  if(!st.isFile()||st.isSymbolicLink()||realpathSync.native(file)!==file)throw Error('Periksa berkas desain · '+path)
  const fd=openSync(file,constants.O_RDONLY|(constants.O_NOFOLLOW||0))
  try{
   const before=fstatSync(fd,{bigint:true})
   if(!same(st,before)||expected&&stamp(before)!==expected.stamp)throw Error('Aset telah berubah · '+path)
   const bytes=readFileSync(fd)
   const digest=hash(bytes)
   if(!bytes.length||stamp(before)!==stamp(fstatSync(fd,{bigint:true}))||expected&&digest!==expected.hash)
    throw Error('Aset kosong atau berubah · '+path)
   return {file,st,bytes,hash:digest,stamp:stamp(before)}
  }finally{closeSync(fd)}
 }
 function source(src){
  if(report)throw Error('Rencana sudah ditutup')
  const path=image(src)
  if(!inputs.has(path)){
   const {hash,stamp,st}=inspect(path)
   inputs.set(path,{hash,stamp,single:st.nlink===1n})
  }
  return path
 }
 function promote(screen,view,option,src,prototype=false){
  const from=source(src),digest=inputs.get(from).hash
  keep.add(fold(from))
  const device=String(view.device||'Desktop').toLowerCase().replace(/[^\w-]+/g,'-')
  const fields=[screen.id,device]
  if(screen.platformId)fields.unshift(screen.platformId)
  const signature=hash(JSON.stringify([fields,view.id,variantKey(view),digest]))
  if(screen.platformId)fields.push(view.id||'VIEW-'+signature.slice(0,16))
  if(!fields.every(safeId))throw Error('Identitas aset tidak aman')
  const group=prototype?'prototypes':'designs'
  const to=['assets',group,...fields,(prototype?'prototype-':'design-')+signature.slice(0,24)+extname(from).toLowerCase()].join('/')
  copies.set(to,{from,to,hash:digest})
  return {design:to,designAssetId:(prototype?'AST-PR-':'AST-')+signature.slice(0,24)}
 }
 function discard(screen,option,src){
  const path=source(src)
  if(!managed(screen,option,path)||!inputs.get(path).single||discarded.has(path))keep.add(fold(path))
  discarded.add(path)
 }
 function finish(model,texts=[]){
  if(report)throw Error('Rencana sudah ditutup')
  const used=references(model,texts),remove=[],protectedPaths=[]
  for(const path of discarded)(keep.has(fold(path))||used(path)?protectedPaths:remove).push(path)
  if(remove.length&&!copies.size)throw Error('Pilih desain aktif sebelum membersihkan alternatif')
  const promotions=[...copies.values()]
  report={promotions,remove,protected:protectedPaths,hash:hash(JSON.stringify([promotions,remove,[...inputs]]))}
  return structuredClone(report)
 }
 function verify(){
  if(!staged||closed)throw Error('Salinan desain belum aktif')
  for(const {to,hash} of copies.values()){
   const actual=inspect(to)
   if(actual.st.nlink!==1n||actual.hash!==hash)throw Error('Salinan desain berbeda · '+to)
  }
  return true
 }
 function rollback(){
  if(closed)return
  closed=true
  for(const [path,identity] of created){
   try{
    const current=inspect(path)
    if(same(current.st,identity)&&current.st.nlink===1n&&current.hash===copies.get(path).hash)unlinkSync(current.file)
   }catch{/* Keep any concurrent or unreadable edit. */}
  }
 }
 function stage(){
  if(!report||closed||staged)throw Error('Periksa rencana pilihan')
  try{
   for(const [path,input] of inputs)inspect(path,input)
   for(const {from,to} of copies.values()){
    const file=locate(to,true)
    if(lstatSync(file,{throwIfNoEntry:false}))continue
    const {bytes}=inspect(from,inputs.get(from))
    const fd=openSync(file,'wx')
    try{
     created.set(to,fstatSync(fd,{bigint:true}))
     writeFileSync(fd,bytes)
     fsyncSync(fd)
    }finally{closeSync(fd)}
   }
   staged=true
   verify()
  }catch(e){rollback();throw e}
 }
 function cleanup(model={},texts=[]){
  if(!staged||closed)throw Error('Pilihan belum tersimpan')
  const skipped=[],used=references(model,texts)
  try{verify()}catch{closed=true;return [...report.remove]}
  closed=true
  for(const path of report.remove){
   try{
    const current=inspect(path,inputs.get(path))
    if(current.st.nlink!==1n||used(path))skipped.push(path)
    else{
     protectFile(current.file,current.bytes)
     const checked=inspect(path,inputs.get(path))
     if(checked.st.nlink===1n)unlinkSync(checked.file)
     else skipped.push(path)
    }
   }catch{skipped.push(path)}
  }
  return skipped
 }
 return {promote,discard,finish,stage,rollback,verify,cleanup}
}
