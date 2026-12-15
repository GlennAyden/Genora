import {featureRouteScope} from './route-scope.mjs'
import {unique} from './canvas-model.mjs'
import {groupBy} from './product-data.mjs'

// Import checks count files, not mappings. The same path can be mapped by a
// screen and its handler, and skipped language totals also include missing files.
export function architectureStatus(data){
 const checked=data?.importsChecked||0,issues=data?.issues?.length||0
 const paths=new Set(),absent=new Set()
 for(const entry of data?.entries||[]){
  if(!entry.path)continue
  paths.add(entry.path)
  if(entry.found===false)absent.add(entry.path)
 }
 const missing=absent.size
 const skipped=Math.max(paths.size-checked-missing,
  new Set((data?.skipped||[]).filter(path=>!absent.has(path))).size,
  (data?.languages||[]).reduce((sum,l)=>sum+(l.skipped||0),0)-missing)
 const label=!checked?'Not assessed':issues?'Findings':skipped||missing?'Partial':'No findings in checked files'
 return {label,checked,skipped,missing,issues}
}

const groups=['features','targets','implementations','screens','bindings','endpoints','services','entities']
const projection=fn=>Object.fromEntries(groups.map(k=>[k,fn(k)]))
// Search displayed data, including nested contract details, without exposing JSON keys.
const values=value=>value&&typeof value==='object'?Object.values(value).map(values).join(' '):value??''
const actions=s=>[...s.actions||[],...s.operations||[]]

// Keep direct consumers separate from bound actions. Sharing an implementation
// does not establish which of its screens or handlers calls an operation.
function neighbours(rows){
 const links=new Map(),byAction=groupBy(rows.bindings,'actionId'),owners=new Map()
 const link=(from,to)=>{
  if(!from||!to||from===to)return
  if(!links.has(from))links.set(from,new Set())
  if(!links.has(to))links.set(to,new Set())
  links.get(from).add(to)
  links.get(to).add(from)
 }
 for(const s of rows.screens){
  link(s.id,s.platformId)
  for(const f of s.featureIds||[])link(s.id,f)
  for(const a of actions(s)){
   if(a.id)owners.set(a.id,s.id)
   link(s.id,a.endpointId)
   if(a.endpointId)for(const b of byAction.get(a.id)||[])link(b.id,a.endpointId)
  }
 }
 for(const b of rows.bindings){
  link(b.id,b.screenId)
  for(const op of [b.endpointId,...b.endpointIds||[]]){
   link(b.id,op)
   link(b.screenId,op)
  }
 }
 for(const i of rows.implementations){
  for(const id of [i.featureId,i.platformId,...i.screenIds||[],...i.endpointIds||[],...i.serviceIds||[]])link(i.id,id)
 }
 for(const entity of rows.entities)for(const column of entity.columns||[])
  if(typeof column.references==='string')link(entity.id,column.references.split('.')[0])
 for(const e of rows.endpoints){
  for(const step of Array.isArray(e.executionPath)?e.executionPath:[]){
   if(!step)continue
   for(const id of [step.entityId,step.serviceId,step.operationId])link(e.id,id)
  }
  for(const id of [e.serviceId,...e.entityIds||[],...e.featureIds||[]])link(e.id,id)
  for(const id of e.actionIds||[]){
   link(e.id,owners.get(id))
   for(const b of byAction.get(id)||[])link(e.id,b.id)
  }
 }
 return links
}

