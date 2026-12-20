import {list,rows,safeText,uniqueIndex,validDate} from './workspace-data-shared.mjs'
import {intent,ref,cleanIds,visibleRecord as visible} from './development-data-context.mjs'
import {stagePage} from './development-data-path-stages.mjs'
import {identifier,shareText} from './development-data-completion-handoff-sources.mjs'
import {check} from './development-data-planning-checks.mjs'

const kinds=new Map([
 ['decisions',['decision','decisions','proposal','approval','rejection','deferral']],
 ['activity',['request','activity','implementation','repair','update','change']],
 ['evidence',['validation','result','evidence','run','test','attempt']],
 ['notes',['note','notes','comment']]
].flatMap(([category,keys])=>keys.map(k=>[k,category])))
const actor=r=>['user','ai','system','reviewer','author','tool'].includes(safeText(r.actorKind)?.toLowerCase())?r.actorKind:null
const accepted=r=>['accepted','approved','disetujui'].includes(r.status?.toLowerCase())
const link=(change,stage)=>stagePage(stage)?intent(stagePage(stage),{change}):null

export function attemptRecords(ctx,work,ledger){
 const result=[]
 for(const [taskId,record] of ledger??[]){
  if(record.task.changeId!==work.id)continue
  for(const a of record.attempts.values()){
   if(!identifier(a.id)||!visible(a,ctx)||a.platformId&&record.task.targets.length&&
    !record.task.targets.some(t=>t.platformId===a.platformId))continue
   const event=work.eventIds.includes(a.eventId)&&visible(ctx.events.get(a.eventId),ctx)&&identifier(a.eventId)
   const destination=intent('task-detail',{change:work.id,task:taskId,attempt:a.id})
   result.push({taskId,attemptId:a.id,event:event?ref('event',event):null,
    status:shareText(a.status),at:validDate(a.at),revision:identifier(a.revision),
    summary:shareText(a.summary),reason:shareText(a.cause),current:a.id===record.current,destination,
    proofs:record.proofs.filter(p=>p.attemptId===a.id&&p.target?.revision===a.revision&&
     (!a.platformId||a.platformId===p.target?.platformId))})
  }
 }
 return result
}

