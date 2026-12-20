import {overview} from './overview-model.mjs'
import {milestones} from './delivery-model.mjs'
import {taskAvailable,taskStatus} from './task-state.mjs'
import {activeChange} from './change-model.mjs'
import {completedScreens} from './product-data.mjs'
import {availability,count,ids,list,page,pending,pick,reference,rows,safeHref,safeText,statusOfTasks,text,uniqueIndex,validDate} from './workspace-data-shared.mjs'

function named(item){
 const ref=reference(item)
 return {id:safeText(ref.id),name:safeText(ref.name)||safeText(ref.id)}
}
function task(item,cases){
 return {...named(item),status:safeText(taskStatus(item)),milestone:safeText(item.milestone),
  featureIds:ids(item.featureIds),depends:ids(item.depends),
  caseIds:ids(item.caseIds).filter(id=>safeText(id)&&cases.has(id))}
}

// Optional task metadata is scoped to this milestone. A conflicting entry
// prevents a single target or deadline from being presented as authoritative.
function singleRecorded(items,key){
 const values=new Set(items.map(item=>item[key]).filter(v=>v!=null&&v!==''))
 return values.size===1?safeText(values.values().next().value):null
}
function deadline(value){
 if(!validDate(value)||!/^\d{4}-\d{2}-\d{2}(?:T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?)?$/.test(value))return null
 // Date.parse accepts some impossible calendar days by rolling into next month.
 const day=value.slice(0,10)
 return new Date(day).toISOString().startsWith(day)?value:null
}

// Keep the existing Overview selector as the sole owner of release gates,
// priorities and activity ordering. Only project the saved review from the snapshot.
function summary(m,context,changes,cases){
 const {review,reviewStats,caseIds,targets,releaseChecks}=context
 // Review records every decision, including "Tidak berlaku". The domain
 // meter uses the applicable population for both the count and its status.
 const checks={...reviewStats,results:reviewStats.results.map(r=>({...r,checked:r.total-r.unchecked}))}
 const c=m.content
 const info=c.testing?.caseInfo||{}
 const caseInfo=Object.fromEntries(caseIds.map(id=>[id,Object.hasOwn(info,id)?info[id]:{}]))
 const model={...m,review,history:list(m.history),capabilities:list(m.capabilities),releases:releaseChecks,
  targets:[...targets.values()],tasks:[...context.tasks.values()],cases:[...cases.values()],
  content:{...c,testing:{...c.testing,caseInfo},changePages:{items:changes},
   health:{groups:rows(c.health?.groups).map(g=>({...g,name:text(g.name)||'Health'}))}}}
 const data=overview(model,checks)
 const sourceGroups=list(m.review?.domains).flatMap((d,i)=>text(d)?[m.review?.groups?.[i]]:[])
 const domains=data.domains.map((domain,i)=>{
  const result=checks.results[i]
  const available=Array.isArray(sourceGroups[i])
  return {...domain,checked:available?result.checked:null,total:available?domain.total:null,
   passed:available?domain.passed:null,status:!available&&!domain.count?null:domain.status}
 })
 return {...data,domains}
}

function workData(m,context,parts,changes,cases){
 const {tasks,input,targetIds}=context
 const groups=milestones([...tasks.values()])
 const ordered=groups.flatMap(g=>g.items)
 const projected=new Map(ordered.map(t=>[t.id,task(t,cases)]))
 const nextFor=items=>{
  const eligible=items.filter(t=>taskAvailable(t,tasks))
  const next=eligible.find(t=>taskStatus(t)==='In progress')||eligible[0]
  return next?projected.get(next.id):null
 }
 const ambiguous=tasks.size!==list(input.tasks).length
 const progress=statusOfTasks(ordered,ambiguous)
 const incomplete=ambiguous||ordered.some(t=>t.depends.some(id=>!tasks.has(id)))||groups.some(g=>g.orderConflict)
 const byChange=uniqueIndex(changes)
 const focus=parts.focus.map(item=>{
  const change=item.href?.startsWith('?view=Changes&')?byChange.get(item.id):null
  const mapped=change?change.scope.tasks:item.href?.startsWith('?view=Tasks&')&&tasks.has(item.id)?[item.id]:[]
  const members=mapped.map(id=>tasks.get(id)).filter(Boolean)
  return {...item,...named(item),detail:safeText(item.detail),href:safeHref(item.href),at:validDate(item.at),
   taskIds:mapped,progress:statusOfTasks(members,mapped.length!==members.length),nextTask:nextFor(members)}
 })
 const timeline=groups.filter(g=>safeText(g.name)&&g.total).map(g=>{
  const members=g.items.filter(t=>taskStatus(t)!=='Cancelled')
  const target=singleRecorded(members,'targetId')
  return {name:g.name,taskIds:members.map(t=>t.id),progress:statusOfTasks(g.items),
   targetId:targetIds.has(target)?target:null,dueAt:deadline(singleRecorded(members,'dueAt')),
   orderConflict:!!g.orderConflict,nextTask:nextFor(members)}
 })
 const activeTasks=ordered.filter(t=>taskStatus(t)==='In progress')
 const activeWork=!m.tasks||!activeTasks.length&&(ambiguous||progress.unknown)?null:activeTasks.length
 return {incomplete,activeWork,progress,focus,milestones:timeline,nextTask:nextFor(ordered),
  tasks:[...projected.values()],activeTasks:activeTasks.map(t=>projected.get(t.id))}
}

