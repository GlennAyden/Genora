import {componentRows,matches,tokenRows} from './experience-resources.mjs'

// Stable view IDs win. Legacy links may use a device/state pair only when it identifies one view.
export function catalogVariants(list){
 const pair=v=>JSON.stringify([v.device,v.state])
 const counts=new Map()
 const ids=new Set()
 for(const v of list){
  if(v.id)ids.add(v.id)
  const key=pair(v)
  counts.set(key,(counts.get(key)||0)+1)
 }
 return list.map(view=>{
  const key=pair(view)
  const fallback=view.device&&view.state&&counts.get(key)===1&&!ids.has(key)
  return {view,value:view.id||(fallback?key:'')}
 })
}

export const catalogDefaults={q:'',category:'',screen:'',use:'',token:'',tab:'',layout:'',group:'',sort:'',id:'',name:'',key:'',variants:''}
const distinct=values=>[...new Set(values.filter(Boolean))]
const uniqueScreens=items=>[...new Map(items.map(s=>[s.id||s,s])).values()]
const byName=(a,b)=>a.c.name.localeCompare(b.c.name,undefined,{numeric:true,sensitivity:'base'})

// Links by name remain a fallback. A possible match is never counted as confirmed use.
export function catalogIndex(m,isColor){
 const tokens=tokenRows(m.tokens,isColor)
 const byToken=new Map(tokens.map(t=>[t.name,t]))
 const components=componentRows(m,byToken)
 const counts=new Map(),consumers=new Map()
 for(const row of components){
  const {c}=row
  const key=c.id?'id:'+c.id:'name:'+c.name
  counts.set(key,(counts.get(key)||0)+1)
  row.key=key
  row.usage=row.screens.length?'used':row.uncertain.length?'ambiguous':'unmapped'
  for(const name of distinct(row.tokens)){
   if(!consumers.has(name))consumers.set(name,[])
   consumers.get(name).push(row)
  }
 }
 for(const [i,row] of components.entries()){
  row.stable=counts.get(row.key)===1
  if(!row.stable)row.key='local:'+i
 }
 const groups=distinct(tokens.map(t=>t.group))
 const categories=distinct(components.map(r=>r.category))
 const used=new Set(components.flatMap(r=>r.screens.map(s=>s.id)))
 const screens=(m.screens||[]).filter(s=>used.has(s.id))
 const missing=[...consumers.keys()].filter(k=>!byToken.has(k))
 const ids=new Set(components.map(r=>r.c.id).filter(Boolean))
 const names=new Set(components.map(r=>r.c.name))
 const unresolved=(m.screens||[]).flatMap(s=>{
  const explicit=s.componentIds?.length
  return distinct(explicit?s.componentIds:s.components||[]).filter(x=>!(explicit?ids:names).has(x)).map(ref=>({s,ref}))
 })
 return {components,tokens,byToken,consumers,groups,categories,screens,missing,unresolved,
  defaultLayout:components.some(x=>x.preview)&&components.filter(x=>x.preview).length>=components.length/2?'grid':'list'}
}

export function catalogResults(index,f){
 const {components,tokens,consumers}=index
 const conflict=!!f.screen&&['unmapped','ambiguous'].includes(f.use)
 const rows=components.filter(r=>(!f.category||r.category===f.category)&&
  (!f.screen||r.screens.some(s=>s.id===f.screen))&&(!f.use||f.use===r.usage)&&matches(f.q,r.search))
 if(f.sort==='name')rows.sort(byName)
 if(f.sort==='usage')rows.sort((a,b)=>b.screens.length-a.screens.length||byName(a,b))
 const visible=tokens.filter(t=>(!f.token||f.token===t.group)&&matches(f.q,t.name,t.value,t.theme,t.unit,t.type,t.group))
 const explicit=f.tab==='tokens'||f.tab==='components'
 const preferTokens=explicit?f.tab==='tokens':f.q.trim()?(!rows.length&&visible.length>0):!!(f.key||f.token&&!f.category&&!f.screen&&!f.use)
 const tokenMode=!!tokens.length&&(!components.length||preferTokens)
 const list=tokenMode?visible:rows
 const sections=new Map()
 for(const row of list){
  const label=tokenMode?row.group:f.group==='category'?row.category||'Uncategorized':
   f.group==='source'?row.code[0]||'Source not recorded':''
  if(!sections.has(label))sections.set(label,[])
  sections.get(label).push(row)
 }
 const token=visible.find(t=>t.name===f.key)
 const selected=tokenMode?token:rows.find(r=>r.stable&&(f.id?r.c.id===f.id:!!f.name&&!r.c.id&&r.c.name===f.name))
 const linked=token?consumers.get(token.name)||[]:[]
 return {rows,visible,tokenMode,sections:[...sections],selected,conflict,linked,
  linkedScreens:uniqueScreens(linked.flatMap(r=>r.screens))}
}

// Render only simple, bounded samples. Authored CSS and remote URLs never run here.
export function tokenSample(t){
 if(t.color&&!/[();]/.test(t.value.replace(/^(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([\d,.% /a-z-]+\)$/i,'')))return {backgroundColor:t.value}
 const raw=(t.value+(t.unit||'')).trim()
 if(t.group==='Typography'){
  const {family,weight}=t.font||{}
  if(typeof family==='string'&&/^[\p{L}\d .-]{1,64}$/u.test(family))
   return {fontFamily:family,fontWeight:/^[1-9]00$/.test(weight)?weight:undefined}
 }
 const match=/^(\d+(?:\.\d+)?)\s*(px|rem|em)$/i.exec(raw)
 if(!match)return
 const size=match[1]+match[2]
 if(t.group==='Radius')return {borderRadius:size}
 if(t.group==='Spacing')return {width:'min(100%, '+size+')'}
 if(t.group==='Typography')return {fontSize:'min(28px, '+size+')'}
}
