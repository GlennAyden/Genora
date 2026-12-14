import {named,unique,views} from './canvas-model.mjs'
import {coverageChecks,filteredScreens,screenMetrics} from './experience-model.mjs'
import {screenURL} from './record-links.mjs'

export const pageSize=40
const collator=new Intl.Collator('en',{numeric:true,sensitivity:'base'})
export function screenInventory(m,filters){
 const context=filteredScreens(m,{...filters,gap:''})
 const gaps=screenMetrics.map(({key,gap,missing})=>({gap,label:missing,count:context.reduce((n,x)=>n+Number(!coverageChecks[key](x)),0)}))
 const results=filters.gap?filteredScreens(m,filters):context
 const buckets=new Map()
 for(const x of results){
  const keys=filters.group==='feature'?x.featureIds:filters.group==='role'?x.roles:filters.group==='target'?[x.platformId]:[]
  // Group multi-membership by its exact set, so counts and pages never duplicate a screen.
  const ids=unique(keys||[]).sort()
  const key=JSON.stringify(ids)
  if(!buckets.has(key)){
   const source=filters.group==='feature'?m.features:filters.group==='target'?m.targets:null
   const label=ids.map(id=>named(source,id)).join(' · ')||'Not mapped'
   buckets.set(key,{key,label,items:[]})
  }
  buckets.get(key).items.push(x)
 }
 const groups=[...buckets.values()].sort((a,b)=>collator.compare(a.label,b.label))
 const entries=groups.flatMap(group=>{
  if(['name','id'].includes(filters.sort))group.items.sort((a,b)=>collator.compare(a[filters.sort]||'',b[filters.sort]||''))
  return group.items.map(screen=>({screen,group}))
 })
 return {entries,gaps,total:context.length}
}
export function inventorySelection(screen,current){
 if(!screen)return {}
 const same=screen.id===current.id
 const items=views(screen)
 const view=same&&(items.find(x=>x.id&&x.id===current.viewId)||items.find(x=>x.device===current.device&&(!current.state||x.state===current.state)))
 const v=view||items[0]
 if(!v)return same?{id:screen.id,state:current.state,device:current.device}:{id:screen.id}
 return {id:screen.id,device:v.device,state:v.state,viewId:v.id}
}
export function inventoryURL(href,screen,current){
 return screenURL(href,inventorySelection(screen,current))
}
export function previewOf(a,selected){
 const list=selected?[selected]:views(a)
 for(const field of ['design','actual','prototypeImage']){
  const view=list.find(v=>v[field])
  if(view)return {image:view[field],label:{design:'Design',actual:'Capture',prototypeImage:'Prototype'}[field]}
 }
 return null
}
export function variantsByContext(a){
 const groups=new Map()
 for(const view of views(a)){
  const label=[view.device,view.state,view.orientation].filter(Boolean).join(' · ')||'Default'
  if(!groups.has(label))groups.set(label,[])
  groups.get(label).push(view)
 }
 return [...groups]
}
export function screenConnections(m,screen){
 const byId=new Map(m.screens.map(a=>[a.id,a]))
 const incoming=[],outgoing=[]
 for(const a of m.screens)for(const action of a.actions||[]){
  if(a.id===screen.id)outgoing.push({other:byId.get(action.to),action})
  else if(action.to===screen.id)incoming.push({other:a,action})
 }
 return {incoming,outgoing}
}
