import {deliveryIndex,blockReason,taskSteps} from './delivery-model.mjs'
import {taskAvailable} from './task-state.mjs'
import {safeText,list,uniqueIndex} from './workspace-data-shared.mjs'
import {peek} from './development-data-focus.mjs'
import {cleanIds,intent,ref,targetFor} from './development-data-context.mjs'

// Identify cyclic edges, including self references, without recursive calls or
// repeating the entire consumer walk for each task in a large dependency graph.
function components(index){
 const {tasks,consumers}=index
 const order=[],seen=new Set(),result=new Map()
 for(const start of tasks.keys()){
  if(seen.has(start))continue
  const stack=[[start,false]]
  while(stack.length){
   const [id,post]=stack.pop()
   if(post){order.push(id);continue}
   if(seen.has(id))continue
   seen.add(id)
   stack.push([id,true])
   for(const child of consumers.get(id)||[])if(!seen.has(child))stack.push([child,false])
  }
 }
 for(const start of order.reverse()){
  if(result.has(start))continue
  const stack=[start]
  while(stack.length){
   const id=stack.pop()
   if(result.has(id))continue
   result.set(id,start)
   for(const dep of tasks.get(id).depends)if(tasks.has(dep)&&!result.has(dep))stack.push(dep)
  }
 }
 return result
}

function dependencyIndex(ctx,scope){
 const index=deliveryIndex({tasks:[...ctx.tasks.values()]})
 const component=components(index)
 const edges=[],blocked=new Map(),problems=new Set()
 for(const t of index.tasks.values()){
  for(const from of t.depends){
   if(!scope.has(t.id)&&!scope.has(from))continue
   const dependency=index.tasks.get(from)
   const issue=!dependency?'Missing or ambiguous prerequisite':
    component.get(t.id)===component.get(from)?'Dependency cycle':
    dependency.status==='Cancelled'?'Cancelled prerequisite':null
   const edge={from,to:t.id,kind:'prerequisite',external:!!dependency&&(!scope.has(t.id)||!scope.has(from)),issue,
    blocking:!!issue||dependency?.status!=='Done'}
   edges.push(edge)
   if(issue)problems.add(t.id)
   if(edge.blocking){
    if(!blocked.has(t.id))blocked.set(t.id,[])
    blocked.get(t.id).push(issue?issue+' · '+from:'Waiting for '+from)
   }
  }
 }
 return {edges,blocked,problems,consumers:index.consumers}
}

// Keep the recorded task status intact. A scheduled successor can still be
// Planned while it waits. That label never clears a failed prerequisite.
function displayState(t,source,record,waiting,problem){
 const pending=t.status==='Planned'||t.status==='In progress'
 if(!pending)return {label:t.status,column:t.status,reopened:null}
 const note=safeText(source.deliveryLabel)
 const scheduled=t.status==='Planned'&&note==='Planned'
 if(problem||waiting&&!scheduled)return {label:'Blocked',column:'Blocked',reopened:null}
 if(note==='Decision'||note==='In review')return {label:note,column:'Review',reopened:null}
 if(t.status==='In progress'&&source.reopened===true){
  const earlier=record?.attempts.find(a=>!a.current&&a.id===source.reopenedByAttemptId)
  return {label:'Reopened',column:'In progress',reopened:earlier?ref('attempt',earlier.id):ref('task',t.id)}
 }
 return {label:t.status==='Planned'&&!waiting&&t.depends.length?'Ready':t.status,column:t.status,reopened:null}
}

function groupIdentity(t,source,changes){
 const key=safeText(source.milestoneId)
 const title=safeText(source.milestoneTitle)||t.milestone
 if(!key&&!title){
  const archived=t.status==='Cancelled'&&!changes.length
  return archived?{id:'ARC',kind:'archive',name:'Unassigned archive'}:
   {id:'UNG',kind:'ungrouped',name:'Without a milestone'}
 }
 // Separate an authored milestone from the reserved ungrouped/archive buckets.
 const id=key||title
 return {id:/^(?:UNG|ARC|named:)/.test(id)?'named:'+id:id,kind:'milestone',name:title||key}
}

export function roadmapTasks(ctx,work,scope,issues){
 const {edges,blocked,problems,consumers}=dependencyIndex(ctx,scope)
 const evidence=uniqueIndex(ctx.workspace.quality.evidence)
 const features=uniqueIndex(ctx.workspace.features.items)
 const tasks=[]
 for(const id of scope){
  const t=ctx.tasks.get(id)
  if(!t)continue
  const source=ctx.original.get(id)
  const changeIds=[...(ctx.owners.get(id)||[])]
  const changeId=work&&changeIds.includes(work.id)?work.id:changeIds.length===1?changeIds[0]:null
  const owner=ctx.work.get(changeId)
  const validLink=owner&&!owner.conflict
  const record=peek(ctx,validLink?owner:null,t)
  const attemptId=record?.attempt??null
  const milestone=groupIdentity(t,source,changeIds)
  const declaredTargets=cleanIds([t.platformId,source.targetId],source.platformIds,source.targetIds)
  const targets=declaredTargets.length?declaredTargets.map(k=>targetFor(ctx.targets,k)).filter(Boolean):
   safeText(source.targetLabel)?[]:owner?.targets||[]
  const target=safeText(source.targetLabel)||targets.map(t=>t.name).join(' + ')||null
  const failed=blocked.get(id)||[]
  const invalid=source.depends!=null&&!Array.isArray(source.depends)||
   new Set(list(source.depends)).size!==t.depends.length
  const blockedReason=safeText(blockReason(source))||(invalid?'Invalid prerequisite reference':failed.join(' · ')||null)
  const available=!invalid&&!failed.length&&taskAvailable(t,ctx.tasks)
  const display=displayState(t,source,record,!!blockedReason,invalid||problems.has(id)||!!safeText(blockReason(source)))
  if(invalid||!record||declaredTargets.length>targets.length)issues.push({
   code:'incomplete-task',reason:'Check the recorded prerequisite, target or attempt for '+id+'.',refs:[{kind:'task',id}]})
  const destination=intent('task-detail',{task:id,change:validLink?changeId:null,attempt:attemptId})
  const searchTerms=[...taskSteps(source).map(s=>s.name),
   ...cleanIds(source.evidenceIds).map(key=>evidence.get(key)?.name),
   ...t.featureIds.map(key=>features.get(key)?.name),...changeIds].map(safeText).filter(Boolean)
  tasks.push({...t,...display,changeId,changeIds,targets,target,attemptId,attempts:record?.attempts??[],searchTerms,
   stage:safeText(source.milestoneStage)||owner?.stage||null,
   milestoneId:milestone.id,milestoneName:milestone.name,groupKind:milestone.kind,
   consumers:[...(consumers.get(id)||[])],blockedReason,available:available&&!blockedReason&&display.column!=='Review',destination})
 }
 return {tasks,edges}
}
