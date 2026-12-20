import {safeText,text,uniqueIndex} from './workspace-data-shared.mjs'

// A snapshot owns the selected checks and their order. The static catalog
// supplies the wording. No file I/O, persisted drafts or browser state here.
export function workspaceReview(review,catalog){
 const inline=catalog===undefined&&Array.isArray(review?.items)
 const source=inline?review:catalog
 const domains=[],groups=[],items=[],missing=new Set()
 const result=(state,warning=null)=>({
  id:text(review?.id),legacyId:text(review?.legacyId),revision:text(review?.revision),
  domains,groups,items,state,missingIds:[...missing],warning
 })
 const invalid=()=>result('unavailable','The review checklist is unavailable.')
 if(!review||typeof review!=='object'||Array.isArray(review))return invalid()

 // Only legacy embedded checklists may define their own scope. A new
 // catalog must never add checks outside the active snapshot.
 let names=review.domains,selected=review.groups
 if(inline&&selected==null){
  const buckets=new Map()
  for(const item of review.items){
   if(!text(item?.domain)||!text(item.id))return invalid()
   if(!buckets.has(item.domain))buckets.set(item.domain,[])
   buckets.get(item.domain).push(item.id)
  }
  names??=[...buckets.keys()]
  if(!Array.isArray(names))return invalid()
  selected=names.map(name=>buckets.get(name)||[])
 }
 if(!Array.isArray(names)||!Array.isArray(selected)||names.length!==selected.length||
    new Set(names).size!==names.length||!names.every(text)||!selected.every(Array.isArray))return invalid()

 const seen=new Set()
 let malformed=false
 for(const [i,domain] of names.entries()){
  domains.push(domain)
  const group=[]
  groups.push(group)
  for(const id of selected[i]){
   if(!safeText(id)||Object.hasOwn(Object.prototype,id)){malformed=true;continue}
   if(seen.has(id))missing.add(id)
   seen.add(id)
   group.push(id)
  }
 }
 if(!seen.size)return malformed?invalid():result('empty')
 if(source===undefined)return result('pending')
 if(!Array.isArray(source?.items))return invalid()

 const index=uniqueIndex(source.items)
 for(const [i,group] of groups.entries())for(const id of group){
  const entry=index.get(id)
  const wording=text(entry?.text)||text(entry?.label)
  if(missing.has(id)||!entry||entry.domain!==domains[i]||!wording){
   missing.add(id)
   continue
  }
  items.push({id,domain:domains[i],group:text(entry.group)||domains[i],
   label:text(entry.label)||wording,text:wording,standard:text(entry.standard)})
 }
 if(malformed||missing.size)return result('partial','Some checks are missing, duplicated or assigned to another domain.')
 return result('ready')
}
