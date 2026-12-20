import {taskStatus} from './task-state.mjs'
export {taskStatus}
import {statusLabel} from './ui-status.mjs'
import {records,knownTaskStatus} from './product-data.mjs'

export function taskSteps(task){
 return (Array.isArray(task.steps)?task.steps:[]).map(s=>({
  name:typeof s==='string'?s:[s?.name,s?.text,s?.title,s?.id].find(x=>typeof x==='string'),
  status:typeof s?.status==='string'?statusLabel(s.status):''
 }))
}
export function progress(tasks){
 const active=tasks.filter(t=>taskStatus(t)!=='Cancelled')
 const done=active.filter(t=>taskStatus(t)==='Done').length
 const unknown=active.filter(t=>!knownTaskStatus({status:taskStatus(t)})).length
 return {done,total:active.length,unknown,cancelled:tasks.length-active.length}
}
// Stable dependency-first walk. Keep every record visible, including a
// legacy cycle. An unresolved group must never certify the order of work.
function ordered(rows,needs){
 const active=new Set(),seen=new Set(),items=[],stack=[]
 let conflict=false
 for(const root of rows){
  stack.push(root)
  while(stack.length){
   const row=stack.at(-1)
   if(seen.has(row)){stack.pop();continue}
   if(active.has(row)){
    active.delete(row);seen.add(row);items.push(row);stack.pop()
    continue
   }
   active.add(row)
   for(const dep of [...(needs.get(row)||[])].reverse()){
    if(active.has(dep))conflict=true
    else if(!seen.has(dep))stack.push(dep)
   }
  }
 }
 return {items,conflict}
}
export function milestones(tasks){
 const map=new Map(),owners=new Map(),byId=new Map(),needs=new Map()
 for(const t of tasks){
  const name=String(t.milestone??'')
  if(!map.has(name))map.set(name,{name,items:[]})
  const phase=map.get(name)
  phase.items.push(t)
  owners.set(t,phase)
  if(taskStatus(t)!=='Cancelled')byId.set(t.id,t)
 }
 for(const t of byId.values())for(const id of t.depends||[]){
  const dep=byId.get(id)
  if(!dep)continue
  const same=owners.get(t)===owners.get(dep)
  const item=same?t:owners.get(t)
  if(!needs.has(item))needs.set(item,new Set())
  needs.get(item).add(same?dep:owners.get(dep))
 }
 const phases=ordered(map.values(),needs)
 return phases.items.map(phase=>{
  const {items,conflict}=ordered(phase.items,needs)
  return {name:phase.name,items,...progress(items),...(conflict||phases.conflict?{orderConflict:true}:{})}
 })
}
export function deliveryIndex(m){
 const tasks=records(m.tasks),features=records(m.content?.features?.length?m.content.features:m.features)
 const consumers=new Map(),packages=new Map(),owners=new Map(),changes=new Map()
 function add(map,id,row){
  if(!map.has(id))map.set(id,new Set())
  map.get(id).add(row)
 }
 for(const t of tasks.values()){
  for(const id of t.depends||[])add(consumers,id,t.id)
  for(const id of t.featureIds||[])add(owners,t.id,id)
 }
 for(const f of features.values())for(const id of f.taskIds||[])add(owners,id,f.id)
 for(const r of m.releases||[])for(const id of r.taskIds||[])add(packages,id,r)
 for(const c of m.content?.changePages?.items||[])for(const id of c.scope?.tasks||[])add(changes,id,c)
 return {tasks,features,consumers,owners,packages,changes,evidence:records(m.evidence)}
}
// Keep traversals bounded even when legacy records form a cycle.
export function impact(index,id,parents=new Map()){
 const queue=[id],seen=new Set(queue)
 let cycle=false
 for(let i=0;i<queue.length;i++)for(const child of index.consumers.get(queue[i])||[]){
  if(child===id)cycle=true
  if(!seen.has(child)){parents.set(child,queue[i]);seen.add(child);queue.push(child)}
 }
 return {affected:queue.slice(1),cycle}
}
export const taskOrder=['Planned','In progress','Blocked','Done','Cancelled']
const orderOf=s=>taskOrder.includes(s)?taskOrder.indexOf(s):taskOrder.length
const compare=new Intl.Collator('en',{numeric:true,sensitivity:'base'}).compare
export const sortFields={name:'Task',status:'Status',milestone:'Milestone',steps:'Steps',depends:'Dependencies'}
export function sortTasks(rows,sort){
 const key=sort?.replace(/^-/,'')
 if(!Object.hasOwn(sortFields,key))return rows
 function value(t){
  if(key==='status')return orderOf(taskStatus(t))
  if(key==='depends')return prerequisites(t).length
  if(key==='steps')return t.steps?.length||0
  return t[key]??(key==='name'?t.id:'')
 }
 return [...rows].sort((a,b)=>(sort.startsWith('-')?-1:1)*compare(value(a),value(b)))
}
export function phaseRows(all,visible){
 const matches=new Set(visible.map(t=>t.id))
 return milestones(all).map((d,i)=>({
  ...d,number:i+1,shown:d.items.filter(t=>matches.has(t.id)),
  active:d.items.some(t=>taskStatus(t)==='In progress'),
  blocked:d.items.filter(t=>taskStatus(t)==='Blocked').length
 })).filter(d=>d.shown.length)
}
export function stepSummary(t){
 const steps=taskSteps(t)
 if(!steps.length)return ''
 const classified=steps.filter(s=>s.status)
 const done=classified.filter(s=>s.status==='Done').length
 return 'Steps · '+steps.length+(classified.length?' · '+done+' done':'')+
  (classified.length&&classified.length<steps.length?' · '+(steps.length-classified.length)+' unreported':'')
}
export const prerequisites=t=>[...new Set(t.depends||[])]
export const blockReason=t=>[t.blockedReason,t.blocker,t.blockedByReason].find(x=>typeof x==='string'&&x.trim())
export function roadmap(tasks,{query='',milestone='',status='',sort=''}={},index){
 const needle=query.trim().toLowerCase()
 const groups=new Map(),phases=new Set(),statuses=new Set(taskOrder),matches=new Map(),rows=[]
 const wanted=status&&taskStatus({status})
 const includes=x=>String(x??'').toLowerCase().includes(needle)
 for(const {items} of milestones(tasks))for(const t of items){
  const state=taskStatus(t),phase=String(t.milestone??'')
  if(phase)phases.add(phase)
  statuses.add(state)
  if(wanted&&wanted!==state||milestone&&phase!==milestone)continue
  if(needle){
   const featureIds=[...(index?.owners.get(t.id)||t.featureIds||[])]
   const fields=[
    ['Task ID',[t.id]],['Title',[t.name]],['Milestone',[phase]],['Status',[state,t.status]],
    ['Step',taskSteps(t).map(s=>s.name)],['Prerequisite',(t.depends||[]).flatMap(id=>[id,index?.tasks.get(id)?.name])],
    ['Feature',featureIds.flatMap(id=>[id,index?.features.get(id)?.name])],
    ['Release',[...(index?.packages.get(t.id)||[])].flatMap(r=>[r.id,r.name])],
    ['Evidence',t.evidenceIds||[]],['Change',[...(index?.changes.get(t.id)||[])].flatMap(x=>[x.id,x.title])]
   ]
   const match=fields.find(([,items])=>items.some(includes))
   if(!match)continue
   matches.set(t.id,match[0])
  }
  rows.push(t)
 }
 if(needle)rows.sort((a,b)=>Number(b.id.toLowerCase()===needle)-Number(a.id.toLowerCase()===needle))
 const sorted=sortTasks(rows,sort)
 for(const t of sorted){
  const key=taskStatus(t)
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(t)
 }
 const ordered=[...statuses].sort((a,b)=>orderOf(a)-orderOf(b)||compare(a,b))
 return {rows:sorted,groups:new Map(ordered.filter(s=>groups.has(s)).map(s=>[s,groups.get(s)])),
  matches,milestones:[...phases],statuses:ordered,count:rows.length}
}
export function deliveryURL(view,patch={},search=''){
 const params=new URLSearchParams(search)
 params.set('view',view)
 for(const [key,value] of Object.entries(patch)){
  if(value==null||value==='')params.delete(key)
  else params.set(key,value)
 }
 return '?'+params
}
export function taskLink(id,visible,scope,search){
 const keep=!id||visible.has(id)
 return deliveryURL('Tasks',{task:id,return_task:null,...(!keep&&{task_query:null,task_status:null,task_milestone:null}),
  ...(id&&!scope.has(id)&&{feature:null,screen:null,scope:null})},search)
}
export function releaseDate(r){
 const value=r.releasedAt||r.deployedAt||r.date||r.at
 return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(value)&&Number.isFinite(Date.parse(value))?value:''
}
export function releaseRows(items,{query='',target='',env='',status='',sort=''},targets=[]){
 const q=query.trim().toLowerCase()
 const names=new Map(targets.map(t=>[t.id,t.name||t.platform]))
 const rows=items.filter(r=>(!target||r.platformId===target)&&(!env||r.environment===env)&&(!status||r.status===status)&&
  (!q||[r.name,r.id,r.status,statusLabel(r.status),r.revision,r.build,r.artifact,r.environment,r.platformId,names.get(r.platformId),...r.taskIds||[]].some(x=>String(x??'').toLowerCase().includes(q))))
 if(['newest','oldest'].includes(sort)){
  const dates=new Map(rows.map(r=>[r,Date.parse(releaseDate(r))]))
  rows.sort((a,b)=>{
   const x=dates.get(a),y=dates.get(b)
   return isNaN(x)||isNaN(y)?Number(isNaN(x))-Number(isNaN(y)):sort==='newest'?y-x:x-y
  })
 }
 return rows
}

