import {observeDocuments} from './documentation-state.mjs'
import {sourceAllowed} from './source-policy.mjs'
import {discover,documentId} from './document-sources.mjs'
import {semantics} from './health.mjs'
import {readFileSync,existsSync,realpathSync,statSync} from 'node:fs'
import {relative,resolve,dirname,basename,isAbsolute} from 'node:path'
import {createHash} from 'node:crypto'
import {indexResources} from './resource-index.mjs'
import {completeRegistry} from './registry.mjs'
import {inspectArchitecture} from './architecture.mjs'
import {inspectPrototype,hybrid} from './prototype-model.mjs'
import {dependencyFiles} from './test-impact.mjs'
import {testSources} from './test-sources.mjs'
import {validate} from './validate.mjs'
export const digest=data=>createHash('sha256').update(typeof data==='string'||Buffer.isBuffer(data)?data:JSON.stringify(data)).digest('hex')
const slash=s=>s.replaceAll('\\','/')
const short=data=>digest(data).slice(0,16)
// Property order is not data. Preserve list order and the original text of each document.
export const revisionOf=value=>short(JSON.stringify(value,(_,v)=>
 v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v))
export function inventory(input,m,options={}){
 const {root,legacy,origins}=input,base=legacy?dirname(realpathSync(legacy)):root
 let staleInput=false
 const missingFiles=new Set(),expectedPaths=new Map()
 const texts=new Map()
 const docs=input.files.map(file=>{
  const path=slash(relative(root,file)),text=readFileSync(file,'utf8').replace(/^\uFEFF/,'')
  if(input.inputs?.has(file)&&input.inputs.get(file).replace(/^\uFEFF/,'')!==text)staleInput=true
  const id=documentId(path,text)
  texts.set(path,text)
  return {id,path,title:text.match(/^#\s+(.+)$/m)?.[1]||basename(file,'.md'),hash:digest(text)}
 }).sort((a,b)=>a.path.localeCompare(b.path,'en'))
 const {nodes,links,warnings,rules,stages,compatibility}=validate(m,docs,!!input.model&&input.model!==m)
 warnings.push(...input.manifest?.warnings||[])
 const sizes=new Map(),prototypes=new Map(),assets=new Map(),owned=new Map(),hashes=new Map(),watched=new Set()
 function fileHash(root,path,missing=false){
  if(!sourceAllowed(path,'inventory'))throw Error('Lokasi tidak diizinkan '+path)
  const f=resolve(root,path)
  if(!existsSync(f)&&missing){missingFiles.add(f);return null}
  const real=realpathSync(f),part=relative(root,real)
  if(!sourceAllowed(part,'inventory')||part.startsWith('..')||!statSync(real).isFile())throw Error('Berkas di luar cakupan '+path)
  expectedPaths.set(f,real)
  sizes.set(f,statSync(real).size)
  if(!hashes.has(real))hashes.set(real,digest(readFileSync(real)))
  return hashes.get(real)
 }
 const attach=(id,key,value)=>{
  if(!owned.has(id))owned.set(id,[])
  owned.get(id).push([key,value])
 }
 function asset(owner,path,kind,explicit){
  if(!path&&explicit)throw Error('Lokasi aset diperlukan '+explicit)
  if(!path)return
  if(typeof path!=='string'||!/\.(?:png|jpe?g|webp)$/i.test(path))throw Error('Periksa gambar '+owner)
  path=slash(path)
  const id=explicit||'AST-'+short(path)
  if(assets.has(id)&&assets.get(id).path!==path)throw Error('ID aset merujuk dua lokasi '+id)
  if(nodes.has(id))throw Error('Konflik ID aset '+id)
  const hash=fileHash(base,path,true)
  if(!hash)warnings.push(id+' · aset tidak ditemukan · '+path)
  if(!assets.has(id))assets.set(id,{id,path,hash})
  attach(owner,kind,hash)
  links.push({from:owner,to:id,field:kind})
 }
 const projectRoot=basename(root)==='.room'?dirname(root):root
 const files=[],mapped=new Map(),missingCode=new Map()
 function track(id,name,test=false){
  const path=slash(name)
  if(m.architectureVersion&&(!path||/^(?:[a-z]:|\/)|(?:^|\/)(?:\.room|\.{1,2})(?:\/|$)/i.test(path)))throw Error('Periksa lokasi kode '+path)
  const key=JSON.stringify([id,path])
  if(mapped.has(key))throw Error('Pemetaan kode ganda '+id+' · '+path)
  mapped.set(key,true)
  const hash=fileHash(projectRoot,path,true)
  if(hash)watched.add(resolve(projectRoot,path))
  const usable=hash&&(!test||statSync(resolve(projectRoot,path)).size>0)
  if(!hash&&!m.architectureVersion){
   const warning=id+' · berkas kode belum ditemukan '+name
   warnings.push(warning)
   missingCode.set(warning,{id,path})
  }
  const item=nodes.get(id)?.item
  const platformId=m.targets?.length?(item?.platformId||nodes.get(item?.screenId)?.item?.platformId):undefined
  files.push({targetId:id,path,found:!!usable,test,platformId,hash})
  return usable?hash:null
 }
 for(const [id,{type,item}] of nodes){
  if(type==='screens'){
   for(const v of item.views??[])for(const key of ['design','actual','before'])asset(m.schemaVersion?v.id:id,v[key],key,v[key+'AssetId'])
   if(hybrid(item)){
    const read=path=>{fileHash(base,path);return readFileSync(resolve(base,path))}
    const info=inspectPrototype(m,item,base,read,watched)
    prototypes.set(id,info)
    if(info.prototypeState==='stale')warnings.push(id+' · '+info.prototypeReason)
    attach(id,'prototype',info.current||info.prototypeState)
    for(const shot of item.codePrototype?.views||[]){
     if(!shot.image.startsWith('assets/prototypes/')||!shot.image.endsWith('.png'))throw Error('Lokasi prototipe tidak sah')
     if(existsSync(resolve(base,shot.image)))asset(m.schemaVersion&&nodes.has(shot.viewId)?shot.viewId:id,shot.image,'prototype',shot.assetId)
    }
   }
   for(const o of item.options??[]){
    asset(id,o.image,'option')
    for(const v of o.views??[])asset(id,v.design,'option')
   }
  }
  if(type==='components')asset(id,item.image,'component')
  if(m.schemaVersion&&['bindings','services','entities','endpoints','screens','implementations'].includes(type)&&item.source){
   attach(id,'source',track(id,item.source.split('#')[0]))
  }
  if(m.architectureVersion&&type==='cases'&&item.testFile){
   attach(id,'testFile',track(id,item.testFile,true))
  }
  if(type==='evidence'&&!/^https?:\/\//.test(item.ref)){
   const h=fileHash(root,item.ref.split('#')[0],true)
   if(!h)warnings.push(id+' · referensi bukti belum ditemukan')
   else if(item.sha256&&item.sha256!==h)warnings.push(id+' · isi bukti berubah')
   attach(id,'ref',h)
  }
 }
 if(!m.schemaVersion)for(const c of m.components??[])asset(m.id||'project',c.image,'component')
 const extra=new Map()
 if(m.architectureVersion)for(const {targetId,path} of m.codeLayout?.sources||[]){
  const type=nodes.get(targetId)?.type
  if(!['implementations','modules','features','screens','bindings','services','entities','endpoints','components'].includes(type))throw Error('Sasaran kode tidak ditemukan atau tidak sesuai '+targetId)
  if(!extra.has(targetId))extra.set(targetId,[])
  extra.get(targetId).push(path)
  attach(targetId,path,track(targetId,path))
 }
 const architecture=m.architectureVersion?inspectArchitecture(m,{rules,nodes},projectRoot,files):undefined
 const sources=testSources(root,m,watched,options)
 // Local discovery is an optional projection, not a change to the indexed project.
 const {files:listed,reports,limits}=options.discoverTests&&!m.schemaVersion?testSources(root,m):sources
 // A consumer's proof also depends on the mapped modules it imports.
 if(architecture?.dependencies?.length)for(const {targetId,path} of files){
  for(const file of dependencyFiles(architecture,path))attach(targetId,'import '+file,fileHash(projectRoot,file,true))
 }
 indexResources(base,m,assets,links,nodes,warnings,fileHash,short)
 const records=new Map()
 for(const [id,{type,item,parent}] of nodes){
  const owner=parent||id
  const source=type==='documents'?item.path:origins.get(owner)||(legacy?basename(legacy):'INDEX.md')
  const name=item.name||item.label||item.text||item.title||id
  const {evidenceIds,evidence,status,tests,...inputs}=item
  const attrs={id,type,name,source,hash:short([item,owned.get(id)])}
  if(item.source)attrs.code=item.source
  if(m.architectureVersion&&type==='cases'&&item.testFile)attrs.code=item.testFile
  if(extra.has(id))attrs.codeFiles=extra.get(id)
  records.set(id,{...attrs,base:short([inputs,owned.get(id)])})
 }
 for(const a of assets.values())a.bytes=sizes.get(resolve(base,a.path))
 for(const a of assets.values())records.set(a.id,{id:a.id,type:'assets',name:basename(a.path),source:a.path,hash:a.hash,base:a.hash})
 // A target stamp includes relevant contracts, not a mutable pass/fail flag or its own evidence.
 const deps=new Map()
 const edge=(id,to)=>{if(!deps.has(id))deps.set(id,new Set());deps.get(id).add(to)}
 for(const {from,to,field} of links){
  if(['evidenceIds','affectedIds'].includes(field)||['runs','evidence','events','findings'].includes(nodes.get(from)?.type))continue
  edge(from,to)
  if(nodes.get(from)?.type==='implementations'&&field!=='platformId')edge(to,from)
  if(['bindings','cases'].includes(nodes.get(from)?.type)||['actions','views'].includes(field)||['requirementId','featureId'].includes(field))edge(to,from)
 }
 const fingerprints=Object.create(null)
 for(const [id,r] of records){
  const related=new Set([id])
  for(const key of related)for(const target of deps.get(key)??[])related.add(target)
  fingerprints[id]=short([...related].sort().map(key=>[key,records.get(key)?.base]))
  r.fingerprint=fingerprints[id]
  delete r.base
 }
 completeRegistry(m,records,links,files,docs,architecture)
 for(const [id,r] of records)fingerprints[id]??=r.fingerprint
 const entries=[...records.values()].sort((a,b)=>a.id.localeCompare(b.id,'en'))
 // Keep the historical evidence algorithm independent of the project revision.
 const revision=revisionOf([m,docs,entries.map(({id,type,hash})=>
  [id,type,type==='code'||type==='assets'?hash:owned.get(id)]),{files:listed,reports,limits},input.language])
 const legacyHash=legacy&&digest(readFileSync(legacy))
 function verifySource(){
  if(staleInput)throw Error('Source changed during indexing. Read it again.')
  const fresh=discover(root).rows.map(r=>r.path).sort()
  const stale=()=>{throw Error('Source changed during update. Review the latest revision and retry.')}
  if(JSON.stringify(fresh)!==JSON.stringify(docs.map(x=>x.path).sort()))stale()
  for(const doc of docs)if(digest(readFileSync(resolve(root,doc.path),'utf8').replace(/^\uFEFF/,''))!==doc.hash)stale()
  if(legacy&&digest(readFileSync(legacy))!==legacyHash)stale()
  for(const path of missingFiles)if(existsSync(path))stale()
  for(const [path,real] of expectedPaths)if(realpathSync(path)!==real)stale()
  for(const [file,hash] of hashes)if(digest(readFileSync(file))!==hash)stale()
 }
 // Reuse the v1 document fingerprint, even for indexes created before move previews.
 const matchesDocument=(entry,hash)=>short([{id:entry.id,path:entry.source,title:entry.name,hash},undefined])===entry.hash
 const historyHashes=Array.isArray(m.history)&&m.history.length?m.history.map(x=>digest([x])):undefined
 const inv={root,compatibility,verifySource,matchesDocument,historyHashes,semantics:semantics(nodes),project:m.id,sources,prototypes,architecture,entries,links,rules,stages,assets:[...assets.values()],docs,fingerprints,revision,warnings,missingCode,nodes,owned,watched}
 Object.defineProperty(inv,'documentTexts',{value:texts})
 return m.schemaVersion===1&&!legacy&&basename(root)==='.room'?observeDocuments(m,inv,texts,files):inv
}
