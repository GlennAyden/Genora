import {groupBy} from './product-data.mjs'
import {availability,ids,list,pending,rows,safeHref,safeText,uniqueIndex,validDate} from './workspace-data-shared.mjs'

// The reader keeps full sections, Markdown, diagrams and search snippets.
// Knowledge only needs labels and local document identities.
export function label(value){
 if(!safeText(value)||/[<>\r\n]|(?:^|\s)(?:[\\/]|www\.)[^\s]+/i.test(value))return null
 return value
}
export const fields=(row,keys)=>Object.fromEntries(keys.split(' ').map(key=>[key,label(row?.[key])]))
export const references=(...values)=>ids(...values).filter(label)
export function relativePath(value){
 return label(value)&&!/[\\:#?%]|\.\.(?:\/|$)|^\s*\.?\/\//.test(value)?value:null
}
const reader=value=>safeHref(value)&&/^[\w-]+\.html(?:#[\p{L}\p{N}_.-]+)?$/iu.test(value)?value:null
const sectionList=source=>rows(source).map(s=>({
 anchor:label(s.anchor??s.id),heading:label(s.heading??s.label)
})).filter(s=>s.heading&&s.anchor&&!/[?#%\\\s]/.test(s.anchor))
// Fences are deliberately absent from the search corpus. Only an explicit
// count can distinguish a document with no diagrams from a legacy index.
const diagramCount=(...sources)=>sources.map(s=>s?.diagramCount).find(n=>Number.isSafeInteger(n)&&n>=0)??null

// documentIndex uses 12 characters of the rendered body's hash. The inventory
// hash includes front matter, and the sharing hash also includes the file path.
function matches(doc,item){
 if(!item||doc.url&&item.url&&doc.url!==item.url||doc.path&&item.path&&doc.path!==item.path)return false
 const hash=label(doc.hash??doc.revision),stamp=label(item.revision??item.hash)
 return !!(stamp&&hash&&(hash===stamp||stamp.length===12&&hash.startsWith(stamp)))
}
function buckets(documents,field){
 return Array.from(groupBy(documents,field),([name,items])=>({
  name,documentIds:references(items.filter(d=>!d.ambiguous).map(d=>d.id)),total:items.length
 }))
}
function packageMap(m){
 const packages=new Map()
 for(const group of rows(m.content.changePages?.items)){
  for(const id of references(group.docs))packages.set(id,packages.has(id)?null:group)
 }
 return packages
}

export function libraryData(m,context,registry,quality,duplicates){
 const {input,documentIndex,catalogMismatch}=context
 const source=rows(m.content.documents),published=rows(m.docs)
 const metadata=uniqueIndex(source),publishedIds=new Set(published.map(d=>d.id))
 const docs=[...published,...source.filter(d=>!publishedIds.has(d.id))]
 const indexed=uniqueIndex(documentIndex?.items)
 const matched=new Map(),urls=new Map()
 for(const doc of docs){
  const id=label(doc.id),item=indexed.get(id)
  if(!id||duplicates.has(id))continue
  if(matches(doc,item))matched.set(id,item)
  const url=reader(doc.url??matched.get(id)?.url)
  if(url)urls.set(url,urls.has(url)?null:id)
 }
 const domains=new Map(list(m.review?.domains).filter(label).map(v=>[v.toLowerCase(),v]))
 const review=groupBy(rows(m.review?.docs),'url'),packages=packageMap(m)
 const problems=groupBy(quality.health.groups.find(g=>g.name==='Documentation')?.items,'id')
 const featureIds=new Set(registry.entries.filter(e=>e.type==='features').map(e=>e.id))
 const incoming=groupBy(registry.links.filter(l=>featureIds.has(l.from)),'to')
 const owners=groupBy(rows(m.features),'docId')
 const documents=docs.map(doc=>{
  const id=label(doc.id),ambiguous=!id||duplicates.has(id)
  const base=ambiguous?null:metadata.get(id)
  const item=matched.get(id)
  const target=reader(doc.url??item?.url)
  const url=!ambiguous&&urls.get(target)===id?target:null
  const related=review.get(url)
  const page=related?.length===1?related[0]:null
  const group=ambiguous?null:packages.get(id)
  const changeId=label(group?.id??doc.changeId??item?.change?.id)
  const domain=label(item?.domain)||label(doc.domain)||label(base?.domain)||domains.get(label(page?.key)?.toLowerCase())||null
  const change=!!(changeId||doc.change===true),external=doc.external===true||base?.external===true,archived=doc.archived===true||base?.archived===true
  const collection=label(item?.collection)||label(doc.collection)||(archived?'Archive':change?'Changes':domain||page?'Project':'Other')
  const type=label(item?.type)||label(doc.type)||(external?'Reference':group?.docs?.length===1?'Note':change?'Change document':domain?'Domain':'Reference')
  const title=label(doc.title)||label(doc.name)||label(doc.label)||label(base?.title)||label(item?.title)||id
  const notes=ambiguous?[]:problems.get(id)||[]
  const reasons=references(item?.reasons,doc.reasons,notes.map(x=>x.message))
  const health=label(item?.health)||label(doc.health)||(notes.some(x=>x.code==='empty')?'Incomplete':reasons.length?'Needs review':'Unknown')
  const revision=label(item?.revision)||label(doc.revision)||label(doc.hash)?.slice(0,12)||null
  const updated=validDate(label(item?.updated??doc.updated??doc.updatedAt??base?.updated))
  return {id,title,name:title,url,path:m.sharing?.mode==='public'?null:relativePath(doc.path??base?.path??item?.path),
   domain,collection,type,lang:label(doc.lang??item?.lang),revision,updated,changeId,health,reasons,archived,external,ambiguous,
   diagramCount:ambiguous?null:diagramCount(item,doc,base),
   featureIds:ambiguous?[]:references(doc.featureIds,doc.features,item?.features,group?.scope?.features,
    incoming.get(id)?.map(e=>e.from),owners.get(id)?.map(f=>f.id)).filter(k=>!duplicates.has(k)),
   referencedBy:ambiguous?[]:references(doc.referencedBy,item?.referencedBy),
   sections:ambiguous?[]:sectionList(item?.sections??doc.sections??page?.sections)}
 })
 const known=Array.isArray(input.docs)||Array.isArray(m.content.documents)
 const incomplete=documents.some(d=>d.ambiguous||!d.url||packages.get(d.id)===null)||
  list(input.docs).length!==published.length||list(m.content.documents).length!==source.length
 const state=pending(m,'documents')&&!known?'pending':availability(known?documents:null,incomplete)
 const index=catalogMismatch?'partial':documentIndex?
  availability(list(documentIndex.items),!Array.isArray(documentIndex.items)||matched.size!==docs.length||matched.size!==documentIndex.items.length):
  pending(m,'documentIndex')?'pending':'unavailable'
 return {state,index,documents,collections:buckets(documents,'collection'),domains:buckets(documents,'domain')}
}
