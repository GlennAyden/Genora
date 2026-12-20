import {rows,safeText,validDate,uniqueIndex} from './workspace-data-shared.mjs'
import {intent,ref,targetFor} from './development-data-context.mjs'
import {workIntent} from './development-data-focus.mjs'

const quality=(tab,item,platform,environment)=>intent('Quality',{tab,item,target:platform,environment},'workspace')
const uniqueOwner=owners=>owners?.size===1?[...owners][0]:null
function target(ctx,row){
 const known=targetFor(ctx.targets,row.platformId)
 if(row.platformId&&!known)return null
 const device=safeText(row.device),environment=safeText(row.environment),build=safeText(row.build),revision=safeText(row.revision)
 return known||device||environment||build||revision?{...known,device,environment,build,revision}:null
}

// Keep run history inspectable without promoting a recorded pass into proof for
// another revision, environment, device or platform.
export function evidenceData(ctx){
 const {workspace,input,snapshot}=ctx
 const evidence=uniqueIndex(workspace.quality.evidence),cases=uniqueIndex(input.cases),runs=uniqueIndex(input.runs)
 const proofs=[],activity=[]
 for(const run of workspace.quality.runs){
  const source=runs.get(run.id),test=cases.get(run.caseId)
  if(!source||!safeText(run.id)||!safeText(run.caseId))continue
  const scope=target(ctx,run)
  const ambiguous=!!run.platformId&&!scope
  const at=validDate(run.at)
  const destination=test&&!ambiguous?quality('Cases & evidence',run.caseId,run.platformId,run.environment):null
  const label=safeText(source.name)||[run.caseId,run.result].filter(Boolean).join(' · ')
  const event=ref('run',run.id)
  activity.push({event,changeId:null,at,label,target:scope,destination})
  for(const id of run.evidenceIds){
   const entry=evidence.get(id)
   if(!entry||!safeText(id)||entry.ambiguous)continue
   const matched=test&&entry.targetId===(test.targetId||test.id)&&!ambiguous&&
    ['revision','platformId','device','environment'].every(k=>(entry[k]??null)===(run[k]??null))&&
    (!test.kind||test.kind===entry.kind)
   const stale=entry.stale||!!(snapshot.testingRevision&&run.revision&&run.revision!==snapshot.testingRevision)
   const validity=stale?'stale':!matched?'mismatch':
    !snapshot.testingRevision||!run.revision||!at||!entry.at||run.issues.length||entry.status!=='Valid'?'unverified':'current'
   proofs.push({ref:ref('evidence',id),runId:run.id,caseId:run.caseId,attemptId:safeText(source.attemptId),
    target:scope,at,result:run.result,validity,reason:validity==='current'?null:'Check the recorded scope, revision and evidence.'})
  }
 }
 return {proofs,activity}
}

export function activityData(ctx,history){
 const result=new Map()
 for(const row of history)result.set(row.event.id,row)
 for(const [id,event] of ctx.events){
  if(!safeText(id))continue
  const changeId=uniqueOwner(ctx.eventOwners.get(id))
  const label=safeText(event.name)||safeText(event.reason)||id
  result.set('event:'+id,{event:ref('event',id),label,changeId,at:validDate(event.at),target:target(ctx,event),
   destination:changeId?intent('change-history',{change:changeId}):null})
 }
 const known=new Set([...result.values()].map(x=>x.event.id))
 for(const row of ctx.workspace.overview.recent){
  if(!row.id||known.has(row.id)||ctx.hiddenEvents.has(row.id)||!safeText(row.name))continue
  const change=ctx.work.get(row.id)
  result.set('recent:'+row.id,{event:ref(change?'change':'record',row.id),changeId:change?.id??null,
   at:validDate(row.at),label:row.name,target:null,destination:change?intent('change-history',{change:change.id}):null})
 }
 return [...result.values()].sort((a,b)=>(b.at?Date.parse(b.at):-Infinity)-(a.at?Date.parse(a.at):-Infinity)||
  a.event.id.localeCompare(b.event.id))
}

