import {ids,list,safeText,uniqueIndex,validDate,availability,pending,statusOfTasks,visibleInProject} from './workspace-data-shared.mjs'
import {workspaceEventIndex} from './workspace-data.mjs'
import {taskStatus} from './task-state.mjs'

const buckets=new Map(Object.entries({
 draft:['draft','in discussion','proposed'],
 active:['active','in progress','in development','in review','needs review','review','implementation','sedang dikerjakan'],
 planned:['planned','planning','agreed','direncanakan'],
 blocked:['blocked','terhambat'],
 completed:['completed','done','closed','released','selesai'],
 cancelled:['cancelled','canceled','dibatalkan']
}).flatMap(([key,names])=>names.map(name=>[name,key])))

// Count each underlying record exactly once. Blocked is a subset of Active.
export const inBucket=(work,bucket)=>bucket==='all'||work.bucket===bucket||bucket==='active'&&work.bucket==='blocked'
function workSummary(work,state){
 const items=[...work.values()]
 const known=state!=='unavailable'&&state!=='pending'
 const counts={all:known?items.length:null}
 const groups={}
 for(const key of ['active','planned','completed','blocked','draft','cancelled','other']){
  const rows=items.filter(w=>inBucket(w,key))
  counts[key]=known?rows.length:null
  if(['active','planned','completed'].includes(key))groups[key]=rows
 }
 return {summary:counts,...groups}
}

export const cleanIds=(...values)=>ids(...values).filter(id=>safeText(id)&&id.trim()===id)
export const ref=(kind,id)=>({kind,id})
export function intent(page,params={},area='development'){
 return {area,page,params:Object.fromEntries(Object.entries(params).filter(([,v])=>safeText(v))),enabled:true,reason:null}
}
export const targetFor=(targets,id)=>targets.has(id)?{targetId:id,platformId:id,name:safeText(targets.get(id).name)||id}:null
const append=(map,key,value)=>{
 if(!map.has(key))map.set(key,new Set())
 map.get(key).add(value)
}

function taskRecords(input,workspace){
 const original=uniqueIndex(input.tasks)
 const tasks=new Map()
 for(const t of workspace.overview.tasks){
  const source=original.get(t.id)
  if(!source||!cleanIds([t.id]).length)continue
  const title=safeText(t.name)||t.id
  tasks.set(t.id,{id:t.id,title,name:title,status:safeText(taskStatus(t))||'Unspecified',
   depends:cleanIds(t.depends),caseIds:cleanIds(t.caseIds),criterionIds:cleanIds(source.criterionIds),
   featureIds:cleanIds(t.featureIds),milestone:safeText(t.milestone),platformId:safeText(source.platformId)})
 }
 return {original,tasks}
}

export const visibleRecord=(row,ctx)=>visibleInProject(row,ctx.project.id)