export function historyRecords(ctx,work,group,documents,attempts,requirements,issues,denied){
 const {input}=ctx,change=work.id
 const items=[],known=new Map(),scope=new Set(work.taskIds)
 const docs=uniqueIndex(documents.included)
 const restricted=ctx.restrictedDocs
 const problem=(code,reason)=>{if(!issues.some(i=>i.code===code))issues.push(check(code,reason))}
 const byEvent=new Map()
 for(const a of attempts)if(a.event)byEvent.set(a.event.id,byEvent.has(a.event.id)?null:a)
 const add=(kind,row,index,owner=null)=>{
  if(!visible(row,ctx)||row.changeId!=null&&row.changeId!==change)return
  const type=shareText(row.category??row.kind??row.type)
  const category=kinds.get(type?.toLowerCase())??({decision:'decisions',attempt:'evidence',note:'notes',history:'notes'}[kind]||'activity')
  if(denied&&category==='evidence')return
  const id=identifier(row.id)
  const key=id?kind+':'+id:'local:'+kind+':'+index
  const source=cleanIds(row.docIds,[row.docId]).filter(identifier)
  if(source.some(k=>restricted.has(k))){
   problem('source','A document source is restricted or ambiguous.')
   return
  }
  const available=source.filter(k=>docs.has(k)&&!restricted.has(k))
  if(source.length!==available.length)problem('source','A referenced document is missing, restricted or ambiguous.')
  if(known.has(key)){
   const prior=known.get(key)
   prior.source=cleanIds(prior.source.map(s=>s.id),available).map(k=>ref('document',k))
   return prior
  }
  const summary=shareText(row.summary??row.text)
  const title=shareText(row.title??row.name)||summary||id
  if(!title)return
  const at=validDate(row.at)
  const stage=shareText(row.toStage??row.stage)
  const revision=identifier(row.revision)
  const target=owner??(kind==='event'?byEvent.get(id):null)??
   (row.taskId&&row.attemptId?attempts.find(a=>a.taskId===row.taskId&&a.attemptId===row.attemptId):null)
  const taskId=target?.taskId??(scope.has(row.taskId)?identifier(row.taskId):null)
  const attemptId=target?.attemptId??null
  const task=target?.destination??(taskId&&row.attemptId==null?intent('task-detail',{change,task:taskId}):null)
  const destination=task??link(change,stage)??docs.get(available[0])?.destination??null
  const related=cleanIds(row.affectedIds,row.relatedIds,[taskId]).filter(k=>scope.has(k)||docs.has(k))
   .map(k=>ref(scope.has(k)?'task':'document',k))
  const record={key,id,ref:id?ref(kind,id):null,title,category,categories:['timeline',category],changeId:change,
   label:shareText(row.status)||type||'Recorded',status:shareText(row.status),stage,actorKind:actor(row),at,revision,
   version:identifier(row.version),meta:[stage,revision].filter(Boolean).join(' · '),summary,reason:shareText(row.reason??row.rationale),
   source:available.map(k=>ref('document',k)),related,taskId,attemptId,task,destination,comparison:null,
   priorId:identifier(row.priorId),supersedes:identifier(row.supersedes),decisionKey:identifier(row.key),value:shareText(row.value)}
  items.push(record)
  known.set(key,record)
  return record
 }
 for(const id of work.eventIds){
  const event=ctx.events.get(id)
  if(identifier(id)&&visible(event,ctx))add('event',event)
 }
 if(cleanIds(group.events).some(k=>!known.has('event:'+k)))
  problem('event','Some events lack a unique, accessible owner.')
 const positions=new Set(list(group.history))
 const unassigned=new Set(list(input.content?.changePages?.unassigned))
 for(const other of ctx.groups.values())if(other!==group)for(const i of list(other.history))if(positions.has(i))unassigned.add(i)
 for(const i of positions){
  if(!Number.isInteger(i)||i<0||i>=list(input.history).length||unassigned.has(i)){
   problem('history','Some history records are unassigned or unavailable.')
   continue
  }
  const raw=input.history[i]
  const row=typeof raw==='string'?{text:raw}:raw
  if(!visible(row,ctx))continue
  if(row.eventId){
   if(known.has('event:'+row.eventId))add('event',{...row,id:row.eventId},i)
   else problem('event','A referenced event cannot be resolved.')
  }else add('history',row,i)
 }
 if(unassigned.size)problem('unassigned','Unassigned records are outside this timeline.')
 if(group.truncated||group.historyTruncated||input.content?.changePages?.truncated)
  problem('truncated','Only a partial history is available.')
 const decisions=uniqueIndex(input.decisions)
 for(const id of cleanIds(group.decisionIds,requirements.decisions.map(d=>d.id),
  [...decisions.values()].filter(r=>r.changeId===change||list(r.affectedIds).includes(change)).map(r=>r.id))){
  const row=decisions.get(id)
  if(visible(row,ctx)&&identifier(id))add('decision',row)
 }
 const notes=rows(visible(group.changeHistory,ctx)?group.changeHistory.notes??group.notes:group.notes)
 for(const [index,row] of notes.entries())add('note',row,index)
 for(const attempt of attempts){
  if(attempt.event&&known.has('event:'+attempt.event.id))continue
  const {taskId,attemptId,status,at,revision,summary,reason}=attempt
  add('attempt',{id:taskId.length+'-'+taskId+'-'+attemptId,title:taskId+' · '+attemptId,status,at,revision,summary,reason,
   taskId,stage:'Implementation'},items.length,attempt)
 }
 const invalid=new Set(),seen=new Set()
 for(const item of items)if(item.ref?.kind==='decision'&&!seen.has(item.id)){
  const chain=new Set()
  let cursor=item
  while(cursor?.supersedes&&!seen.has(cursor.id)){
   if(chain.has(cursor.id)){
    for(const id of chain)invalid.add(id)
    break
   }
   chain.add(cursor.id)
   const next=known.get('decision:'+cursor.supersedes)
   if(!next||next.decisionKey&&cursor.decisionKey&&next.decisionKey!==cursor.decisionKey){
    invalid.add(cursor.id)
    break
   }
   cursor=next
  }
  for(const id of chain)seen.add(id)
 }
 for(const id of invalid){
  known.get('decision:'+id).supersedes=null
  problem('decision-link','The replacement decision cannot be verified.')
 }
 const effective=new Map(),replaced=new Set(items.filter(accepted).map(d=>d.supersedes).filter(Boolean))
 for(const item of items){
  if(item.ref?.kind!=='decision'||!accepted(item)||!item.decisionKey||!item.value||replaced.has(item.id))continue
  const previous=effective.get(item.decisionKey)
  if(previous&&previous.value!==item.value)
   problem('decision-conflict','Recorded decisions conflict. Review their sources before determining which applies.')
  effective.set(item.decisionKey,item)
 }
 return items
}
