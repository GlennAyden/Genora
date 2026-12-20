import {page,availability,safeText,list} from './workspace-data-shared.mjs'
import {intent} from './development-data-context.mjs'
import {focusData} from './development-data-focus.mjs'
import {activityData,attentionData,dependencyData} from './development-data-signals.mjs'

function milestones(ctx){
 const open=[]
 for(const group of ctx.workspace.overview.milestones){
  if(group.progress.done===group.progress.total||!safeText(group.name))continue
  const ids=group.taskIds.filter(id=>ctx.tasks.has(id))
  if(!ids.length)continue
  const owners=ids.map(id=>ctx.owners.get(id))
  const change=owners[0]?.size===1?[...owners[0]][0]:null
  const changeId=change&&owners.every(set=>set?.size===1&&set.has(change))?change:null
  open.push({name:group.name,taskIds:ids,progress:group.progress,dueAt:group.dueAt,targetId:group.targetId,
   orderConflict:group.orderConflict,changeId,destination:intent('roadmap',{change:changeId})})
 }
 return open
}

export function developmentOverview(ctx,{proofs,activity:history}){
 const {workspace,workState,input}=ctx
 const ws=workspace.overview
 const result=focusData(ctx,proofs)
 const queue=attentionData(ctx),upcoming=milestones(ctx)
 const activity=activityData(ctx,history),dependencies=dependencyData(ctx,result.focus)
 const attentionSource=input.content?.development?.attention
 const queueKnown=Array.isArray(attentionSource)||Array.isArray(input.content?.health?.groups)||
  Array.isArray(input.content?.findings)||Array.isArray(input.findings)||Array.isArray(input.tasks)
 const partial=ctx.issues.some(x=>x.code==='unresolved-attention')
 const waiting=ws.availability.issues==='pending'
 const focusPending=workState==='pending'&&!result.focus
 const release=workspace.releases.readiness
 const available=workspace.releases.availability.readiness
 const showRelease=release.platforms.length>0||workspace.releases.items.length>0
 if(!showRelease)result.actions.releases=null
 const payload=page({
  work:workState,summary:workState,active:workState,planned:workState,
  focus:result.focusState.kind==='conflict'?'partial':focusPending?'pending':
   result.focus?'ready':workState==='unavailable'&&!list(input.tasks).length?'unavailable':'empty',
  queue:waiting&&!queue.length?'pending':availability(queueKnown||queue.length?queue:null,partial||waiting),
  upcoming:ws.availability.milestones==='unavailable'?'unavailable':availability(upcoming,ws.availability.milestones==='partial'),
  activity:ws.availability.activity,projectHealth:workspace.quality.availability.health,
  release:available,projectProgress:ws.availability.tasks
 },{...ctx.workSummary,...result,queue,upcoming,activity,dependencies,issues:ctx.issues,
  projectHealth:workspace.quality.health,release:showRelease?release:null,showRelease,
  projectProgress:Array.isArray(input.tasks)?ws.progress:null})
 if(ctx.issues.length)payload.state='partial'
 return payload
}
