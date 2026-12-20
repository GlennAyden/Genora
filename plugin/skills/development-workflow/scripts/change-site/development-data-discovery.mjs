import {availability,rows,safeText} from './workspace-data-shared.mjs'
import {intent,ref} from './development-data-context.mjs'
import {refs} from './development-data-path-stages.mjs'
import {sharedRequest} from './development-data-request-source.mjs'
import {changeSources,discoveryRecords,operationContext,requestRecord,shareable} from './development-data-discovery-sources.mjs'
import {discoveryEvidence,lines,openQuestions} from './development-data-discovery-review.mjs'
import {demoDiscovery} from './development-data-discovery-demo.mjs'

const back=intent('all-developments')
function blank(ctx,state,reason,returnTo=back){
 return {state,reason,revision:ctx.snapshot.revision,canPreview:false,canExecute:false,
  title:null,kind:null,badge:null,contextLabel:null,work:null,draft:null,request:null,active:null,
  interpretation:null,scope:null,evidence:null,reproduction:null,decisions:[],questions:[],matches:[],
  preview:null,previewReason:null,related:[],sources:[],next:null,issues:[],
  availability:{request:state,interpretation:state,scope:state,questions:state,evidence:state},
  actions:{back:returnTo,path:null,task:null,evidence:null,source:null,history:null,handoff:null,roadmap:null,requirements:null}}
}

function scopeFor(raw,draft,work,path,limits,corrected,operations){
 const s=raw.scope||{}
 const explicit=lines(s.included),excluded=lines(s.excluded)
 const targets=draft?.targets.length?draft.targets:work?.targets??[]
 return {included:corrected?draft.scope:explicit.length?explicit:draft?.scope??(work?path.scope.included:[]),
  excluded:corrected?draft.excluded:excluded.length?excluded:draft?.excluded??(work?path.scope.excluded:[]),
  summary:corrected?null:shareable(s.summary),deferred:lines(s.deferred),limits,targets,
  permission:operations?'Review only':shareable(s.permission)}
}

function activeWork(ctx,work,path){
 if(!work)return null
 const id=path.review?.taskId??ctx.groups.get(work.id)?.activeTaskId
 const task=work.progressBasis==='direct'&&work.taskIds.includes(id)?ctx.tasks.get(id):null
 return {stage:work.stage,taskId:task?.id??null,attemptId:task?path.review?.attemptId??null:null,progress:work.progress}
}

function disclosure(group,record,demo,raw,source){
 const approved=raw.quoteAllowed===true||record?.quoteAllowed===true||group?.quoteAllowed===true
 if(raw.quoteAllowed===false||group?.quoteAllowed===false||record?.quoteAllowed===false)return null
 if(demo)return shareable(source?.request.summary)||shareable(raw.original)
 // A curated excerpt is distinct from a proposal summary or a generated title.
 return shareable(record?.requestExcerpt??group?.requestExcerpt)||
  (approved?shareable(raw.original??raw.request?.original??record?.original):null)
}