export function releaseWork(r,index){
 const ids=[...new Set(r.taskIds||[])]
 const linked=ids.map(id=>index.tasks.get(id)).filter(Boolean)
 return {ids,...progress(linked),unmapped:ids.length-linked.length,blocked:linked.filter(t=>taskStatus(t)==='Blocked')}
}

const releaseKeys=['rel_query','rel_target','rel_env','rel_status','rel_sort','rel_y']
function releaseContext(search){
 const params=new URLSearchParams(search)
 return Object.fromEntries(releaseKeys.filter(k=>params.get(k)).map(k=>[k,params.get(k)]))
}
// Only carry task context across the release boundary. Never echo arbitrary URL fields.
const taskKeys=['feature','screen','scope','task','task_layout','task_milestone','task_status','task_query','task_sort','xp_from','product_from']
export function taskContext(search){
 const params=new URLSearchParams(search)
 const scope=params.get('task_origin')==='scoped'?'origin_':''
 return Object.fromEntries(taskKeys.flatMap(k=>{
  const value=params.get((['feature','scope','screen'].includes(k)?scope:'')+k)
  return value?[[k,value]]:[]
 }))
}
export function releaseFromTasks(search,release,tab,withinScope=true){
 const context=taskContext(search)
 if(!withinScope){
  context.task_origin='scoped'
  for(const k of ['feature','scope','screen']){
   context['origin_'+k]=context[k]
   delete context[k]
  }
 }
 const source=new URLSearchParams(search).get('rel_from')
 const preserve=withinScope&&(!release||release===source)
 return deliveryURL('Releases',{...context,...(preserve&&releaseContext(search)),release:release||source,tab})
}
export function tasksFromRelease(search,id,index,scoped){
 const context=taskContext(search)
 const origin=new URLSearchParams(search)
 // A link into a task carries explicit release filters, never a nested return URL.
 const extra=releaseContext(search)
 if((id||Object.keys(extra).length)&&!origin.has('task_origin')){
  Object.assign(context,extra)
  if(origin.has('release')&&(!origin.has('task')||Object.keys(extra).length))context.rel_from=origin.get('release')
 }
 const url=deliveryURL('Tasks',context)
 if(!id)return url
 const rows=roadmap(scoped,{query:context.task_query,status:context.task_status,milestone:context.task_milestone},index).rows
 return taskLink(id,new Set(rows.map(t=>t.id)),new Set(scoped.map(t=>t.id)),url)
}
