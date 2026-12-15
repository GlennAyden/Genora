import {basename,dirname,posix} from 'node:path'
import {discoveryPath,discoveryReader,testImports} from './test-sources.mjs'
import {sourceAllowed} from './source-policy.mjs'
import {assertionSignals} from './scan-test-signals.mjs'
import {reconcileDeclarations} from './scan-cases.mjs'

// Advisory links never rewrite a case's primary target. Use only the test
// files declared by this project. A shared handler alone proves no branch.
const cache=new WeakMap()
const safe=p=>typeof p==='string'&&sourceAllowed(p,'checkpoint')&&discoveryPath(p)
const stem=p=>p.replace(/\.[cm]?[jt]sx?$/,'')
const pathOf=p=>typeof p==='string'?p.split('#')[0].replaceAll('\\','/').replace(/^\.\//,''):''
function links(m,inv){
 const data=new Map(),limits=new Set(),services=new Map((m.services||[]).map(r=>[r.id,pathOf(r.source)]))
 const declared=new Map(),handlers=new Map(),files=new Set()
 const add=(map,k,v)=>{if(!map.has(k))map.set(k,[]);map.get(k).push(v)}
 for(const op of m.endpoints||[]){
  if(!/^[A-Za-z_$][\w$]{0,95}$/.test(op.handler||''))continue
  for(const p of new Set([services.get(op.serviceId),pathOf(op.source)]))if(safe(p)){
   files.add(p)
   add(handlers,p+'#'+op.handler,op.id)
  }
 }
 if(!handlers.size)return {data,limits}
 for(const c of m.cases||[]){
  const path=pathOf(c.testFile)
  if(safe(path)&&/\.[cm]?[jt]sx?$/.test(path))add(declared,path,{c,result:{id:c.id}})
 }
 const read=discoveryReader(dirname(inv.root),{byteLimit:4*1024*1024})
 const matches=new Map()
 for(const p of files){
  const key=stem(p)
  add(matches,key,p)
  const start=key.lastIndexOf('/src/')
  if(start>=0||key.startsWith('src/'))add(matches,'@/'+key.slice(start<0?4:start+5),p)
 }
 let count=0
 for(const [path,records] of declared){
  if(++count>128){limits.add('Test declaration lookup capped. Review remaining handlers.');break}
  try{
   const body=read(path),imports=[]
   for(const specifier of new Set(testImports(body,{aliases:true}))){
    const relative=/^\.\.?\//.test(specifier)
    if(!relative&&!specifier.startsWith('@/'))continue
    const key=stem(relative?posix.join(posix.dirname(path),specifier):specifier)
    const hits=matches.get(key)
    if(hits?.length!==1)continue
    imports.push({specifier,path:hits[0]})
   }
   if(!imports.length)continue
   reconcileDeclarations(path,body,records)
   const lines=new Map(),range={}
   for(const {result} of records)if(result.status==='matched')add(lines,result.line,result.id)
   const signals=assertionSignals(path,body,{imports,limits:range})
   if(range.truncated)limits.add('Some assertion references exceeded the scan budget.')
   for(const r of signals){
    const owners=lines.get(r.line)
    if(owners?.length!==1||r.basis!=='asserted call')continue
    for(const id of handlers.get(r.source+'#'+r.symbol)||[])
     add(data,id,{caseId:owners[0],path,line:r.assertionLine,symbol:r.symbol})
   }
  }catch{limits.add('Some mapped test declarations could not be inspected.')}
 }
 return {data,limits}
}

export function handlerAssertions(m,inv,operations){
 if(!m.schemaVersion||!inv.root||basename(inv.root)!=='.room'||!operations.length)return {items:[],limits:[]}
 if(!cache.has(inv))cache.set(inv,links(m,inv))
 const {data,limits}=cache.get(inv)
 return {items:operations.flatMap(id=>(data.get(id)||[]).map(item=>({...item,operationId:id}))),limits}
}
