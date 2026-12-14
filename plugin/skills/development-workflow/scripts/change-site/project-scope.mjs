import {readdirSync,readFileSync,lstatSync} from 'node:fs'
import {join,basename,dirname} from 'node:path'
import {repoRevision} from './repo-revision.mjs'

const generator=JSON.parse(readFileSync(new URL('./package.json',import.meta.url),'utf8')).version
// Only metadata for optional legacy sources. No links, file contents or automatic selection.
function preview(root){
 const result={packages:[],notes:[],references:[],partial:false}
 if(basename(root)!=='.room')return result
 let budget=1500
 function list(path){
  try{
   const dir=join(dirname(root),path)
   if(!lstatSync(dir).isDirectory())return []
   const entries=readdirSync(dir,{withFileTypes:true}).filter(e=>!e.isSymbolicLink()&&!/^(?:\.|node_modules$)|(?:^|[-_. ])(?:credentials?|secrets?|private[-_]?key|passwords?|tokens?)(?:$|[-_. ])/i.test(e.name))
   if(entries.length>budget)result.partial=true
   const items=entries.slice(0,budget)
   budget-=items.length
   return items
  }catch(err){if(err.code!=='ENOENT')result.partial=true;return []}
 }
 const md=e=>e.isFile()&&/\.md$/i.test(e.name)
 for(const top of list('docs')){
  if(md(top))result.references.push('docs/'+top.name)
  if(!top.isDirectory()||!['changes','perubahan'].includes(top.name))continue
  const parent='docs/'+top.name
  for(const child of list(parent)){
   const path=parent+'/'+child.name
   if(md(child))result.notes.push(path)
   if(!child.isDirectory())continue
   const files=list(path).filter(md).map(f=>f.name).sort()
   if(files.length)result.packages.push({path,files})
  }
 }
 return result
}

export function sourceScope(input,m,inv,delta,local=true){
 const {root,manifest}=input
 return {generator,revision:inv.revision,active:manifest.rows.length,
  documents:manifest.rows.map(d=>d.path),baseline:delta?.previous||null,
  schema:m.schemaVersion??null,architecture:m.architectureVersion??null,standards:m.standardsVersion??null,
  ...(local?{git:repoRevision(root),external:preview(root)}:{})}
}
