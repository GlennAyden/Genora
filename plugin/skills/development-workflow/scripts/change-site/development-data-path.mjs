import {rows,safeText,uniqueIndex} from './workspace-data-shared.mjs'
import {cleanIds,intent,ref} from './development-data-context.mjs'
import {peek} from './development-data-focus.mjs'
import {dependencyData} from './development-data-signals.mjs'
import {demoPath} from './development-data-path-demo.mjs'
import {stageRows,refs,texts} from './development-data-path-stages.mjs'

function issue(code,reason){return {code,reason,refs:[]}}
function empty(state,reason){
 return {state,availability:{work:state,stages:state,review:state},work:null,draft:null,title:null,kind:null,
  status:null,reason,requestExcerpt:null,corrected:false,followUp:false,currentStage:null,viewedStage:null,
  stages:[],inspector:null,scope:{targets:[],included:[],excluded:[],skipped:[],decisionIds:[],goal:null,origin:null},
  review:null,related:{items:[],dependencies:[],roadmap:null,history:null,next:null},
  issues:state==='partial'?[issue('path-context',reason)]:[]}
}

// Navigation changes the inspector, never the approved stage, task or outcome.
export function selectDevelopmentPath(data,{stage}={}){
 const issues=data.issues.filter(entry=>entry.code!=='unknown-stage')
 const key=stage??data.currentStage??data.stages[0]?.key
 const row=data.stages.find(s=>s.key===key)
 if(key!=null&&!row)issues.push(issue('unknown-stage','The requested stage is not available on this path.'))
 return {...data,issues,viewedStage:row?.key??null,inspector:row?.inspector??null}
}

function reviewData(ctx,work,group,path,proofs,issues,recheck){
 if(!work)return null
 const change=work.id,record=path.review??{}
 const taskId=safeText(record.taskId)||safeText(group.activeTaskId)
 const task=work.progressBasis==='direct'&&work.taskIds.includes(taskId)?ctx.tasks.get(taskId):null
 if(taskId&&!task)issues.push(issue('path-task','The referenced task is outside this development.'))
 const detail=task?peek(ctx,work,task,record.attemptId):null
 if(task&&!detail)issues.push(issue('path-attempt','The recorded attempt cannot be matched to this task.'))
 const requested=new Set(cleanIds(record.proofIds,record.evidenceIds,ctx.original.get(task?.id)?.evidenceIds))
 const proof=proofs.filter(p=>requested.has(p.ref.id)||task?.caseIds.includes(p.caseId)).map(p=>{
  const affected=recheck.some(r=>r.kind==='case'&&r.id===p.caseId||r.kind==='evidence'&&r.id===p.ref.id)
  const historical=affected||p.validity!=='current'||!!(detail?.attempt&&p.attemptId&&p.attemptId!==detail.attempt)
  const contextOnly=!task?.caseIds.includes(p.caseId)||!!(detail?.attempt&&!p.attemptId)||
   !!(task?.platformId&&task.platformId!==p.target?.platformId)||
   !!(work.targets.length&&!work.targets.some(t=>t.platformId===p.target?.platformId))
  return {...p,historical,contextOnly}
 })
 const missing=[...requested].some(id=>!proof.some(p=>p.ref.id===id))
 if(missing)issues.push(issue('path-proof','Some evidence is unavailable in this snapshot.'))
 const attemptId=detail?.attempt??null
 const params={change,task:detail?task.id:null,attempt:attemptId}
 const evidence=detail||proof.length?intent('final-validation',params):null
 return {priorStage:safeText(record.priorStage),taskId:detail?task.id:null,taskTitle:detail?task.title:null,
  attemptId,attempts:detail?.attempts??[],proof,revisit:[],reason:safeText(record.reason)||safeText(group.blockReason),
  summary:safeText(record.summary),task:detail?intent('task-detail',params):null,evidence}
}

function scopedDecisions(ctx,work,path){
 if(!work)return []
 const referenced=new Set(cleanIds(path.decisionIds,rows(path.stages).flatMap(s=>cleanIds(s.decisionIds))))
 const decisions=uniqueIndex(ctx.workspace.product.decisions)
 return [...decisions.values()].filter(d=>referenced.has(d.id)||d.affectedIds.includes(work.id))
}

function pathSource(work,group,request){
 const example=demoPath(request,work)
 if(example)return example
 if(!work)return {stages:request.draft?.proposedStages??[]}
 // No inference from file names, section positions, number of tasks, or project type.
 // A legacy group with one recorded stage remains a one-stage record.
 const path=group.path??{}
 return {stages:path.stages??group.stages,currentStage:path.currentStage,review:path.review,
  reason:safeText(path.reason)||safeText(group.pathReason),decisionIds:path.decisionIds,
  included:path.included,excluded:path.excluded,skipped:path.skipped,requestExcerpt:safeText(path.requestExcerpt)}
}

