import {diagnostic,statusLabel} from './ui-labels.mjs'
import {markdownReferences} from './identity-preview.mjs'

// Keep the previous public contract only. Never snapshot source bodies or environment values.
const fields='route roleIds componentIds screenIds endpointIds featureIds designRevision designAssetId method path contract access request response validation version entityIds serviceId handler source columns primaryKey constraints indexes relationship platformId'.split(' ')
export function semantics(nodes){
 const out=Object.create(null)
 for(const [id,{item,type}] of nodes){
  if(!['views','screens','bindings','endpoints','entities','implementations','services','components'].includes(type))continue
  out[id]=Object.fromEntries(fields.filter(k=>item[k]!=null).map(k=>[k,JSON.stringify(Array.isArray(item[k])?item[k].slice().sort():item[k])]))
 }
 return out
}
export function compare(previous,current){
 if(!previous)return []
 return [...new Set([...Object.keys(previous),...Object.keys(current)])].flatMap(id=>{
  const a=previous[id]||{},b=current[id]||{}
  return [...new Set([...Object.keys(a),...Object.keys(b)])].filter(k=>a[k]!==b[k]).map(field=>({id,field,before:a[field]??'—',after:b[field]??'—'}))
 })
}
export function docReview(inv,delta){
 const rows=[],docs=new Set((inv.docs||[]).map(x=>x.path)),changed=new Set(delta.changed)
 for(const {id,path} of inv.docs||[]){
  if(!inv.root)continue
  const {body,links}=markdownReferences(inv.root,path)
  if(!body.replace(/^#.*$/gm,'').trim())rows.push({id,level:'review',code:'empty',message:path+' · no description outside data blocks.'})
  for(const {key,raw} of links){
   if(!docs.has(key))rows.push({id,level:'review',message:'Missing or unindexed reference · '+raw})
  }
 }
 const related=new Map(),affected=new Set([...changed,...delta.impacted||[]])
 for(const {from,to,field} of inv.links||[]){
  if(!['docId','document'].includes(field)||!affected.has(from)||changed.has(to))continue
  if(!related.has(to))related.set(to,new Set())
  related.get(to).add(from)
 }
 for(const [id,ids] of related)rows.push({id,level:'review',message:[...ids].join(', ')+([...ids].some(x=>changed.has(x))?' changed since the last index.':' may be affected by a dependency change.')+' Review the unchanged description.'})
 return rows
}
export function health(m,inv){
 const c=m.content,{architecture:a,testing:t,registry:{delta,issues}}=c,groups=[]
 const group=(name,scope,items)=>groups.push({name,scope,items})
 const row=(id,message,level='review')=>({id,message,level})
 group('Integrity','Available IDs, relationships, assets, and revisions', [...new Set([...issues,...c.warnings])].map(x=>row(null,diagnostic(x))))
 group('Testing','Mapped tests · '+Object.keys(t.caseInfo).length+' · see Validation for results by target',[
  ...t.matrix.filter(x=>x.required).map(x=>({...row(x.featureId,x.kind+' · '+statusLabel(x.status),x.status==='Lulus'?'verified':x.status==='Gagal'?'issue':'review'),caseIds:x.caseIds,kind:x.kind})),
  ...c.findings.filter(f=>f.state==='Open').map(f=>row(f.id,f.name,'issue')),
  ...c.staleEvidence.map(id=>row(id,'Update the evidence')),
  ...(!t.matrix.some(x=>x.required)?[row(null,'No required test types specified','unknown')]:[])])
 group('Documentation','Documents checked · '+(inv.docs?.length||0)+' · content, local Markdown links, and docId revisions',[
  ...docReview(inv,delta),...c.features.filter(f=>!f.docId&&!f.documentation).map(f=>row(f.id,'Missing feature documentation reference','unknown'))])
 group('Architecture',a?'Files checked · '+a.importsChecked+' · Skipped · '+a.skipped.length+' · Unresolved non-relative imports · '+a.nonRelative:'Scope not defined',
 a?[...(a.importsChecked===0?[row(null,'No source files inspected','unknown')]:[]),...a.issues.filter(x=>x.kind!=='regression').map(x=>row(x.targetId,diagnostic(x.message),'issue')),...a.skipped.map(x=>row(null,diagnostic(String(x)),'unknown'))]:[row(null,'No inspection profile','unknown')])
 const consistency=[]
 for(const s of m.screens){
  if(s.prototypeState==='stale')consistency.push(row(s.id,'Prototype revision differs from the baseline','issue'))
  if(s.views?.some(v=>v.design)&&!s.source&&!m.bindings?.some(b=>b.screenId===s.id))consistency.push(row(s.id,'Design not mapped to code','unknown'))
 }
 for(const op of m.endpoints||[]){
  if(!op.source||!op.contract)consistency.push(row(op.id,'Missing operation code or contract mapping','unknown'))
  if(op.entityIds?.length&&!op.entityIds.every(id=>inv.nodes.get(id)?.item.source))consistency.push(row(op.id,'Review data storage code mappings'))
 }
 for(const x of c.registry.entries.filter(e=>e.type==='code'&&delta.changed.includes(e.id))){
  for(const r of (inv.links||[]).filter(l=>l.to===x.id&&l.field==='source'&&!delta.changed.includes(l.from)))
   consistency.push(row(r.from,x.name+' changed without a matching declaration update. Check for consistency.'))
 }
 if(!delta.semantic)consistency.push({...row(null,'No saved contract baseline','unknown'),code:'baseline'})
 group('Consistency','Design, code, API, and data relationships. Check declaration changes against the implementation.',consistency)
 group('Decisions and operations','Conflicting values for shared keys and reported technical issues',[
  ...c.memory.conflicts.map(x=>({...row(x.from,x.to+' · '+x.reason),relatedId:x.to})),
  ...c.technical.flatMap(g=>g.items.filter(x=>x.level==='issue').map(x=>({...row(x.id,g.name+' · '+x.message,'issue'),point:g.point,evidenceIds:x.evidence})))])
 return {groups,semantic:delta.semantic||[],baseline:!!delta.semantic}
}
