import {assetRows,groupResources} from './experience-resources.mjs'
import {catalogIndex} from './catalog-model.mjs'

const unique=items=>[...new Set(items.filter(Boolean))]
export const types={image:'Image',icon:'Icon',font:'Font',audio:'Audio',video:'Video',other:'Other'}
export const criteria={q:'',kind:'',status:'',screen:'',target:'',usage:'',feature:'',component:''}
export const defaults={...criteria,tab:'',layout:'',group:'',sort:'',id:'',limit:''}
export function assetDefaults(point){
 if(point==='11')return {...defaults,status:'used',layout:'list'}
 if(point==='12')return {...defaults,status:'integrity',group:'review'}
 return defaults
}
// A view preference and an open inspector are independent of the query.
export function assetReset(initial){
 return {...criteria,status:initial.status,tab:initial.tab,sort:initial.sort,group:initial.group}
}
export const statuses={
 used:'Mapped usage',integrity:'Integrity review',missing:'Missing file',broken:'Broken reference',
 duplicate:'Duplicate content',shared:'Shared across variants',candidate:'Usage unconfirmed',
 license:'License not recorded',stale:'Evidence needs review'
}
// These findings are included in Integrity but absent from the four Library totals.
export function integrityDetails(counts){
 return ['broken','shared','stale','license'].filter(id=>counts[id]>0)
}
export const sorts=[['name','Name A–Z'],['usage','Most screens'],['kind','File type'],['size','Largest first']]
export const groups=[['usage','Group by usage'],['content','Group duplicates'],['review','Review action'],['target','Group by platform'],['kind','Group by type']]
export const pageSize=40
export function thumbnail(asset,failed){
 return !failed&&typeof asset.preview==='string'?asset.preview:undefined
}
export function sizeText(bytes){
 if(!Number.isFinite(bytes))return 'Size unknown'
 return bytes<1024?bytes+' B':bytes<1048576?(bytes/1024).toFixed(1)+' KB':(bytes/1048576).toFixed(1)+' MB'
}
function mediaURL(a){
 if(a.missing||!a.media)return
 if(a.kind==='icon'&&/^data:image\/svg\+xml;base64,[\w+/]+=*$/.test(a.media))return a.media
 const match=/^assets\/([a-f0-9]{24})\.([a-z0-9]+)$/i.exec(a.media)
 if(match&&/^(png|jpe?g|webp|gif|avif|ico|woff2?|ttf|otf|mp4|webm|mp3|ogg|flac|wav|m4a|aac)$/.test(match[2])&&match[1]===a.hash?.slice(0,24)&&a.path.toLowerCase().endsWith('.'+match[2]))return a.media
}
export function assetIndex(m){
 const registry=m.content?.registry||{}
 const entries=new Map((registry.entries||[]).map(e=>[e.id,e]))
 const names=new Map([...(m.targets||[]),...(m.content?.features||m.features||[])].map(v=>[v.id,v.name||v.title]))
 const name=id=>entries.get(id)?.name||names.get(id)||id
 const components=catalogIndex(m,()=>false).components
 const owners=new Map(),links=new Map()
 for(const {from,to,field} of registry.links||[]){
  if(field==='source'&&entries.get(to)?.type==='code'){
   if(!links.has(from))links.set(from,[])
   links.get(from).push(name(to))
  }
  if(!owners.has(to))owners.set(to,new Set())
  owners.get(to).add(from)
 }
 const rows=assetRows(m)
 const assetIds=rows.map(a=>a.id)
 const known=new Set([...entries.keys(),...assetIds,...['screens','features','targets','evidence','components'].flatMap(key=>(m[key]||[]).map(x=>x.id))])
 const hashes=new Map()
 for(const a of rows){
  a.filename=a.path.split(/[\\/]/).at(-1)
  a.type=types[a.kind]||types.other
  a.media=mediaURL(a)
  if(!a.preview&&a.media&&['image','icon'].includes(a.kind))a.preview=a.media
  a.components=a.componentRefs?.map(i=>components[i]).filter(Boolean)||
    components.filter(r=>r.c.id&&a.owners?.includes(r.c.id))
  a.ambiguous=a.components.some(c=>c.uncertain.length)
  a.direct=owners.get(a.id)||new Set()
  a.platforms=a.platformIds.map(name)
  a.featureIds=unique(a.featureIds||[])
  a.features=a.featureIds.map(name)
  a.screenUsage=a.used.map(screen=>{
   const via=a.components.filter(r=>r.screens.includes(screen)).map(r=>r.c.name)
   const routes=[a.direct.has(screen.id)&&'Direct',via.length&&'Via '+via.join(', ')].filter(Boolean)
   return {screen,source:routes.join(' · ')||'Screen reference'}
  })
  const primary=a.used.find(s=>a.contexts.some(c=>c.screenId===s.id))||a.used.find(s=>a.direct.has(s.id))
  a.title=primary?.name||a.components[0]?.c.name||a.used[0]?.name||a.filename
  a.identity=unique([a.title,...a.usage,a.contexts[0]?.label,a.filename,a.id]).join(' · ')
  const ids=unique([...(a.owners||[]),...(a.featureIds||[]),...a.platformIds,...(a.duplicates||[])])
  a.broken=registry.entries?.length?ids.filter(id=>!known.has(id)):[]
  a.code=unique([...a.components.flatMap(c=>c.code),...(a.owners||[]).flatMap(id=>links.get(id)||[])])
  a.stale=(a.owners||[]).filter(id=>m.content.staleEvidence?.includes(id)||['Stale','Missing','Mismatch','Outdated'].includes(m.content.evidenceState?.[id]))
  if(a.hash){
   if(!hashes.has(a.hash))hashes.set(a.hash,[])
   hashes.get(a.hash).push(a)
  }
  a.search=[a.id,a.path,a.kind,a.type,a.license,a.hash,...a.usage,...ids,...ids.map(name),...a.code,
   ...a.contexts.flatMap(x=>[x.label,x.viewId,x.screenId]),...a.components.flatMap(r=>[r.c.id,r.c.name]),
   ...a.used.flatMap(s=>[s.id,s.name,s.route])].filter(Boolean).join(' ').toLowerCase()
 }
 for(const items of hashes.values()){
  const views=unique(items.flatMap(a=>a.contexts.map(c=>c.viewId)))
  for(const a of items){
   a.shared=views.length>1&&a.contexts.some(c=>c.viewId)
   a.identical=items.length
  }
 }
 for(const a of rows){
  const used=!!(a.owners?.length||a.featureIds?.length||a.platformIds.length||a.used.length||a.components.length)
  const flags={missing:a.missing,broken:a.broken.length,duplicate:a.identical>1||a.duplicates?.length,
   shared:a.shared,candidate:a.candidate||a.ambiguous||!used,license:!a.license?.trim(),stale:a.stale.length}
  a.issues=Object.keys(flags).filter(k=>flags[k])
  a.flags={...flags,used,integrity:a.issues.length>0}
 }
 const values=key=>unique(rows.flatMap(a=>a[key]))
 const mappedComponents=new Set(rows.flatMap(a=>a.components))
 const filters=[
  ['kind','Asset type','All types',Object.entries(types)],
  ['status','Asset status','All statuses',Object.entries(statuses)],
  ['screen','Asset screen','All screens',(m.screens||[]).map(s=>[s.id,s.name+' · '+s.id])],
  ['feature','Asset feature','All features',values('featureIds').map(id=>[id,name(id)===id?id:name(id)+' · '+id])],
  ['component','Asset component','All components',components.filter(r=>r.stable&&mappedComponents.has(r)).map(r=>[r.c.id||r.key,r.c.name+(r.c.id?' · '+r.c.id:'')])],
  ['target','Asset platform','All platforms',values('platformIds').map(id=>[id,name(id)])],
  ['usage','Asset usage','All usage',values('usage').map(s=>[s,s])]
 ]
 return {rows,filters,name,entries,hashes,grid:rows.length>0&&rows.filter(a=>a.preview).length>=rows.length/2}
}
// Give each asset one position. Independent flags still expose overlapping findings.
const actions=['Restore files or repair links','Review evidence','Compare identical files','Confirm usage','Record licenses','No open checks']
function reviewPriority(a){
 const f=a.flags
 return f.missing||f.broken?0:f.stale?1:f.duplicate||f.shared?2:f.candidate?3:f.license?4:5
}
function reviewGroups(rows){
 const buckets=new Map()
 for(const a of rows){
  const rank=reviewPriority(a)
  const key=a.hash&&a.identical>1?'hash:'+a.hash:actions[rank]
  if(!buckets.has(key))buckets.set(key,{key,rank,items:[]})
  const bucket=buckets.get(key)
  bucket.rank=Math.min(rank,bucket.rank)
  bucket.items.push(a)
 }
 return [...buckets.values()].sort((a,b)=>a.rank-b.rank).map(g=>({...g,action:actions[g.rank]}))
}
export function assetResults(index,f){
 const query=f.q.trim().toLowerCase(),terms=query.split(/\s+/)
 const base=index.rows.filter(a=>(!f.kind||a.kind===f.kind)&&(!f.screen||a.used.some(s=>s.id===f.screen))&&
  (!f.feature||a.featureIds.includes(f.feature))&&(!f.component||a.components.some(r=>r.stable&&(r.c.id||r.key)===f.component))&&
  (!f.target||a.platformIds.includes(f.target))&&(!f.usage||a.usage.includes(f.usage))&&terms.every(t=>a.search.includes(t)))
 const integrity=f.tab==='integrity'||f.status==='integrity'
 const scoped=integrity?base.filter(a=>a.flags.integrity):base
 const counts=Object.fromEntries(Object.keys(statuses).map(k=>[k,scoped.filter(a=>a.flags[k]).length]))
 const rows=scoped.filter(a=>!f.status||Object.hasOwn(statuses,f.status)&&a.flags[f.status])
 const sort={name:(a,b)=>a.filename.localeCompare(b.filename,undefined,{numeric:true}),
  size:(a,b)=>(b.bytes??-1)-(a.bytes??-1),usage:(a,b)=>b.used.length-a.used.length,
  kind:(a,b)=>a.type.localeCompare(b.type)}
 if(Object.hasOwn(sort,f.sort))rows.sort(sort[f.sort])
 const exact=query&&rows.find(a=>a.id.toLowerCase()===query)
 if(exact)rows.unshift(...rows.splice(rows.indexOf(exact),1))
 const sections=f.group==='review'?reviewGroups(rows):groupResources(rows,f.group)
 if(exact&&sections.length>1)sections.unshift(...sections.splice(sections.findIndex(g=>g.items.includes(exact)),1))
 const ordered=sections.flatMap(g=>g.items)
 const selected=f.id&&ordered.find(a=>a.id===f.id)
 const limit=Math.min(ordered.length,Math.max(pageSize,Number.parseInt(f.limit,10)||0,selected?ordered.indexOf(selected)+1:0))
 const grid=f.layout?f.layout==='grid':index.grid&&!integrity
 return {sections,rows,counts,selected,grid,integrity,limit,base:base.length,mapped:integrity?base.filter(a=>a.flags.used).length:counts.used,exact}
}