export function engineeringModel(m,{feature='',target='',kind='',status='',q='',screen=''}={}){
 const all=projection(k=>m[k]||[])
 if(!all.features.length)all.features=m.content?.features||[]
 const links=neighbours(all)
 const availableKinds=unique(all.endpoints.map(e=>e.kind))
 const availableStatuses=unique(all.endpoints.map(e=>e.state))
 const index=new Map()
 for(const key of groups)for(const item of all[key])index.set(item.id,{key,item})
 function collect(ids){
  const result=projection(()=>[])
  for(const id of ids){
   const entry=index.get(id)
   if(entry)result[entry.key].push(entry.item)
  }
  return result
 }
 let rows=all
 function narrow(ids){
  rows=projection(k=>rows[k].filter(x=>ids.has(x.id)))
 }
 // Each active filter intersects its own scope. Never expand back out via a
 // shared service, feature or target into other consumers.
 function scope(id,key,params){
  const saved=params&&featureRouteScope({...m,screens:all.screens,content:m.content||{}},new URLSearchParams(params))
  if(!rows[key].some(row=>row.id===id))return narrow(new Set())
  const ids=new Set([id,...links.get(id)||[]])
  if(saved&&!saved.missing)for(const k of groups)for(const ref of saved.scope[k]||[]){
   // A passport includes dependencies and their consumers. Explicit feature
   // ownership takes precedence here. Keep legacy unowned mappings, and add
   // shared contracts below when the scoped code or screen actually uses them.
   if(key==='features'){
    const item=index.get(ref)?.item
    if(item?.featureId&&item.featureId!==id)continue
    if(item?.featureIds?.length&&!item.featureIds.includes(id))continue
    if(k==='bindings'&&item?.screenId&&!ids.has(item.screenId))continue
   }
   ids.add(ref)
  }
  const consumers=collect(ids)
  for(const i of consumers.implementations){
   if(key!=='features')ids.add(i.featureId)
   if(key!=='targets')ids.add(i.platformId)
   if(key!=='screens')for(const s of i.screenIds||[])ids.add(s)
   for(const op of i.endpointIds||[])ids.add(op)
   for(const svc of i.serviceIds||[])ids.add(svc)
  }
  for(const s of collect(ids).screens){
   if(key!=='targets')ids.add(s.platformId)
   if(key!=='features')for(const f of s.featureIds||[])ids.add(f)
   for(const ref of links.get(s.id)||[])if(['bindings','endpoints'].includes(index.get(ref)?.key))ids.add(ref)
  }
  for(const op of collect(ids).endpoints){
   ids.add(op.serviceId)
   for(const ref of links.get(op.id)||[])if(['entities','services'].includes(index.get(ref)?.key))ids.add(ref)
   if(key!=='features')for(const f of op.featureIds||[])ids.add(f)
   for(const entity of op.entityIds||[])ids.add(entity)
  }
  narrow(ids)
 }
 if(feature)scope(feature,'features',{feature})
 if(screen)scope(screen,'screens',{scope:'screen',screen})
 if(target)scope(target,'targets')
 const needle=q.trim().toLowerCase()
 if(kind||status||needle){
  const matches=rows.endpoints.filter(op=>{
   if(kind&&op.kind!==kind||status&&op.state!==status)return false
   if(!needle)return true
   const names=[...links.get(op.id)||[]].map(id=>index.get(id)?.item?.name)
   const labels=collect(links.get(op.id)||[]).screens.flatMap(s=>actions(s)
    .filter(a=>op.actionIds?.includes(a.id)||a.endpointId===op.id).map(a=>a.label))
   return [values(op),op.method,op.path,...names,...labels].join(' ').toLowerCase().includes(needle)
  })
  const ids=new Set(matches.map(op=>op.id))
  for(const op of matches)for(const ref of links.get(op.id)||[])ids.add(ref)
  const consumers=collect(ids)
  for(const i of consumers.implementations){
   ids.add(i.platformId)
   ids.add(i.featureId)
   for(const s of i.screenIds||[])ids.add(s)
  }
  for(const s of consumers.screens)ids.add(s.platformId)
  narrow(ids)
 }
 const visible=new Set(groups.flatMap(k=>rows[k].map(x=>x.id)))
 function related(id){
  if(!visible.has(id))return collect([])
  const ids=new Set(links.get(id))
  // Reverse navigation from a data entity to its service (or vice versa)
  // follows only operations visible in the current scope.
  const type=index.get(id).key
  for(const ref of [...ids]){
   if(!visible.has(ref))continue
   const {key,item}=index.get(ref)
   if(key==='implementations'||key==='screens')ids.add(item.platformId)
   if(key==='implementations'&&type==='endpoints')ids.add(item.featureId)
   if(key==='endpoints'){
    if(type==='entities')ids.add(item.serviceId)
    if(type==='services')for(const eid of item.entityIds||[])ids.add(eid)
   }
  }
  ids.delete(id)
  return collect([...ids].filter(ref=>visible.has(ref)))
 }
 return {...rows,availableKinds,availableStatuses,related}
}