export function discoveryData(ctx,requests,path,proofs){
 const {options}=ctx
 const viaOperation=options.originKind!=null||options.originId!=null
 const supplied=options.requestId!==undefined
 if(viaOperation&&(options.change!=null||supplied||requests.demo))
  return blank(ctx,'partial','Choose either a verified Operations source or a request.')
 const operation=viaOperation?operationContext(ctx,requests):null
 if(viaOperation&&!operation)return blank(ctx,'unavailable','The Operations source is unavailable.',intent('Operations',{},'workspace'))
 const source=operation?.request??(supplied?requests:null)
 const decision=source?.decision
 if(source&&(!source.request||source.origin.missing||['withdrawn','conflict'].includes(decision.state)))
  return blank(ctx,source.sourceState==='pending'?'pending':'partial',decision.reason||'The request is unavailable.',source.actions.back)
 const proposed=source?.draft
 const matched=source?.matches.find(m=>m.confirmed)?.workId
 const selected=decision?.state==='follow-up'?matched:null
 const change=options.change??selected
 if(source&&change!=null&&selected!==change)
  return blank(ctx,'partial','The supplied request and development do not match.')
 if(!operation&&source?.origin.area==='Operations'&&change!=null)
  return blank(ctx,'partial','Review an Operations request without attaching a development.',source.origin.returnTo)
 const work=ctx.work.get(change)??null
 if(change!=null&&(!work||work.conflict||!sharedRequest(ctx.groups.get(change),ctx.project.id)))
  return blank(ctx,ctx.workState==='pending'?'pending':'unavailable','The selected development is unavailable or ambiguous.')
 if(!work&&!source&&!operation)
  return blank(ctx,ctx.workState==='pending'||requests.sourceState==='pending'?'pending':'empty','Choose a development or request to inspect.')
 if(work&&path.work?.id!==work.id)return blank(ctx,'partial',path.reason||'The development context has changed.')

 const group=ctx.groups.get(change),draft=proposed??null
 const recorded=source&&!requests.demo?requestRecord(ctx,source.request.id):null
 const raw=requests.demo?demoDiscovery(work,source,path):recorded?.discovery??group?.discovery??{}
 if(raw.revision!=null&&raw.revision!==ctx.snapshot.revision||!sharedRequest(raw,ctx.project.id))
  return blank(ctx,'partial','This discovery record is unavailable for the current revision.')
 const origin=operation?{...operation.scope,related:source?.origin.related??[],
  target:source?.origin.target??operation.scope.target,returnTo:source?.origin.returnTo??operation.scope.returnTo}:source?.origin
 const operations=origin?.area==='Operations'
 const issues=[]
 if(operation?.ambiguous)issues.push({code:'source-ambiguity',reason:'No single matching request can be confirmed.',refs:[]})
 const sources=changeSources(ctx,work,group,origin,issues)
 const originRef=origin?.ref??refs([raw.origin])[0]??(sources[0]?ref(sources[0].kind,sources[0].id):null)
 const returnTo=operations?origin.returnTo:work?work.destination:origin?.returnTo??back
 const targets=origin?.target??null
 const request={id:source?.request.id??safeText(raw.request?.id),area:origin?.area??null,origin:originRef,
  original:disclosure(group,recorded,requests.demo,raw,source),
  summary:shareable(source?.request.summary??raw.request?.summary??group?.summary),
  label:shareable(source?.request.label)||shareable(operation?.source.name)||null,related:origin?.related??[],
  target:targets,returnTo}
 const {decisions,limits}=discoveryRecords(ctx,work,path,raw,issues)
 const corrected=decision?.corrected===true
 const scope=scopeFor(raw,draft,work,path,limits,corrected,operations)
 const value=raw.interpretation||{}
 const interpretation={summary:shareable(value.summary)||shareable(draft?.reasons[0]),
  problem:shareable(value.problem),current:shareable(value.current),
  goal:shareable(value.goal??draft?.goal??group?.goal),reason:shareable(value.reason??draft?.reasons[0]),
  audience:refs(value.audience),assumptions:lines(value.assumptions??draft?.assumptions),
  source:refs([value.source])[0]??null}
 const questions=openQuestions(raw,source,decisions,issues)
 const active=activeWork(ctx,work,path)
 const actionSource=operations?returnTo:sources.find(r=>r.destination)?.destination??null
 const hasDraft=!!draft&&!!request.id&&!operations&&decision.state!=='discussion'
 const pathIntent=work?work.destination:source?.actions.path??null
 const requirements=work?intent('requirements',{change}):hasDraft&&pathIntent?intent('requirements'):null
 const continuation=path.related.next
 const resume=active?.taskId&&path.currentStage==='implementation'&&continuation?.page==='implementation'&&
  continuation.params.task===active.taskId&&continuation.params.change===work.id
 const actions={back:returnTo,path:pathIntent,task:resume?continuation:work?path.review?.task??null:null,
  source:actionSource,evidence:operations?returnTo:work?path.review?.evidence??null:null,
  history:work?path.related.history:null,handoff:work?intent('completion-handoff',{change}):null,
  roadmap:work?path.related.roadmap:null,requirements}
 const {evidence,reproduction,access}=discoveryEvidence(ctx,raw,origin,proofs,actions.evidence,issues)
 if(access==='denied')actions.evidence=null
 const related=refs([...(work?path.related.items:[]),...request.related,...rows(raw.related)])
 const canPreview=requests.demo&&!requests.readOnly&&!requests.offline&&!issues.length&&
  questions.some(q=>q.id&&['open','deferred'].includes(q.state.toLowerCase()))
 const title=work?.title??draft?.title??request.label
 const generic=operations?['Operations',returnTo.params.tab,request.target?.name||title].filter(Boolean).join(' / '):null
 const contextLabel=shareable(raw.contextLabel)||generic||scope.targets.map(t=>t.name).join(' + ')||null
 const referenceOnly=!!operation&&!source
 const state=issues.length||referenceOnly||!request.original&&!request.summary?'partial':'ready'
 return {work,draft,request,interpretation,scope,questions,active,evidence,reproduction,decisions,sources,related,actions,
  title,kind:work?.kind??draft?.kind??source?.request.intent??null,contextLabel,
  badge:shareable(raw.badge)||(referenceOnly?'Source only':corrected?'Revised draft':work?'Recorded work':'Draft'),
  matches:source?.matches??[],next:operations?returnTo:requirements,revision:ctx.snapshot.revision,
  preview:null,previewReason:null,canPreview,canExecute:false,issues,state,
  reason:issues[0]?.reason??(referenceOnly?'No explicit request is attached. Only the Operations source is available.':null),
  availability:{request:request.original?'ready':request.summary?'partial':'unavailable',questions:availability(questions),
   scope:availability([...scope.included,...scope.excluded,...scope.deferred,...limits]),evidence:access,
   interpretation:availability(interpretation.summary||interpretation.problem||interpretation.goal),
   decisions:availability(decisions),sources:availability(sources),reproduction:availability(reproduction)}}
}
