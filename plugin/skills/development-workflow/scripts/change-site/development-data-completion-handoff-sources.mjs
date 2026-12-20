import {list,rows,safeText,uniqueIndex} from './workspace-data-shared.mjs'
import {cleanIds,ref,intent,targetFor} from './development-data-context.mjs'
import {sharedRequest} from './development-data-request-source.mjs'
import {planText,check} from './development-data-planning-checks.mjs'

// Only short structured references are eligible for the cross-tool draft.
// Knowledge reader access alone is never an export permission.
const restricted=/(?:\b(?:secret|password|api[_ -]?key|token|authorization|cookie)\s*[:=]|\bBearer\s|-----BEGIN |(?:ghp_|github_pat_|sk-)[a-z0-9_-]{10,}|[?&]\w+=|@|:\/\/)/i
export const shareText=value=>planText(value)&&!restricted.test(value)?value:null
export const identifier=id=>shareText(id)&&/^[\w.-]{1,160}$/.test(id)&&id!=='.'&&id!=='..'?id:null
export const publicRow=(r,ctx)=>!!r&&sharedRequest(r,ctx.project.id)
export function handoffDocuments(ctx,work){
 const {knowledge}=ctx.workspace
 const raw=uniqueIndex(ctx.input.docs),meta=uniqueIndex(ctx.input.content?.documents)
 const catalog=uniqueIndex(knowledge.documents),references=uniqueIndex(knowledge.handoff.references)
 const blocked=new Set([...knowledge.handoff.conflictIds,...knowledge.handoff.duplicateIds])
 const excluded=new Set(knowledge.handoff.unavailableIds)
 const listed=new Set()
 for(const id of list(ctx.groups.get(work.id)?.docs)){
  if(listed.has(id))blocked.add(id)
  listed.add(id)
 }
 const included=[],unavailable=[],conflicts=[]
 let sensitive=false
 for(const {id} of work.source){
  const doc=catalog.get(id),source=raw.get(id),metadata=meta.get(id)
  if(!identifier(id)||source&&!publicRow(source,ctx)||metadata&&!publicRow(metadata,ctx)||doc?.external||
   doc?.changeId&&doc.changeId!==work.id){
   sensitive=true
   continue
  }
  if(blocked.has(id)||doc?.ambiguous){
   sensitive=true
   if(!conflicts.length)conflicts.push(check('reference-conflict','Resolve conflicting references before sharing.'))
   continue
  }
  if(excluded.has(id)){sensitive=true;continue}
  if(!doc||references.get(id)?.kind!=='documents'){
   unavailable.push(ref('document',id))
   continue
  }
  if(!shareText(doc.title)||[source,metadata].some(r=>r&&[r.title,r.name,r.label,r.url].some(t=>t!=null&&!shareText(t)))){
   sensitive=true
   continue
  }
  included.push({...ref('document',id),title:doc.title,revision:identifier(doc.revision),
   destination:intent('Knowledge',{tab:'Reader',item:id},'workspace')})
 }
 return {included,unavailable,conflicts,omitted:sensitive?null:unavailable.length}
}

export function handoffReleases(ctx,work,group){
 const {releases}=ctx.workspace
 const declared=new Set(cleanIds(group.scope?.releases,group.releaseIds,group.directIds))
 const known=uniqueIndex(ctx.input.releases),decisions=uniqueIndex(ctx.input.decisions)
 const linked=new Set(work.taskIds.filter(id=>ctx.owners.get(id)?.size===1))
 const approvals=rows(releases.decisions)
 const result=[]
 for(const row of releases.items){
  const record=known.get(row.id)
  if(!identifier(row.id)||!publicRow(record,ctx)||record.changeId!=null&&record.changeId!==work.id)continue
  const direct=record.changeId===work.id||declared.has(row.id)||row.changeIds.includes(work.id)
  const byTask=row.taskIds.some(id=>linked.has(id))
  const matches=approvals.filter(d=>d.releaseIds.includes(row.id)&&d.affectedIds.includes(work.id)&&publicRow(decisions.get(d.id),ctx))
  if(!direct&&!byTask&&!matches.length)continue
  const target=targetFor(ctx.targets,row.platformId)
  const approved=matches.find(d=>d.id===record.approvalDecisionId&&['accepted','approved'].includes(d.status?.toLowerCase())&&
   decisions.get(d.id).revision===row.revision&&row.revision&&identifier(d.id))
  const limitations=row.verified&&target?[]:[check('distribution',shareText(row.reason)||'Distribution is unverified.')]
  result.push({ref:ref('release',row.id),version:shareText(row.version),target,revision:identifier(row.revision),
   readiness:safeText(row.level),status:safeText(row.status),approval:approved?ref('decision',approved.id):null,limitations,
   destination:intent('Releases',{tab:'Versions',section:'Summary',item:row.id,target:target?.platformId},'workspace')})
 }
 return result
}

