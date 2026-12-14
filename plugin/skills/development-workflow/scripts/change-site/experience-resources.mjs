import {screenLink as experienceLink} from './experience-model.mjs'

// Derived indexes only. Names are a fallback for legacy projects without component IDs.
const list=x=>Array.isArray(x)?x:x==null?[]:[x]
const values=xs=>list(xs).map(x=>typeof x==='string'?x:x?.name||x?.id).filter(Boolean)
export const matches=(needle,...parts)=>parts.flat().join(' ').toLowerCase().includes(needle.trim().toLowerCase())
export const related=id=>'?view=Relationships&id='+encodeURIComponent(id)
export const screenLink=id=>'studio.html?view=ScreenMap&screen='+encodeURIComponent(id)
// Only studio.mjs exports local raster files using a content-addressed URL.
const rasterHash=url=>typeof url==='string'&&/^assets\/([0-9a-f]{24})\.(?:png|jpe?g|webp)$/i.exec(url)?.[1]
export function componentRows(m,tokenIndex=new Map()){
 const entries=new Map((m.content?.registry?.entries||[]).map(x=>[x.id,x]))
 const counts=new Map()
 for(const c of m.components||[])counts.set(c.name,(counts.get(c.name)||0)+1)
 return (m.components||[]).map(c=>{
  const mapping=new Map()
  for(const s of m.screens||[]){
   if(c.id&&s.componentIds?.length){
    if(s.componentIds.includes(c.id))mapping.set(s,'ID')
   }else if(c.name&&s.components?.includes(c.name))mapping.set(s,counts.get(c.name)>1?'Ambiguous name':'Legacy name')
  }
  const used=[...mapping.keys()]
  const entry=entries.get(c.id)
  const code=[...new Set([entry?.code,...values(entry?.codeFiles),...values(c.source)].filter(Boolean))]
  const states=values(c.states),variants=values(c.variants),tokens=values(c.tokenNames)
  const tokenDetails=tokens.map(name=>tokenIndex.get(name)||{name})
  const preview=rasterHash(c.image)?c.image:undefined
  const category=typeof c.category==='string'?c.category:typeof c.type==='string'?c.type:''
  const search=[c.name,c.id,c.note,category,...states,...variants,...tokens,...tokenDetails.map(t=>t.value),...code,...used.flatMap(s=>[s.id,s.name,s.route])]
  const confirmed=used.filter(s=>mapping.get(s)!=='Ambiguous name')
  const screens=[...new Map(confirmed.map(s=>[s.id||s,s])).values()]
  const uncertain=used.filter(s=>mapping.get(s)==='Ambiguous name')
  return {c,used,screens,uncertain,mapping,code,states,variants,tokens,tokenDetails,preview,category,search,mapped:!!entry}
 })
}
export function tokenRows(tokens,isColor){
 return Object.entries(tokens||{}).map(([name,token])=>{
  const raw=token?.value??token
  const value=typeof raw==='object'?JSON.stringify(raw):String(raw)
  const color=typeof raw==='string'&&isColor(raw)
  const type=typeof token?.type==='string'?token.type:''
  const inferredFont=typeof raw==='string'&&/^([\p{L}][\p{L}\d .-]{0,60})\s+\d+(?:\.\d+)?\s*\/\s*([1-9]00)$/u.exec(raw)
  const group=[
   [/color|colour|warna/,'Colors'],[/typograph|font|line.height|letter.spacing/,'Typography'],
   [/spacing|^space|gap|padding|margin/,'Spacing'],[/radius|radii/,'Radius'],[/shadow|elevation/,'Shadows'],
   [/motion|animation|duration|easing|transition/,'Motion']
  ].find(([pattern])=>pattern.test((type||name).toLowerCase()))?.[1]||type||(color?'Colors':inferredFont?'Typography':'Other')
  const font=group==='Typography'?{family:raw?.fontFamily||inferredFont?.[1],weight:raw?.fontWeight||inferredFont?.[2]}:undefined
  return {name,value,group,color,type,unit:token?.unit,theme:token?.theme,font}
 })
}
const usage={actual:'Capture',design:'Design',before:'Before',component:'Component',option:'Exploration',prototype:'Prototype',prototypeImage:'Prototype'}
const folders={designs:'Design',captures:'Capture',evidence:'Evidence',explorations:'Exploration',prototypes:'Prototype'}
// Duplicate bytes do not imply shared ownership. Resolve the actual view first,
// then use its platform and dimensions without borrowing data from a sibling.
function assetContexts(m,screens){
 const targets=new Map((m.content?.registry?.entries||[]).filter(x=>x.type==='targets').map(x=>[x.id,x.name]))
 for(const t of m.targets||[])targets.set(t.id,t.name)
 const byView=new Map(),byAsset=new Map()
 const register=(id,context)=>{
  if(!id||!context)return
  if(!byAsset.has(id))byAsset.set(id,new Set())
  byAsset.get(id).add(context)
 }
 for(const screen of screens.values()){
  for(const v of screen.views||[]){
   const item={screenId:screen.id,platformId:screen.platformId,viewId:v.id,device:v.device,state:v.state,theme:v.theme,orientation:v.orientation}
   if(v.id)byView.set(v.id,item)
   for(const key of ['designAssetId','actualAssetId','beforeAssetId'])register(v[key],item)
  }
  for(const shot of screen.codePrototype?.views||[])register(shot.assetId,byView.get(shot.viewId))
 }
 for(const link of m.content?.registry?.links||[])register(link.to,byView.get(link.from))
 const label=id=>targets.get(id)||id
 return a=>{
  const contexts=new Set(byAsset.get(a.id))
  for(const id of a.owners||[])if(byView.has(id))contexts.add(byView.get(id))
  const platformIds=new Set(a.platformIds||[])
  for(const id of a.owners||[]){
   const platform=screens.get(id)?.platformId
   if(platform)platformIds.add(platform)
  }
  const rows=[]
  for(const item of contexts){
   const {screenId,viewId,device,state,orientation,theme,platformId}=item
   if(platformId)platformIds.add(platformId)
   const name=[label(platformId),device,state,orientation,theme].filter(Boolean).join(' · ')
   if(name)rows.push({...item,label:name,href:experienceLink('Design',screenId,{device,state,variant:viewId})})
  }
  for(const id of platformIds)if(!rows.some(x=>x.platformId===id))rows.push({platformId:id,label:label(id),href:related(id)})
  return {contexts:rows,platformIds:[...platformIds]}
 }
}
export function assetRows(m){
 // Thumbnails use only raster URLs already included in this static export.
 // A raw project path, remote URL or an unreferenced file is never requested.
 const previews=new Map(),roles=new Map(),screens=new Map((m.screens||[]).map(s=>[s.id,s]))
 const resolve=assetContexts(m,screens)
 const add=url=>{
  const hash=rasterHash(url)
  if(hash)previews.set(hash,url)
 }
 for(const s of screens.values()){
  for(const v of s.views||[])[v.design,v.actual,v.before,v.prototypeImage].forEach(add)
  for(const o of s.options||[]){add(o.image);for(const v of o.views||[])add(v.design)}
 }
 for(const c of m.components||[])add(c.image)
 const evidence=new Set()
 for(const e of m.evidence||[]){add(e.url);evidence.add(e.ref?.split('#')[0])}
 for(const {to,field} of m.content?.registry?.links||[]){
  if(!Object.hasOwn(usage,field))continue
  if(!roles.has(to))roles.set(to,new Set())
  roles.get(to).add(usage[field])
 }
 return (m.content?.assets||[]).map(a=>{
  const {contexts,platformIds}=resolve(a)
  const used=[...new Set([...(a.owners||[]),...contexts.map(t=>t.screenId)])].map(id=>screens.get(id)).filter(Boolean)
  const labels=new Set(roles.get(a.id))
  const folder=/^assets\/(designs|captures|evidence|explorations|prototypes)\//.exec(a.path)?.[1]
  if(folder)labels.add(folders[folder])
  if(evidence.has(a.path))labels.add('Evidence')
  if(!labels.size)labels.add('Other')
  return {...a,used,contexts,platformIds,usage:[...labels],preview:a.missing?undefined:previews.get(a.hash?.slice(0,24))}
 })
}
export function groupResources(rows,by){
 const groups=new Map()
 for(const a of rows){
  const key=by==='content'&&a.hash?'hash:'+a.hash:by==='usage'?a.usage[0]:
   by==='target'?a.platforms.join(' · ')||'No platform mapping':by==='kind'?a.type:'All'
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(a)
 }
 const organized=[...groups].map(([key,items])=>({key,items}))
 if(by!=='content')return organized
 const duplicates=organized.filter(g=>g.key.startsWith('hash:')&&g.items.length>1)
 const rest=organized.filter(g=>!g.key.startsWith('hash:')||g.items.length===1).flatMap(g=>g.items)
 if(rest.length)duplicates.push({key:'No matching duplicate in these results',items:rest})
 return duplicates
}
