import {milestones} from './delivery-model.mjs'
import {safeText,list,pending,statusOfTasks,page} from './workspace-data-shared.mjs'
import {intent,ref} from './development-data-context.mjs'
import {roadmapTasks} from './development-data-roadmap-tasks.mjs'
import {selectRoadmap} from './development-data-roadmap-selection.mjs'
export {selectRoadmap}

function common(values){
 const distinct=new Set(values.filter(Boolean))
 return distinct.size===1?[...distinct][0]:null
}
const issue=(code,reason,refs=[])=>({code,reason,refs})
function grouped(ctx,tasks,edges,issues){
 // Reuse the dependency ordering in Delivery. The original records and their
 // milestone labels stay intact, including when display names share a title.
 const rank={milestone:0,ungrouped:1,archive:2}
 const ordered=milestones(tasks.map(t=>({id:t.id,status:t.status,depends:t.depends,
  milestone:t.milestoneId,kind:t.groupKind})).sort((a,b)=>rank[a.kind]-rank[b.kind]))
 const byId=new Map(tasks.map(t=>[t.id,t]))
 const timelines=new Map(ctx.workspace.overview.milestones.map(m=>[m.name,m]))
 const cyclic=new Set(edges.filter(e=>e.issue==='Dependency cycle').map(e=>e.to))
 return ordered.map((row,order)=>{
  const ids=row.items.map(t=>t.id),members=ids.map(id=>byId.get(id)),first=members[0]
  const active=members.filter(t=>t.status!=='Cancelled')
  const changes=[...new Set(members.flatMap(t=>t.changeIds))]
  const changeId=changes.length===1&&members.every(t=>t.changeId===changes[0])?changes[0]:null
  const timeline=timelines.get(first.milestone)
  const activeIds=new Set(active.map(t=>t.id))
  const exact=timeline&&timeline.taskIds.length===activeIds.size&&timeline.taskIds.every(id=>activeIds.has(id))
  const conflict=row.orderConflict===true||members.some(t=>cyclic.has(t.id))
  const name=common(members.map(t=>t.milestoneName))
  if(!name)issues.push(issue('milestone-name','The milestone has conflicting names.',[ref('milestone',row.name)]))
  const progress=statusOfTasks(members)
  return {id:row.name,kind:first.groupKind,name:name||row.name,order:order+1,changeId,changeIds:changes,
   stage:common(members.map(t=>t.stage)),taskIds:ids,visibleIds:ids,progress,
   orderConflict:conflict,targetId:exact?timeline.targetId:null,dueAt:exact?timeline.dueAt:null,
   destination:changeId?intent('development-path',{change:changeId}):null}
 })
}

function planFor(ctx,register,overview,work,tasks){
 const selected=work?.id??overview.focus?.changeId
 const current=work||ctx.work.get(selected)
 if(!current||current.conflict)return null
 const meta=register.meta.find(m=>m.changeId===current.id)
 const group=ctx.groups.get(current.id)
 const active=group.activeTaskId??(overview.focus?.changeId===current.id?overview.focus.taskId:null)
 const task=tasks.find(t=>t.id===active&&t.changeId===current.id&&t.status==='In progress')
 const reason=safeText(group.planReason)||safeText(group.pathReason)
 const source=list(group.parts).find(part=>part?.section==='plan'&&current.source.some(doc=>doc.id===part.docId))
 const implementation=task?.available&&meta?.next?.page==='implementation'&&meta.next.params.task===task.id?meta.next:null
 return {changeId:current.id,source:source?ref('document',source.docId):null,reason,activeTask:task?.id??null,
  attempt:task?.attemptId??null,implementation,
  destination:source||reason||meta?.next?.page==='planning'?intent('planning',{change:current.id}):null}
}

export function roadmapData(ctx,register,overview){
 const change=ctx.options.change,scoped=change!=null
 const work=scoped?ctx.work.get(change):null
 const invalid=scoped&&(!work||work.conflict)
 const waiting=pending(ctx.input,'tasks')||scoped&&ctx.workState==='pending'
 const source=scoped?ctx.groups.get(change):null
 const mapped=!scoped||!!work?.progressBasis||Array.isArray(source?.taskIds)||Array.isArray(source?.scope?.tasks)
 const known=!invalid&&!waiting&&mapped&&Array.isArray(ctx.input.tasks)
 const issues=ctx.issues.filter(i=>!scoped&&i.code==='invalid-task'||scoped&&i.refs.some(r=>r.kind==='change'&&r.id===change))
 if(invalid&&!waiting)issues.push(issue('invalid-scope','This development is unavailable. Choose a valid scope.'))
 if(!invalid&&!waiting&&!mapped)issues.push(issue('unknown-scope','Task membership is not recorded for this development.'))
 const keys=known?new Set(scoped?work.taskIds:ctx.tasks.keys()):new Set()
 const result=keys.size?roadmapTasks(ctx,work,keys,issues):{tasks:[],edges:[]}
 const {edges}=result
 const groups=grouped(ctx,result.tasks,edges,issues)
 const byId=new Map(result.tasks.map(t=>[t.id,t]))
 const taskIds=groups.flatMap(g=>g.taskIds)
 const tasks=taskIds.map(id=>byId.get(id))
 const scope={kind:scoped?'change':'project',changeId:scoped?safeText(change):null,
  label:scoped?work?.title||'Unavailable development':'Entire project',taskIds,
  valid:!invalid,basis:work?.progressBasis??(scoped?null:'project')}
 if(groups.some(g=>g.orderConflict))issues.push(issue('order-conflict','The task or milestone sequence cannot be verified.'))
 for(const e of edges)if(e.issue)issues.push(issue('dependency',e.issue,[ref('task',e.from),ref('task',e.to)]))
 const missing=issues.some(i=>i.code==='invalid-task'||i.code==='unresolved-task')
 const progress=known?statusOfTasks(tasks,missing):null
 const summary={progress,recordCount:known?tasks.length:null,matched:known?tasks.length:null,
  remaining:progress&&!progress.unknown&&!missing?progress.total-progress.done:null,
  complete:!!progress?.total&&!missing&&!progress.unknown&&progress.done===progress.total}
 const plan=known?planFor(ctx,register,overview,work,tasks):null
 const state=waiting?'pending':invalid?'unavailable':!known?'unavailable':
  issues.length||progress.unknown?'partial':tasks.length?'ready':'empty'
 const data=page({scope:invalid?state:'ready',tasks:state,groups:state,edges:known?edges.length?'ready':'empty':state,
  plan:plan?'ready':known?'empty':state},{scope,tasks,groups,summary,edges,plan,issues,state,
   selection:{query:'',status:'all',milestone:null,ungrouped:false,sort:'order'}})
 return selectRoadmap(data,ctx.options.roadmapFilters)
}
