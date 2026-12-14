import {createHash} from 'node:crypto'
import {existsSync,readFileSync,writeFileSync,linkSync,copyFileSync} from 'node:fs'
import {relative,join} from 'node:path'

const hash=s=>createHash('sha256').update(s).digest('hex').slice(0,16)
const legacy=/^(?:doc-\d+|referensi-\d+|change-\d+-\d+|0[1-7]-[a-z]+)\.html$/
function readMap(dir,project,explicit){
 if(!dir)return {aliases:{}}
 try{
  const file=join(dir,'assets','document-routes.json')
  if(existsSync(file)){
   const data=JSON.parse(readFileSync(file,'utf8'))
   if(data.project===project&&data.version===1&&data.aliases)return data
   if(explicit)throw Error('Previous export belongs to a different project')
  }else if(explicit){
   // A pre-map export can be supplied explicitly. Read only its JSON, never its JS.
   const text=readFileSync(join(dir,'assets','documents.js'),'utf8')
   const rows=JSON.parse(text.replace(/^export default /,'')).items
   return {aliases:Object.fromEntries(rows.map(x=>[x.url,x.id]))}
  }
 }catch(err){console.warn('Previous document map unavailable:',err.message)}
 return {aliases:{}}
}
export function documentRoutes(pages,inv,source,id,previous,explicit){
 const project=hash(id?'project:'+id:source)
 const old=readMap(previous,project,explicit)
 const docs=new Map(inv.docs.map(x=>[x.path,x.id]))
 const aliases=new Map(),ids=new Set(),urls=new Set()
 for(const [name,owner] of Object.entries(old.aliases)){
  if(legacy.test(name)&&typeof owner==='string'&&/^[\w-]+$/.test(owner))aliases.set(name,owner)
 }
 const uncertain=Array.isArray(old.uncertain)?old.uncertain.filter(k=>aliases.has(k)):[]
 for(const page of pages){
  const path=relative(source,page.file).replaceAll('\\','/')
  const key=docs.get(path)||'DOC-'+hash(path)
  if(ids.has(key))throw Error('Duplicate document ID: '+key)
  ids.add(key)
  page.documentId=key
  page.alias=page.url
  const url='document-'+(/^(?:[A-Z0-9_-]{1,120}|DOC-[a-f0-9]{16})$/.test(key)?key:'id-'+hash(key))+'.html'
  if(urls.has(url.toLowerCase()))throw Error('Conflicting document route: '+key)
  urls.add(url.toLowerCase())
  page.url=url
  if(!aliases.has(page.alias)){
   aliases.set(page.alias,key)
   if(/^doc-|^change-|^referensi-/.test(page.alias))uncertain.push(page.alias)
  }
 }
 return {version:1,project,aliases:Object.fromEntries(aliases),uncertain}
}
export function emitAliases(output,map,pages){
 writeFileSync(join(output,'assets/document-routes.json'),JSON.stringify(map),{flag:'wx'})
 const byId=new Map(pages.map(x=>[x.documentId,x.url]))
 for(const [name,id] of Object.entries(map.aliases)){
  const target=byId.get(id),file=join(output,name)
  if(!target){
   writeFileSync(file,'<!doctype html><html lang="en"><meta charset="utf-8"><title>Document unavailable</title><main><h1>Document unavailable</h1><p>This link belongs to a document missing from this export.</p><a href="studio.html?view=Documents">Browse documents</a></main></html>',{flag:'wx'})
   continue
  }
  try{linkSync(join(output,target),file)}catch{copyFileSync(join(output,target),file,1)}
 }
}
