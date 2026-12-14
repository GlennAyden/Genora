import {createHash} from 'node:crypto'
import {inspectDelta} from './content-index.mjs'
export const keyOf=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0,20)

// Complete the existing index after computing evidence fingerprints. Descriptive
// edges to files and owner documents must not invalidate unrelated evidence.
export function completeRegistry(m,records,links,files,docs,architecture){
 const byPath=new Map(docs.map(d=>[d.path,d.id]))
 const add=(id,type,name,source,hash)=>{
  if(records.has(id))throw Error('ID turunan bertabrakan · '+id)
  records.set(id,{id,type,name,source,hash,fingerprint:hash})
 }
 if(m.id&&m.schemaVersion)add(m.id,'projects',m.title||m.id,'INDEX.md',keyOf([m.title,m.capabilities,m.schemaVersion]))
 if(!m.schemaVersion&&links.some(e=>e.from===(m.id||'project'))&&!records.has(m.id||'project'))add(m.id||'project','projects',m.title||'Proyek','studio.json',keyOf(m.title||'project'))
 for(const x of records.values()){
  const owner=byPath.get(x.source)
  if(owner&&owner!==x.id)links.push({from:x.id,to:owner,field:'document'})
 }
 const ids=new Map()
 for(const {targetId,path,found,hash,test} of files){
  if(!ids.has(path)){
   const id='SRC-'+keyOf(path)
   ids.set(path,id)
   add(id,'code',path,path,hash||keyOf([path,found]))
  }
  links.push({from:targetId,to:ids.get(path),field:test?'testFile':'source'})
 }
 for(const {from,to} of architecture?.dependencies||[]){
  if(ids.has(from)&&ids.has(to))links.push({from:ids.get(from),to:ids.get(to),field:'imports'})
 }
 for(const s of m.screens||[]){
  const p=s.codePrototype
  if(!p)continue
  add(p.id,'prototypes',s.name+' · '+p.revision,records.get(s.id).source,keyOf(p))
  links.push({from:s.id,to:p.id,field:'codePrototype'})
  for(const t of p.views)if(records.has(t.assetId))links.push({from:p.id,to:t.assetId,field:'prototypeImage'})
 }
 const seen=new Set()
 for(let i=links.length-1;i>=0;i--){
  const x=links[i],key=JSON.stringify([x.from,x.to,x.field])
  if(!records.has(x.from)||!records.has(x.to))throw Error('Relasi tidak lengkap · '+x.from+' → '+x.to)
  if(seen.has(key))links.splice(i,1)
  seen.add(key)
 }
}
export function registry(m,inv){
 const issues=[]
 let delta={newProject:true,changed:[],removed:[],impacted:[]}
 if(inv.root)delta=inv.delta||inspectDelta(inv.root,inv).delta
 if(!m.schemaVersion)issues.push('Sumber lama. Hanya relasi yang dapat dikenali yang ditampilkan.')
 if(delta.newProject)issues.push('Belum ada indeks sebelumnya untuk membandingkan revisi.')
 return {integrity:inv.integrity,entries:inv.entries||[],links:inv.links||[],revision:inv.revision,previous:delta.previous,issues,delta}
}