export function attentionData(ctx){
 const {workspace,input,work,tasks}=ctx,queue=new Map()
 const criteria=uniqueIndex(input.criteria),findings=uniqueIndex(workspace.quality.findings)
 const add=(kind,id,row)=>{
  if(!safeText(id)||!row.title||!row.reason)return
  const key=JSON.stringify([kind,id,row.changeId,row.reason,row.target?.platformId,row.target?.device,row.target?.environment])
  if(!queue.has(key))queue.set(key,{id:key,ref:ref(kind,id),...row})
 }
 for(const a of rows(input.content?.development?.attention)){
  const item=work.get(a.changeId)
  const valid=item&&(a.kind==='change'&&item.id===a.id||a.kind==='criterion'&&criteria.has(a.id)&&
   item.taskIds.some(id=>tasks.get(id).criterionIds.includes(a.id)))
  if(!valid||a.platformId&&!ctx.targets.has(a.platformId)){
   ctx.issues.push({code:'unresolved-attention',refs:[],reason:'An attention item has no confirmed target.'})
   continue
  }
  add(a.kind,a.id,{title:safeText(a.title)||item.title,changeId:item.id,priority:safeText(a.priority),target:target(ctx,a),
   reason:safeText(a.reason),impact:safeText(a.impact),destination:a.kind==='change'?workIntent(item):
    intent('final-validation',{change:item.id})})
 }
 const described=new Set([...queue.values()].filter(a=>a.ref.kind==='change').map(a=>a.changeId))
 for(const item of work.values()){
  if(item.bucket!=='blocked'||described.has(item.id))continue
  const source=ctx.groups.get(item.id)
  add('change',item.id,{title:item.title,changeId:item.id,reason:source.decisionRequired?'Decision needed':'Blocked',
   priority:safeText(source.priority),target:item.targets.length===1?item.targets[0]:null,impact:safeText(source.blockReason),destination:workIntent(item)})
 }
 for(const a of workspace.overview.attention){
  const task=a.domain==='Delivery'?tasks.get(a.id):null
  const finding=a.domain==='Validation'?findings.get(a.id):null
  const owner=task?uniqueOwner(ctx.owners.get(task.id)):null
  const destination=task?intent('task-detail',{task:task.id,change:owner}):
   a.domain==='Experience'?intent('Design',{},'workspace'):
   a.domain==='Operations'?intent('Operations',{},'workspace'):
   a.domain==='Engineering'?intent('Architecture',{},'workspace'):
   a.domain==='Product'?intent('Product',{},'workspace'):
   quality(a.domain==='Validation'?'Validation':'Health')
  add(task?'task':finding?'finding':'review',a.id,{title:safeText(a.title),reason:safeText(a.action),priority:safeText(a.priority),
   impact:safeText(finding?.reason),target:target(ctx,finding||task||{}),changeId:owner,destination})
 }
 return [...queue.values()]
}

export function dependencyData(ctx,focus){
 const result=[]
 const group=ctx.groups.get(focus?.changeId)
 const endpoints=uniqueIndex(ctx.workspace.architecture.endpoints)
 for(const dep of rows(group?.dependencies)){
  if(dep.kind!=='endpoint'||!endpoints.has(dep.id)||endpoints.get(dep.id).ambiguous||!safeText(dep.id))continue
  result.push({changeId:group.id,ref:ref('endpoint',dep.id),title:safeText(endpoints.get(dep.id).name)||dep.id,
   reason:safeText(dep.reason),destination:intent('Architecture',{tab:'Full-stack',item:dep.id},'workspace')})
 }
 const task=ctx.tasks.get(focus?.taskId)
 for(const id of task?.depends||[]){
  const prior=ctx.tasks.get(id)
  if(prior?.status==='Done')continue
  result.push({changeId:focus.changeId,ref:ref('task',id),title:prior?.title||id,reason:prior?.status||'Unresolved prerequisite',
   destination:prior?intent('task-detail',{task:id,change:group&&ctx.work.get(group.id).taskIds.includes(id)?group.id:null}):null})
 }
 return result
}
