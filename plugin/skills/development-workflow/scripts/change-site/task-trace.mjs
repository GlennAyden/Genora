import {records,groupBy} from './product-data.mjs'
import {requirementsURL} from './requirements-model.mjs'
import {integrationLink} from './engineering-route.mjs'
import {deliveryURL} from './delivery-model.mjs'
import {recordURL} from './record-links.mjs'

const list=value=>Array.isArray(value)?value:[]
const cache=new WeakMap()
const tabs={endpoints:'contracts',services:'data',entities:'data',implementations:'implementations'}
export function milestoneURL(task){
 return deliveryURL('Tasks',{task_layout:'roadmap',task_milestone:task.milestone,task:task.id})
}

// A task's linked feature is context, not proof that every criterion, screen
// or case on that feature applies to this task. Resolve only the recorded IDs.
function index(m){
 const recordsById=new Map()
 for(const type of ['criteria','requirements','screens','endpoints','services','entities','implementations','cases']){
  for(const item of list(m[type]))recordsById.set(item.id,{type,item})
 }
 const requirements=records(m.requirements),tests=new Map(),byTask=new Map(),byRecord=new Map()
 const flow=groupBy(list(m.content?.flow?.nodes).filter(n=>['recorded','observed'].includes(n.confidence)),'recordId')
 function add(map,id,item){
  if(!map.has(id))map.set(id,new Set())
  map.get(id).add(item)
 }
 for(const c of list(m.cases)){
  for(const id of [c.targetId,...list(c.relatedIds),...list(c.criterionIds)])if(id)add(tests,id,c.id)
 }
 function resolve({type,item}){
  const id=item.id
  const link=(label,href)=>({id,label,href,type})
  if(type==='criteria'){
   const req=requirements.get(item.requirementId)
   return link('Criterion',requirementsURL(req?{id:req.id,q:id}:{orphans:'1',q:id}))
  }
  if(type==='requirements')return link('Requirement',requirementsURL({id}))
  if(type==='cases')return link('Test case',recordURL(type,id))
  const nodes=flow.get(id)||[]
  const lazy=m.studioDetails?.flow&&!m.content?.flow&&['screens','endpoints'].includes(type)
  if(nodes.length===1||lazy)return link('Canvas',integrationLink({tab:'flow',id:nodes[0]?.id||id}))
  if(type==='screens')return link('Screen',recordURL(type,id))
  return link(type==='endpoints'?'Operation':'Integration',integrationLink({tab:tabs[type],id}))
 }
 for(const task of list(m.tasks)){
  const ids=new Set([...list(task.criterionIds),...list(task.relatedIds),
   ...list(task.replacements).flatMap(row=>list(row?.caseIds)),...tests.get(task.id)||[]])
  for(const id of list(task.criterionIds))for(const test of tests.get(id)||[])ids.add(test)
  const links=[]
  for(const id of ids){
   const row=recordsById.get(id)
   if(!row)continue
   links.push(resolve(row))
   add(byRecord,id,task)
  }
  if(links.length)byTask.set(task.id,links)
 }
 return {byTask,byRecord}
}

// Loaded Studio models are immutable for the life of a view. Share the reverse
// lookup across all visible rows without adding it to the saved project.
export function taskTrace(m){
 if(!cache.has(m))cache.set(m,index(m))
 return cache.get(m)
}
