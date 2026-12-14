import {readFileSync,lstatSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {strictJSON} from './strict-json.mjs'

const levels=['critical','high','moderate','low']
const object=value=>!!value&&typeof value==='object'&&!Array.isArray(value)
const invalid={status:'invalid'}
function advisory(file,hash,scripts){
 if(file===undefined)return {status:'missing'}
 try{
  const entry=lstatSync(file)
  if(!entry.isFile()||entry.size>1024*1024)return invalid
  const r=strictJSON(readFileSync(file,'utf8').replace(/^\uFEFF/,''))
  if(r?.version!==1||typeof r.lockSha256!=='string'||!/^[a-f0-9]{64}$/.test(r.lockSha256)||
   typeof r.checkedAt!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(r.checkedAt))return invalid
  const when=new Date(r.checkedAt),age=Date.now()-when
  if(!Number.isFinite(age)||age<0||when.toISOString()!==r.checkedAt.replace(/(\d\d:\d\d:\d\d)Z$/,'$1.000Z'))return invalid
  if(!object(r.findings)||Object.keys(r.findings).length!==levels.length||
   levels.some(k=>!Number.isSafeInteger(r.findings[k])||r.findings[k]<0)||!Array.isArray(r.reviewedScripts))return invalid
  if(r.lockSha256!==hash)return {status:'stale',reason:'Lockfile changed',checkedAt:r.checkedAt}
  if(r.reviewedScripts.some(name=>!scripts.includes(name))||new Set(r.reviewedScripts).size!==r.reviewedScripts.length)return invalid
  if(age>30*86400000)return {status:'stale',reason:'Over 30 days old',checkedAt:r.checkedAt}
  return {status:'reported',checkedAt:r.checkedAt,findings:r.findings,reviewedScripts:r.reviewedScripts}
 }catch{return invalid}
}

// Lockfile declarations only. Never copy registry URLs, paths or arbitrary report fields.
export function supplyCheck(dir,advisoryFile=undefined){
 try{
  const bytes=readFileSync(join(dir,'package-lock.json'))
  const lockSha256=createHash('sha256').update(bytes).digest('hex')
  const map=strictJSON(bytes.toString('utf8').replace(/^\uFEFF/,'')).packages
  if(!object(map)||!object(map['']?.dependencies))throw Error()
  const packages=[],scripts=[]
  let integrity=0,direct=0
  for(const [key,p] of Object.entries(map)){
   if(!key)continue
   const name=key.split('node_modules/').at(-1)
   if(!/^(?:@[\w.-]+\/)?[\w.-]+$/.test(name)||typeof p?.version!=='string'||!/^[\w.+-]+$/.test(p.version))throw Error()
   const id=name+'@'+p.version
   const isDirect=key==='node_modules/'+name&&Object.hasOwn(map[''].dependencies,name)
   const declared=typeof p.integrity==='string'&&/^sha(?:1|256|384|512)-[a-zA-Z0-9+/]+=*$/.test(p.integrity)
   if(declared)integrity++
   if(isDirect)direct++
   if(p.hasInstallScript===true&&!scripts.includes(id))scripts.push(id)
   packages.push({id,...(isDirect?{direct:true}:{}),...(!declared?{missingIntegrity:true}:{})})
  }
  const advisoryReport=advisory(advisoryFile,lockSha256,scripts)
  if(direct!==Object.keys(map[''].dependencies).length)throw Error()
  return {lockSha256,direct,total:packages.length,integrity,scripts,packages,advisory:advisoryReport}
 }catch{return {unavailable:true,advisory:{status:'unverified'}}}
}
