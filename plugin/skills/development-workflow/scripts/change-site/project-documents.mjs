import {basename,relative} from 'node:path'
import {createHash} from 'node:crypto'
import {changePages} from './change-pages.mjs'
import {documentSections} from './document-pages.mjs'
const hash=data=>createHash('sha256').update(data).digest('hex')
export function projectDocuments(m,docs,source,context){
 const byPath=new Map(m.content.documents.map(d=>[d.path,d.id]))
 m.docs=docs.map(({title,url,label,body,file,lang,documentId,alias})=>{
  const path=relative(source,file).replaceAll('\\','/')
  const id=documentId||byPath.get(path)||'DOC-'+hash(url).slice(0,16)
  return {id,lang,path:byPath.has(path)?path:basename(file),title,url,label,change:relative(source,file).replaceAll('\\','/').startsWith('changes/')||(alias||url).startsWith('change-'),file:basename(file),hash:hash(body)}
 })
 m.content.changePages=changePages(m,docs,source,{...context,sections:documentSections})
}
