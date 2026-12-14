import {strictJSON} from './strict-json.mjs'
import {documentIndex} from './document-index.mjs'
import {readFileSync} from 'node:fs'
import {resolvePage} from './document-pages.mjs'
import {chooseDocuments,sharing,visible} from './sharing.mjs'
import {mediaPolicy} from './public-media.mjs'

export function readPlan(values){
 if(!values.plan)return
 const plan=strictJSON(readFileSync(values.plan,'utf8').replace(/^\uFEFF/,''))
 if(plan?.version!==1||!['internal','public'].includes(plan.profile))throw Error('Unsupported export plan')
 if(plan.profile==='internal'){
  if(Object.keys(plan).some(k=>!['version','profile'].includes(k)))throw Error('Internal includes all sources. Remove selection or use Public.')
  return
 }
 if(values.sync||values['include-usage']||values['discover-tests']||values.model||values.previous||process.env.GW_LIVE==='1')
  throw Error('Public plans require a standalone static export without private options.')
 return plan
}

// Public readers never load the workspace model, Review, code inventory or local caches.
export function publicScope(source,pages,plan,assets){
 const catalog=sharing(source,pages)
 const indices=chooseDocuments(catalog,plan)
 const approved=mediaPolicy(source,indices.map(i=>catalog.documents[i]),plan,assets)
 const documents=indices.map((index,i)=>{
  const page=pages[index]
  const title=page.tokens.some(t=>t.type==='heading_open'&&t.tag==='h1')?page.title:'Document '+(i+1)
  return {...page,front:'',title,label:title,documentId:'PUBLIC-'+(i+1),url:i?'doc-'+i+'.html':'index.html',
   tokens:page.tokens.filter(visible)}
 })
 // Avoid printing a raw destination as the caption of an automatic link.
 for(const page of documents)for(const token of page.tokens){
  const nodes=token.children||[]
  for(const [i,node] of nodes.entries())if(node.type==='link_open'){
   const href=node.attrGet('href')||''
   if(nodes[i+1]?.type==='text'&&nodes[i+2]?.type==='link_close'&&
    (node.markup==='linkify'||node.markup==='autolink'||nodes[i+1].content===href))
    nodes[i+1].content=approved(page,href,'link')||'Reference'
  }
 }
 const byFile=new Map(documents.map(p=>[p.file,p]))
 const warnings=new Set()
 function localLink(page,href,kind){
  if(kind==='link'&&href&&!/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(href)){
   try{
    const [,path,fragment]=/^([^?#]*)(?:\?[^#]*)?(#.*)?$/.exec(href)
    const ref=resolvePage(page,byFile,path,'',fragment||'',kind)
    if(ref.href)return ref.href
   }catch{}
  }
  const media=approved(page,href,kind)
  if(media)return media
  warnings.add(page.url+': reference omitted ('+warnings.size+')')
  return null
 }
 return {documents,warnings,localLink}
}
export function publicIndex(documents){
 const docs=documents.map(({documentId:id,title,url})=>({id,title,label:title,url,file:url,path:url,hash:''}))
 return documentIndex({docs,review:{docs:[],domains:[]},content:{}},documents)
}