export function developmentPath(ctx,register,request,proofs){
 const options=ctx.options
 const hasRequest=options.requestId!=null
 const change=options.change??(hasRequest?request.draft?.changeId:null)
 const work=ctx.work.get(change)??null
 if(change!=null&&!work)return empty(ctx.workState==='pending'?'pending':'partial','The selected development is unavailable or ambiguous.')
 if(hasRequest&&(!request.actions.path||!request.request||request.draft?.changeId!==change))
  return empty('partial','The draft does not match this development or is no longer available.')
 if(!work&&!hasRequest)return empty(ctx.workState==='pending'?'pending':'empty','Choose a development or a shared draft to inspect its path.')
 if(options.task!=null&&(!work||work.progressBasis!=='direct'||!work.taskIds.includes(options.task))||
  options.attempt!=null&&(!options.task||!peek(ctx,work,ctx.tasks.get(options.task),options.attempt)))
  return empty('partial','This task or attempt does not belong to the selected development.')
 const group=ctx.groups.get(change)
 if(group?.path?.revision&&group.path.revision!==ctx.snapshot.revision)
  return empty('partial','The path belongs to a different revision. Review the current development.')
 const draft=hasRequest?request.draft:null
 const corrected=hasRequest&&request.decision.corrected
 const meta=work?register.meta.find(m=>m.changeId===change):null
 const path=pathSource(work,group,request)
 const title=work?.title??draft?.title??request.request?.label
 const kind=safeText(path.kind)||work?.kind||draft?.kind||null
 const readOnly=/^(audit|investigation|dokumentasi|documentation)$/i.test(kind)||['completed','cancelled'].includes(work?.bucket)
 const issues=[]
 const recheck=refs(corrected?request.preview?.recheck:path.review?.recheck)
 const review=reviewData(ctx,work,group,path,proofs,issues,recheck)
 const decisions=scopedDecisions(ctx,work,path)
 const revisit=cleanIds(path.review?.revisit,corrected?request.preview?.revisit:null)
 const {stages,currentStage,conflict,revisit:marked}=stageRows({path,group,work,proposal:!work,revisit,issues,review,readOnly})
 const assessment=review||marked.length||recheck.length?{attempts:[],proof:[],...review,revisit:marked,recheck}:null
 const dependencies=work?dependencyData(ctx,{changeId:change,taskId:review?.taskId}):[]
 const items=refs([...(work?.source??[]),...(work?.related??[]),...(meta?.dependsOn??[]),
  ...dependencies.map(d=>d.ref),...decisions.map(d=>ref('decision',d.id)),...(hasRequest?request.origin.related:[])])
 const usage=ctx.workspace.quality.scope.phaseReviews.filter(p=>work&&p.changeId===work.id)
 const origin=hasRequest?request.origin.ref??meta?.origin:meta?.origin
 const scope={targets:draft?.targets.length?draft.targets:work?.targets??[],goal:draft?.goal||work?.goal||null,
  origin:origin??null,decisionIds:decisions.map(d=>d.id),included:draft?.scope??texts(path.included),
  excluded:draft?.excluded??texts(path.excluded),skipped:rows(path.skipped).map(s=>({label:safeText(s.label),reason:safeText(s.reason)}))
   .filter(s=>s.label),phaseReviews:usage,serviceNames:meta?.serviceNames??[]}
 if(work&&!stages.length)issues.push(issue('unknown-path','No stages have been documented for this development.'))
 const next=conflict||corrected||readOnly||meta?.next?.page==='development-path'||
  issues.some(i=>['path-task','path-attempt','invalid-stage'].includes(i.code))?null:meta?.next??null
 const state=issues.length?'partial':stages.length?'ready':'empty'
 const data={state,availability:{work:work?'ready':'empty',stages:state,review:assessment?'ready':'empty'},
  work,draft,title,kind,status:corrected?'Revised draft':work?work.status:'Draft',corrected,followUp:meta?.followUp??false,
  requestExcerpt:safeText(path.requestExcerpt)||(hasRequest?request.request.summary:safeText(group?.requestExcerpt)),
  reason:corrected?draft.reasons[0]??null:safeText(path.reason)||draft?.reasons[0]||null,
  currentStage,stages,scope,review:assessment,issues,
  related:{items,dependencies,roadmap:meta?.roadmap??null,history:meta?.history??null,next}}
 return selectDevelopmentPath(data,{stage:options.stage})
}