export function overviewData(m,context,features,design){
 const {input,review,reviewState,caseIds,targetIds}=context
 const c=m.content
 const sourceChanges=rows(c.changePages?.items)
 const changes=[...uniqueIndex(sourceChanges).values()].map(x=>({...x,events:ids(x.events),scope:{tasks:ids(x.scope?.tasks)}}))
 const cases=uniqueIndex(m.cases)
 const parts=summary(m,context,changes,cases)
 const {incomplete,activeWork,...work}=workData(m,context,parts,changes,cases)
 const health=c.health?.groups
 const open=rows(c.findings).filter(x=>x.state==='Open')
 const findings=Array.isArray(health)?health.flatMap(g=>g.items.filter(x=>x.level==='issue').map(x=>({
  ...named(x),name:safeText(x.message)||named(x).name,group:safeText(g.name),...pick(x,['level','code','targetId','platformId'])
 }))):open.map(f=>({...named(f),...pick(f,['targetId','severity','blocking','platformId'])}))
 const tests=c.testing?.caseInfo
 const missingResults=caseIds.some(id=>!Object.hasOwn(tests||{},id)||!text(tests[id].status))
 const ambiguousCases=cases.size!==list(input.cases).length
 const testSource=Array.isArray(m.cases)||tests?caseIds:null
 const issueSource=Array.isArray(health)||Array.isArray(c.findings)?findings:null
 const snapshot={
  features:count(context.source)==null?null:features.items.length,
  screens:count(input.screens)==null?null:design.screens.length,activeWork,
  openIssues:count(issueSource),tests:count(testSource)
 }
 const attention=parts.queue.map(x=>({...x,id:safeText(x.id),title:safeText(x.title)||safeText(x.id),
  shortTitle:safeText(x.shortTitle),action:safeText(x.action),href:safeHref(x.href)}))
 const recent=parts.recent.map(x=>({...named(x),status:safeText(x.status),at:validDate(x.at),href:safeHref(x.href)}))
 const actions=parts.actions.map(x=>({label:safeText(x.label),href:safeHref(x.href)})).filter(x=>x.label&&x.href)
 const activity=recent.length?recent:[m.events,m.history,c.memory?.timeline,m.runs,m.releases,m.incidents,c.changePages?.items].some(Array.isArray)?[]:null
 const missingDomains=parts.domains.some(x=>x.checked==null)||review.domains.length!==list(m.review?.domains).length
 const missingTargets=targetIds.size!==list(input.targets).length||list(c.environmentResults).some(x=>x.platformId&&!targetIds.has(x.platformId))
 const release=parts.release
 release.gates=release.gates.map(g=>({...g,href:safeHref(g.href),reason:safeText(g.reason)}))
 release.platforms=release.platforms.map(t=>({...t,name:safeText(t.name)||safeText(t.id)}))
 // Preserve a blocking verdict even when there are also gaps in the snapshot.
 if(release.state==='Ready for review'&&(missingTargets||incomplete||missingDomains||context.duplicates||ambiguousCases||
  ['technical','testing','environmentResults','health'].some(key=>pending(input,key))))release.state='Needs review'
 return page({
  features:features.availability.items,screens:design.availability.screens,
  tasks:availability(m.tasks,work.progress.unknown>0||incomplete),
  changes:pending(input,'changePages')?'pending':availability(c.changePages?.items,changes.length!==sourceChanges.length),
  issues:pending(input,'health')?'pending':availability(issueSource),
  tests:pending(input,'testing')?'pending':availability(testSource,missingResults||ambiguousCases),
  domains:availability(m.review?.domains,missingDomains||!!reviewState.warning),
  milestones:availability(m.tasks==null?null:work.milestones,incomplete),
  activity:pending(input,'memory')&&!activity?.length?'pending':availability(activity),
  platforms:pending(input,'technical')||pending(input,'environmentResults')?'pending':availability(m.targets,missingTargets)
 },{
  snapshot,...work,attention,domains:parts.domains,release,recent,actions,technologies:parts.technologies.map(safeText).filter(Boolean),
  changes:changes.filter(activeChange).map(x=>({...named(x),...pick(x,['status','priority','done','total']),at:validDate(x.at)})),
  verifiedFeatures:snapshot.features==null||features.items.some(f=>f.verification==null)?null:features.items.filter(f=>f.status==='Verified').length,
  completedScreens:snapshot.screens==null?null:completedScreens(m.screens),
  passedTests:tests&&!missingResults&&!ambiguousCases?caseIds.filter(id=>tests[id].status==='Lulus').length:null,
  findings
 })
}