export function closureFor(ctx,work,group,validation,implementation){
 const record=group.closure
 const valid=publicRow(record,ctx)&&(!record.changeId||record.changeId===work.id)&&
  !!ctx.snapshot.revision&&record.revision===ctx.snapshot.revision
 const policy=valid?record.policy:null
 const blockers=[]
 const remaining=implementation.execution.filter(t=>!['Done','Cancelled'].includes(t.status)).map(t=>ref('task',t.taskId))
 const id=valid&&identifier(record.decisionId)
 const decisions=uniqueIndex(ctx.input.decisions)
 const raw=decisions.get(id)
 const approved=publicRow(raw,ctx)&&raw.revision===record.revision&&
  (raw.changeId===work.id||list(raw.affectedIds).includes(work.id))&&
  ['accepted','approved'].includes(safeText(raw.status)?.toLowerCase())&&
  !ctx.workspace.knowledge.handoff.conflictIds.includes(id)
 const decision=approved?ref('decision',id):null
 const deferred=valid?rows(record.deferred).flatMap(row=>{
  const event=decisions.get(row.decisionId),reason=shareText(row.reason)
  if(!publicRow(row,ctx)||!publicRow(event,ctx)||!reason||!identifier(event.id)||
   !identifier(row.criterionId)||!validation.summary.openIds.includes(row.criterionId)||
   event.revision!==record.revision||!list(event.affectedIds).includes(row.criterionId)||
   !['approved','accepted'].includes(safeText(event.status)?.toLowerCase()))return []
  return [{criterionId:row.criterionId,reason,decision:ref('decision',event.id)}]
 }):[]
 const done=work.bucket==='completed'
 const archived=work.bucket==='cancelled'||['archived','rejected'].includes(work.status?.toLowerCase())
 const {summary,goalOutcome}=validation
 const incomplete=summary.partial||!summary.applicable||summary.open||goalOutcome?.status!=='ready'
 if(incomplete)blockers.push(check('goal','Confirm all applicable criteria and the current goal review.',
  summary.openIds.map(key=>ref('criterion',key)),intent('final-validation',{change:work.id})))
 if(remaining.length||!work.progress?.total||work.progress.unknown||work.progress.percent!==100)
  blockers.push(check('progress','The delivery record does not establish complete task coverage.',remaining))
 if(!policy||typeof policy.requiresDecision!=='boolean')
  blockers.push(check('policy','No current closure policy is recorded.'))
 else if(policy.requiresDecision&&!decision)
  blockers.push(check('approval','The closure decision is missing, ambiguous or out of date.'))
 if(archived)blockers.push(check('archived','This record is archived.'))
 if(record&&!valid)blockers.push(check('revision','Review the closure record against this revision.'))
 const eligibility=archived||goalOutcome?.status==='blocked'?'blocked':
  !blockers.length?'ready':blockers.every(b=>b.code==='policy')?'unknown':'review'
 const event=valid&&work.eventIds.includes(record.eventId)&&ctx.events.get(record.eventId)
 const source=publicRow(event,ctx)&&identifier(event.id)&&event.revision===record.revision?ref('event',event.id):decision
 return {eligibility,recordedStatus:work.status,source,blockers,remaining,decision,deferred,archived,
  conflict:done&&!!blockers.length,completed:done,canConfirm:false}
}

export function continuation(ctx,work,group,register,closure){
 if(closure.archived)return null
 const meta=register.meta.find(r=>r.changeId===work.id)
 const source=group.followUp
 if(meta?.followUp)return {existing:ref('change',work.id),candidate:null,reason:'Continue the same recorded development.',
  destination:work.destination}
 if(source&&typeof source==='object'&&publicRow(source,ctx)){
  const existing=ctx.work.get(source.changeId)
  if(source.confirmed===true&&existing&&!existing.conflict&&publicRow(ctx.groups.get(existing.id),ctx))
   return {existing:ref('change',existing.id),candidate:null,reason:shareText(source.reason),destination:existing.destination}
  if(identifier(source.requestId))return {existing:null,candidate:ref('request',source.requestId),
   reason:shareText(source.reason),destination:intent('new-development')}
 }
 return null
}