function workRecords(ctx){
 const {input,workspace,issues,tasks,targets}=ctx
 const source=input.content?.changePages?.items
 const index=workspaceEventIndex(workspace)
 const {events,groups}=index
 const work=new Map(),owners=new Map(),related=new Map(),phases=new Map(),eventOwners=new Map(),eventLinks=new Map()
 function associate(id,key){
  if(groups.has(id)&&events.has(key)&&safeText(key)){
   append(eventLinks,id,key)
   append(eventOwners,key,id)
  }
 }
 for(const [id,g] of groups)for(const key of cleanIds(g.events))associate(id,key)
 for(const [key,e] of events)if(e.changeId)associate(e.changeId,key)
 for(const phase of workspace.quality.scope.phaseReviews){
  if(groups.has(phase.changeId))for(const id of phase.taskIds)append(phases,phase.changeId,id)
 }
 for(const [id,g] of groups){
  if(!cleanIds([id]).length)continue
  const refs=[...(eventLinks.get(id)||[])]
  const eventIds=refs.filter(key=>eventOwners.get(key).size===1&&(!events.get(key).changeId||events.get(key).changeId===id))
  if(eventIds.length!==refs.length||cleanIds(g.events).some(key=>!events.has(key)))
   issues.push({code:'unresolved-event',refs:[ref('change',id)],reason:'Some history references are missing or ambiguous.'})
  const linked=eventIds.map(key=>events.get(key)).filter(Boolean)
  const direct=cleanIds(g.directIds,linked.flatMap(e=>list(e.affectedIds))).filter(key=>tasks.has(key))
  const explicit=cleanIds(g.taskIds,direct,[...(phases.get(id)||[])])
  const directSet=new Set(explicit)
  const scoped=cleanIds(g.scope?.tasks)
  const taskIds=explicit.length?explicit:scoped
  const members=taskIds.map(key=>tasks.get(key)).filter(Boolean)
  const missing=members.length!==taskIds.length
  if(missing)issues.push({code:'unresolved-task',refs:[ref('change',id)],reason:'Some task references are unavailable.'})
  for(const key of explicit)if(tasks.has(key))append(owners,key,id)
  for(const key of scoped)if(tasks.has(key))append(related,key,id)
  const platformIds=cleanIds(g.targetIds,g.platformIds,[g.platformId],g.scope?.targets,members.map(t=>t.platformId))
  const targetList=platformIds.map(key=>targetFor(targets,key)).filter(Boolean)
  if(platformIds.length!==targetList.length)issues.push({code:'unresolved-target',refs:[ref('change',id)],reason:'Some targets are ambiguous or missing.'})
  const dated=linked.filter(e=>validDate(e.at)).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))
  const latest=dated[0]
  const transitions=linked.filter(e=>safeText(e.toStage)||safeText(e.status))
  const latestBy=field=>dated.find(e=>safeText(e[field]))
  const inconsistent=field=>{
   const last=latestBy(field)
   const values=transitions.filter(e=>!last||!validDate(e.at)||Date.parse(e.at)===Date.parse(last.at))
   return new Set(values.map(e=>safeText(e[field])).filter(Boolean)).size>1
  }
  const conflicting=inconsistent('status')||inconsistent('toStage')
  if(conflicting)issues.push({code:'ambiguous-transition',refs:[ref('change',id)],reason:'The latest recorded transitions disagree.'})
  function stateValue(field,fallback){
   if(conflicting)return null
   const event=latestBy(field)
   if(event&&(!validDate(g.at)||Date.parse(event.at)>Date.parse(g.at)))return safeText(event[field])
   return safeText(fallback)||safeText(event?.[field])
  }
  const status=stateValue('status',g.status)
  const bucket=buckets.get(status?.trim().toLowerCase())||'other'
  const stage=stateValue('toStage',g.stage)
  const at=latest&&(!validDate(g.at)||Date.parse(latest.at)>Date.parse(g.at))?latest.at:validDate(g.at)
  work.set(id,{id,title:safeText(g.title)||id,kind:safeText(g.type)||safeText(g.kind),status,bucket,stage,eventIds,
   goal:safeText(g.goal)||safeText(g.summary),targets:targetList,taskIds:members.map(t=>t.id),
   progress:taskIds.length?statusOfTasks(members,missing):null,progressBasis:explicit.length?'direct':scoped.length?'scope':null,
   source:cleanIds(g.docs).map(key=>ref('document',key)),related:scoped.filter(key=>!directSet.has(key)&&tasks.has(key)).map(key=>ref('task',key)),
   at,conflict:!!conflicting,destination:intent('development-path',{change:id})})
 }
 const invalid=work.size!==list(source).length
 if(invalid)issues.push({code:'invalid-change',refs:[],reason:'Duplicate or invalid change IDs were excluded.'})
 const state=pending(input,'changePages')?'pending':availability(Array.isArray(source)?source:null,invalid||!!issues.length)
 return {groups,...index,work,owners,related,eventOwners,workState:state,workSummary:workSummary(work,state)}
}

export function developmentContext(input,workspace,options){
 const {project}=workspace
 // Quality tracks the tested code separately from the document snapshot.
 // Older projects may carry one revision for both.
 const testingRevision=safeText(workspace.quality.coverage.revision??project.revision)
 const snapshot={projectId:project.id,revision:project.revision,version:project.version,updatedAt:project.updatedAt,
  testingRevision,
  mode:options.mode==='demo'?'demo':options.mode==='static'?'static':'live',offline:options.offline===true}
 const ctx={project,snapshot,workspace,input,options,targets:uniqueIndex(project.targets),issues:[],...taskRecords(input,workspace)}
 if(ctx.tasks.size!==list(input.tasks).length)ctx.issues.push({code:'invalid-task',refs:[],reason:'Duplicate or invalid task IDs were excluded.'})
 return {...ctx,...workRecords(ctx)}
}
