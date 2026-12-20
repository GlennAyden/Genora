import {list,uniqueIndex} from './workspace-data-shared.mjs'
import {cleanIds,ref,intent} from './development-data-context.mjs'
import {identifier,publicRow,shareText} from './development-data-completion-handoff-sources.mjs'

export const purposes=[{id:'continue',label:'Continue work'},{id:'review',label:'Review only'},{id:'handoff',label:'Share context'}]
export const recipients=[{id:'ai',label:'Another AI tool'},{id:'person',label:'Another person'},{id:'self',label:'My next session'}]
const labels=value=>list(value).map(shareText).filter(Boolean)
const defined=(entries,id)=>entries.some(r=>r.id===id)

export function draftFor(ctx,group,base,validation,implementation,discovery){
 const {example,work,revision,documents,actions}=base
 const record=group.handoff
 const valid=publicRow(record,ctx)&&(!record.changeId||record.changeId===work.id)&&
  !!revision&&revision===record.revision
 const declared=valid?record:{}
 const purpose=defined(purposes,declared.purpose)?declared.purpose:'continue'
 const recipientKind=defined(recipients,declared.recipientKind)?declared.recipientKind:'ai'
 const canShare=ctx.options.canShare!==false&&ctx.input.canShare!==false&&ctx.input.sharing?.mode!=='public'&&
  ctx.input.content?.development?.canShare!==false
 const permitted=canShare&&(example||declared.allowed===true&&declared.purpose===purpose&&declared.recipientKind===recipientKind)
 const canCopy=permitted&&!example&&declared.canCopy===true&&!ctx.snapshot.offline&&ctx.options.canCopy!==false&&
  !ctx.options.readOnly&&!ctx.input.readOnly&&ctx.snapshot.mode!=='static'
 const allowedDocs=new Set(cleanIds(declared.documentIds))
 const sources=permitted?documents.included.filter(d=>example||allowedDocs.has(d.id)).map(d=>ref('document',d.id)):[]
 const sharing=ctx.workspace.knowledge.handoff
 const rawDecisions=uniqueIndex(ctx.input.decisions)
 const decisions=permitted?discovery.decisions.filter(d=>identifier(d.id)&&!sharing.conflictIds.includes(d.id)&&
  !sharing.duplicateIds.includes(d.id)&&publicRow(rawDecisions.get(d.id),ctx)&&list(declared.decisionIds).includes(d.id))
  .map(d=>ref('decision',d.id)):[]
 const proofs=permitted?validation.assessments.filter(a=>a.required).flatMap(a=>a.current)
  .filter(p=>identifier(p.ref.id)&&(example||list(declared.proofIds).includes(p.ref.id))):[]
 const explicit=identifier(declared.lastTask)
 const current=implementation.execution.find(t=>t.taskId===(explicit||implementation.focus?.taskId))
 const task=current&&current.status!=='Cancelled'&&(!declared.attempt||declared.attempt===current.attemptId)?current:null
 const lastTask=identifier(task?.taskId),attempt=identifier(task?.attemptId)
 if(lastTask){
  const params={change:work.id,task:lastTask,attempt}
  actions.task=intent('task-detail',params)
  actions.implementation=intent('implementation',params)
 }
 const next=base.closure.archived?null:base.closure.completed?actions.history:
  task&&task.status==='In progress'?actions.implementation:actions.validation
 const handoff={id:example?'HO-001':identifier(declared.id),purpose,recipientKind,lastTask,attempt,next,
  permissions:example?['Review the current scope and evidence only.']:labels(declared.permissions),
  prohibited:example?['No edits, approval, release or deployment.']:labels(declared.prohibited),
  sources,decisions,proofs,open:base.result.limits}
 return {handoff,access:{purpose,recipientKind,permitted,canCopy}}
}

export function previewFor(page,handoff,access,stage){
 const {revision,example,documents,work,result,summary}=page
 const empty={allowed:false,canCopy:false,simulateOnly:example,revision,text:null}
 const selected=example||handoff.purpose===access.purpose&&handoff.recipientKind===access.recipientKind
 if(!access.permitted||!selected)return {...empty,reason:'Sharing is not authorized for this revision, purpose and recipient.'}
 if(documents.conflicts.length)return {...empty,reason:'Resolve the conflicting references before preparing a copy.'}
 if(!identifier(work.id)||!identifier(revision)||page.closure.archived)
  return {...empty,reason:'An accessible record and current revision are required.'}
 const draft=['draft','preview'].includes(stage)
 if(!draft)return {...empty,reason:'Prepare the handoff before reviewing the draft.'}
 const text=[
  example?'SIMULATION · No external action.':'Local handoff preview',
  [handoff.id,work.id,revision].filter(Boolean).join(' · '),
  [purposes.find(r=>r.id===handoff.purpose)?.label,recipients.find(r=>r.id===handoff.recipientKind)?.label].join(' · '),
  shareText(result.goal),
  [shareText(work.stage),work.progress?.percent!=null?work.progress.done+'/'+work.progress.total+' tasks':null].filter(Boolean).join(' · '),
  handoff.lastTask&&[handoff.lastTask,handoff.attempt&&'attempt '+handoff.attempt].filter(Boolean).join(' · '),
  summary.passed!=null&&summary.applicable!=null?summary.passed+'/'+summary.applicable+' criteria passed':'Coverage unconfirmed',
  result.openCriteria.length?'Open checks · '+result.openCriteria.map(identifier).filter(Boolean).join(', '):null,
  ...handoff.permissions,...handoff.prohibited,
  handoff.sources.length?'Sources · '+handoff.sources.map(r=>r.id).join(', '):null,
  handoff.decisions.length?'Decisions · '+handoff.decisions.map(r=>r.id).join(', '):null,
  handoff.proofs.length?'Evidence · '+cleanIds(handoff.proofs.map(p=>p.ref.id)).join(', '):null,
  handoff.next?'Review next · '+handoff.next.page:null,
  'Review only. This draft grants no authority to execute work.'
 ].filter(Boolean).join('\n')
 return {allowed:true,canCopy:stage==='preview'&&access.canCopy,simulateOnly:example,revision,text,
  reason:example?'Simulation only. Nothing is copied or sent.':access.canCopy?null:'Local preview only.'}
}
