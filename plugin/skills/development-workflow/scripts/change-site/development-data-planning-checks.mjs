import {rows,list,safeText,uniqueIndex} from './workspace-data-shared.mjs'
import {cleanIds,ref} from './development-data-context.mjs'
import {shareable} from './development-data-discovery-sources.mjs'

export const check=(code,reason,refs=[],action=null)=>({code,reason,refs,action,status:'review'})
export function planText(value){
 const text=shareable(value)
 return text&&!/(?:^|\s)(?:sudo|curl|powershell|cmd\.exe|psql|mysql|kubectl|ssh|npm run|git push|drop\s+(?:table|schema|database))\b|[\r\n`]/i.test(text)?text:null
}
const rawId=value=>safeText(value)&&/^[\w.-]{1,160}$/.test(value)?value:null
const linkedSource=value=>{
 const path=shareable(value)?.replaceAll('\\','/')
 if(!path||path.length>1153||/(?:^|\/)(?:\.\.|\.env[^/]*|\.git|secrets?|credentials?)(?:\/|$)/i.test(path)||
  !/^[\w.-]+(?:\/[\w.-]+)*\.[a-z0-9]{1,12}(?:#[\w$]{1,128})?$/i.test(path))return null
 return ref('code',path)
}

// Read the replacement declaration only. File inspection and the outcome of
// removing a source belong to the CLI, never to the browser projection.
export function plannedReplacements(ctx,assignments,checks){
 const records=[],cases=uniqueIndex(ctx.input.cases)
 for(const t of assignments){
  const raw=ctx.original.get(t.taskId)?.replacements
  for(const row of rows(Array.isArray(raw)?raw:[raw])){
   if(row.private||row.shared===false||!('disposition' in row||row.from||row.to))continue
   const before=linkedSource(row.from),after=linkedSource(row.to)
   const decision=['remove','retain'].includes(row.disposition)?row.disposition:null
   const reason=planText(row.reason)
   const caseIds=cleanIds(row.caseIds).filter(id=>cases.has(id)&&!cases.get(id).private&&cases.get(id).shared!==false&&
    (!t.criterionIds.length||list(cases.get(id).criterionIds).some(k=>t.criterionIds.includes(k))))
   const refs=[ref('task',t.taskId)]
   if(!Array.isArray(raw)||!before||!after||before.id===after.id||!decision||decision==='retain'&&!reason)
    checks.push(check('replacement','Review the replacement sources, disposition and compatibility reason.',refs))
   if(!caseIds.length||caseIds.length!==list(row.caseIds).length)
    checks.push(check('replacement-tests','Link regression or compatibility tests to the replacement.',refs))
   records.push({taskId:t.taskId,before,after,decision,reason,caseIds})
  }
 }
 return records
}

function matchingReport(ctx,group,record,work,assignments,checks){
 const report=record.readiness??group.planningReadiness
 if(!report||report.private||report.shared===false)return null
 const revision=report.sourceRevision??report.revision
 const changeIds=cleanIds(report.changeIds,[report.changeId])
 const active=assignments.filter(a=>a.status!=='Cancelled').map(a=>a.taskId)
 const declared=Array.isArray(report.taskIds)?report.taskIds:rows(report.roadmap).map(t=>t.id)
 const members=new Set(declared)
 if(!ctx.snapshot.revision||revision!==ctx.snapshot.revision||changeIds.length!==1||changeIds[0]!==work.id||
  report.projectId!=null&&report.projectId!==ctx.project.id||report.planRevision!=null&&report.planRevision!==record.revision||
  declared.length!==active.length||members.size!==active.length||active.some(id=>!members.has(id))){
  checks.push(check('readiness-scope','The readiness report does not match this revision and active task scope.'))
  return null
 }
 return report
}

export function readinessFor(ctx,work,group,record,assignments,streams,criteria,checks,approval){
 const exported=matchingReport(ctx,group,record,work,assignments,checks)
 const active=assignments.filter(a=>a.status!=='Cancelled')
 const substantial=group.scale==='substantial'
 const expected=active.map(t=>t.taskId)
 const sequence=record.sequence
 if(sequence){
  const cancelled=new Set(assignments.filter(t=>t.status==='Cancelled').map(t=>t.taskId))
  const matches=ids=>{
   if(!Array.isArray(ids))return false
   const order=ids.filter(id=>!cancelled.has(id))
   return order.length===expected.length&&expected.every((id,i)=>id===order[i])
  }
  if(!matches(sequence.body)||!matches(sequence.mermaid)||sequence.partial)
   checks.push(check('plan-mapping','Review the active task order in the written plan, opening diagram and Delivery.'))
 }
 const covered=new Set(),members=new Set(expected)
 const byCriterion=uniqueIndex(criteria),requirements=uniqueIndex(ctx.input.requirements)
 for(const a of active){
  const task=ref('task',a.taskId)
  for(const id of a.criterionIds)covered.add(id)
  const owners=cleanIds(ctx.original.get(a.taskId)?.featureIds)
  if(a.criterionIds.some(id=>{
   const criterion=byCriterion.get(id)
   const owner=requirements.get(criterion?.requirementId)?.featureId
   return !criterion||owner&&(substantial||owners.length>0)&&!owners.includes(owner)
  }))checks.push(check('criterion-owner','Review the task and feature linked to this criterion.',[task]))
  if(a.blockedReason)checks.push(check('dependency',a.blockedReason,[task],a.destination))
  if(a.incompleteSteps||substantial&&!a.stepNames.length)checks.push(check('task-steps','A task needs complete, shareable steps.',[task]))
  if(substantial&&!a.criterionIds.length)checks.push(check('task-criteria','Link this task to its acceptance criteria.',[task]))
 }
 for(const c of criteria)if(!covered.has(c.id)&&!c.taskIds.some(id=>members.has(id)))
  checks.push(check('criteria-mapping','An acceptance criterion has no active task.',[ref('criterion',c.id)]))
 if(substantial&&!approval)checks.push(check('scope-decision','No approved scope decision is linked.'))
 if(substantial&&!sequence&&!exported)checks.push(check('plan-mapping','The written and diagram order has not been verified.'))
 const migration=streams.find(s=>s.kind==='migration')
 const recovery=streams.find(s=>s.kind==='recovery')
 if(migration?.applies===true&&(!recovery||recovery.applies==null||!recovery.reason))
  checks.push(check('migration-recovery','Record the recovery steps or explain why recovery does not apply.'))
 if(!exported&&!checks.length)return null
 const official=rows(exported?.checks).filter(r=>!r.private&&r.shared!==false).map(r=>({code:rawId(r.code)||'structure',reason:planText(r.message)||'Review the recorded check.',
  status:safeText(r.status)||'unknown',refs:cleanIds(r.ids).map(id=>ref('record',id)),action:null}))
 const all=[...official,...checks]
 const outstanding=cleanIds(list(exported?.outstanding).map(rawId),all.filter(r=>!['ready','not applicable'].includes(r.status)).map(r=>r.code))
 const status=exported?.status==='blocked'||official.some(c=>c.status==='blocked')?'blocked':
  outstanding.length||exported?.status==='review'?'review':
  exported?.status==='ready'&&official.length&&official.length===list(exported.checks).length?'ready':'unknown'
 const authorization=record.authorization
 const event=ctx.events.get(authorization?.eventId)
 const approved=ctx.snapshot.revision&&authorization?.changeId===work.id&&authorization?.revision===ctx.snapshot.revision&&
  authorization?.state==='approved'&&authorization?.projectId===ctx.project.id&&rawId(authorization?.eventId)&&
  work.eventIds.includes(authorization.eventId)&&event?.authorized===true&&!event.private&&event.shared!==false&&
  (event.revision==null||event.revision===ctx.snapshot.revision)
 return {status,checks:all,outstanding,authorization:approved?ref('event',authorization.eventId):null,
  source:exported?'report':'partial',rendered:null}
}
