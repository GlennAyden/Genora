import {uniqueIndex,safeText,safeHref} from './workspace-data-shared.mjs'
import {link} from './workspace-route.mjs'
import {prepare,searchDocuments} from './document-search.mjs'

export const eligible=r=>!!r?.id&&!r.blocked&&!r.ambiguous&&!r.external
export function estimateSources(selected,usage){
 const docs=selected.filter(r=>r.kind==='documents')
 if(!docs.length||!Array.isArray(usage?.sources)||usage.mode==='excluded')return null
 const byId=uniqueIndex(usage.sources.map(r=>({id:r.docId,tokens:r.tokens})))
 let total=0
 for(const doc of docs){
  const n=byId.get(doc.id)?.tokens
  if(!Number.isSafeInteger(n)||n<0)return null
  total+=n
 }
 return Number.isSafeInteger(total)?total:null
}
export function context(k,catalog){
 const documents=k.documents,docs=uniqueIndex(documents.filter(d=>!d.ambiguous)),entities=uniqueIndex(k.registry.entries)
 const items=uniqueIndex(catalog?.items||[])
 const sections=new Map()
 for(const [id,d] of docs){
  const source=items.get(id)
  if(!source||!d.url||source.url!==d.url||!d.revision||!source.revision||!String(d.revision).startsWith(source.revision))continue
  sections.set(id,source.sections.map(s=>({heading:safeText(s.heading)||'',text:safeText(s.text)||'',anchor:safeText(s.anchor)||''})))
 }
 const searchIndex=prepare({items:documents.map(d=>({...d,title:d.title||d.name||d.id||'',features:d.featureIds,sections:sections.get(d.id)||d.sections||[]}))}).items
 return {k,docs,entities,documents,sections,searchIndex}
}
export function filtered(ctx,query){
 const {params,searchIndex}=ctx
 return searchDocuments(searchIndex,{q:query,domain:params.get('domain'),collection:params.get('collection'),sort:params.get('sort')})
}
export function sourceURL(doc,anchor){
 const url=safeHref(doc?.url)
 if(!url||!/^[-\w]+\.html$/.test(url))return
 return url+(anchor?'#'+encodeURIComponent(anchor):'')
}
export function recordLink(ctx,id){
 const {data,docs,entities}=ctx
 if(!id)return
 if(docs.has(id))return link('Knowledge','Reader',id)
 if(data.features.items.some(f=>f.id===id&&!f.ambiguous))return link('Features','Passport',id)
 if(data.design.screens.some(s=>s.id===id&&!s.ambiguous))return link('Design','Preview',id)
 if(data.product.requirements.some(r=>r.id===id&&!r.ambiguous))return link('Product','Requirements',id)
 if(data.quality.cases.some(r=>r.id===id&&!r.ambiguous))return link('Quality','Cases & evidence',id)
 if(data.architecture.nodes.some(n=>n.id===id))return link('Architecture',null,id)
 if(entities.has(id))return link('Knowledge','Registry',id)
}
