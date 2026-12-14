export function previewMode(sharing){
 if(sharing.mode==='internal')return 'Internal export'
 return globalThis.document?.querySelector('meta[name="genora-selection"]')?'Local editing':'Read-only preview'
}
// Plans carry identities and revisions only. Build repeats all checks against the source.
export function preflight(documents,selected,assets,links){
 const rows=documents.filter(d=>selected.has(d.id))
 const unique=field=>Array.from(new Map(rows.flatMap(d=>d[field]||[]).map(item=>[item.id,item])).values())
 const images=unique('assets'),references=unique('links')
 const issues=rows.flatMap(d=>d.issues||[])
 const blocked=issues.filter(x=>x.blocking).length
 const plan=!rows.length||blocked?null:{
  version:1,profile:'public',
  documents:rows.map(({id,hash,external})=>({id,hash,external:!!external})),
  assets:images.filter(a=>a.kind==='png'&&assets.has(a.id)).map(({id,hash})=>({id,hash})),
  links:references.filter(l=>links.has(l.id)).map(l=>l.id)
 }
 return {plan,images,references,count:rows.length,blocked,findings:issues.length}
}

export function localPackages(documents){
 const groups=new Map()
 for(const d of documents){
  if(!d.packageId||d.external)continue
  if(!groups.has(d.packageId))groups.set(d.packageId,[])
  groups.get(d.packageId).push(d.id)
 }
 return [...groups]
}

export function toggle(ids,keys,checked){
 const next=new Set(ids)
 for(const k of keys)if(checked)next.add(k);else next.delete(k)
 return next
}
