import {cleanIds,ref} from './development-data-context.mjs'
import {rows,safeText,uniqueIndex} from './workspace-data-shared.mjs'
import {check,planText} from './development-data-planning-checks.mjs'

const same=(a,b)=>a.length===b.size&&a.every(id=>b.has(id))
const resolved=status=>['ready','not applicable'].includes(status)

// D03 owns membership. A milestone and a recorded phase review are different
// records, joined by scope and active members instead of just a display name.
export function implementationPhases(ctx,work,road,batch,denied){
 const groups=road.groups.filter(g=>g.kind==='milestone')
 const tasks=uniqueIndex(road.tasks)
 const raw=rows(ctx.input.content?.phaseReviews)
 const reviews=ctx.workspace.quality.scope.phaseReviews
 let prior=null
 return groups.map((group,index)=>{
  const active=group.taskIds.map(id=>tasks.get(id)).filter(t=>t.status!=='Cancelled')
  const ids=active.map(t=>t.id),scope=new Set(ids)
  const names=new Set([group.id,group.name,...active.map(t=>t.milestone)].filter(Boolean))
  const hits=denied?[]:reviews.filter((r,i)=>{
   const source=raw[i]
   return source&&!source.private&&source.shared!==false&&r.changeId===work.id&&names.has(r.milestone)&&
    (source.revision==null||source.revision===ctx.snapshot.testingRevision)&&same(r.taskIds,scope)
  })
  const report=hits.length===1?hits[0]:null
  const checks=rows(report?.checks).map(c=>({code:safeText(c.code),status:safeText(c.status),
   reason:planText(c.message)||planText(c.reason),refs:cleanIds(c.ids).map(id=>ref('record',id))}))
  if(!report)checks.push(check('phase-review','No unique review matches this phase and revision.'))
  if(prior)checks.push(check('prior-phase','Review the preceding phase before continuing.',[ref('milestone',prior)]))
  if(group.orderConflict||active.some(t=>t.status!=='Done'))
   checks.push(check('phase-tasks','This milestone has unfinished tasks or conflicting dependencies.'))
  const current=batch.filter(b=>b.current&&b.taskIds.some(id=>scope.has(id)))
  const covered=new Set(current.flatMap(b=>b.taskIds))
  if(current.some(b=>b.status!=='ready')||batch.some(b=>b.taskIds.some(id=>scope.has(id)&&!covered.has(id)))||
   report?.status==='ready'&&ids.some(id=>!covered.has(id)))
   checks.push(check('phase-batch','Inspect the latest batch and rerun the full affected scope.'))
  const results=ctx.workspace.quality.results
  const required=new Set(cleanIds(report?.caseIds,active.flatMap(t=>t.caseIds)))
  if(results.some(r=>required.has(r.caseId)&&r.required&&(r.result!=='passed'||r.missingRun||r.missingPlatform||
   r.conflictIds?.length||r.issues?.length||r.revision!==ctx.snapshot.testingRevision)))
   checks.push(check('phase-target','A required target has no current passing result.'))
  if(report?.status==='ready'&&!['validation-batch','phase-integration'].every(code=>checks.some(c=>c.code===code&&c.status==='ready')))
   checks.push(check('phase-proof','Confirm the phase integration and validation batch.'))
  const blocked=report?.status==='blocked'||checks.some(c=>c.status==='blocked')||current.some(b=>b.status==='blocked')
  const ready=report?.status==='ready'&&ids.length>0&&checks.every(c=>resolved(c.status))
  const status=blocked?'blocked':ready?'ready':'review'
  if(!ready)prior??=group.id
  const following=groups[index+1]
  const availableTaskIds=ready&&report.next?.status==='ready'&&following&&
   (!report.next.milestone||[following.id,following.name,tasks.get(following.taskIds[0])?.milestone].includes(report.next.milestone))?
   report.next.availableTaskIds.filter(id=>following.taskIds.includes(id)&&tasks.get(id)?.available):[]
  const next=!ready?'review':availableTaskIds.length?'ready':!following&&report.next?.status==='final'?'final':
   report.next?.status==='blocked'||following?'blocked':'review'
  const reason=checks.find(c=>!resolved(c.status))?.reason??planText(report?.next?.reason)
  return {id:group.id,milestone:group.name,taskIds:ids,status,checks,next,availableTaskIds,reason}
 })
}
