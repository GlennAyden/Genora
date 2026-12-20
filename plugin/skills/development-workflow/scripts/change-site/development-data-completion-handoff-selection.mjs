import {purposes,recipients,previewFor} from './development-data-completion-handoff-draft.mjs'
import {examplePage} from './development-data-completion-handoff-demo.mjs'

const pages=new WeakMap(),selections=new WeakMap()
const exampleStages=new Set(['eligible','kept-open','review','confirmed'])
const bound=(page,ctx)=>{
 pages.set(page,ctx)
 return page
}

// Short-lived state keyed to a single source. An externally supplied object
// cannot claim that a confirmation, a permission or a copy has occurred.
function render(ctx,stage,choices={}){
 const {base,access,sample}=ctx
 const handoff={...base.handoff,purpose:choices.purpose??base.handoff.purpose,
  recipientKind:choices.recipientKind??base.handoff.recipientKind}
 const page=sample&&exampleStages.has(stage)?examplePage(base,sample,stage):
  {...base,stage,handoff,preview:previewFor(base,handoff,access,stage)}
 const selection=Object.freeze({projectId:ctx.projectId,changeId:base.work.id,baseRevision:base.revision,stage,
  purpose:handoff.purpose,recipientKind:handoff.recipientKind})
 selections.set(selection,ctx.stamp)
 return bound({...page,selection,actionReason:null},ctx)
}

export function handoffSelection(ctx,base,access,sample,refresh){
 const saved=ctx.options.completionHandoffSelection
 const stamp=JSON.stringify([ctx.snapshot.mode,ctx.snapshot.projectId,base.work.id,base.revision,ctx.snapshot.testingRevision,base.work.status,
  base.work.progress,base.result.openCriteria,base.handoff.lastTask,base.handoff.attempt,base.example,
  base.documents.included.map(d=>[d.id,d.revision]),base.documents.conflicts,base.handoff.sources,
  base.handoff.proofs.map(p=>p.ref.id),base.handoff.permissions,base.handoff.prohibited,
  access.permitted,access.canCopy])
 const context={base,access,sample,refresh,projectId:ctx.snapshot.projectId,stamp}
 if(!saved)return render(context,'active')
 if(selections.get(saved)!==stamp||exampleStages.has(saved.stage)&&!sample){
  const page=render(context,'stale')
  return bound({...page,actionReason:'The source or permissions changed. Reload the draft.'},context)
 }
 return render(context,saved.stage,saved)
}

export function selectCompletionHandoff(page,{action,purpose,recipientKind,baseRevision}={}){
 const ctx=pages.get(page)
 const reject=actionReason=>bound({...page,actionReason,copyRequested:false,
  preview:{...page.preview,canCopy:false,...action==='copy'&&{allowed:false,text:null}}},ctx)
 if(!ctx)return reject('Choose an available development first.')
 const {base,access,sample,refresh}=ctx
 if(action==='cancel'||action==='exit'||action==='reset')return render(ctx,'active')
 if(action==='reload'){
  const fresh=refresh()
  return fresh.work?selectCompletionHandoff(fresh,{action:'prepare'}):fresh
 }
 if(page.stage==='stale'||baseRevision!=null&&baseRevision!==base.revision)
  return reject('The source revision changed. Reload the draft.')
 const choices={purpose:purpose??page.selection.purpose,recipientKind:recipientKind??page.selection.recipientKind}
 if(!purposes.some(r=>r.id===choices.purpose)||!recipients.some(r=>r.id===choices.recipientKind))
  return reject('Choose a supported purpose and recipient.')
 if(action==='example'&&sample&&base.canSimulate)return render(ctx,'eligible')
 if(action==='review'&&!page.completedExample)return render(ctx,'unavailable')
 if(page.completedExample){
  if(!base.canSimulate)return reject('The closure simulation is read only.')
  if(action==='keep-open'&&['eligible','review'].includes(page.stage))return render(ctx,'kept-open')
  if(action==='review-again'&&page.stage==='kept-open')return render(ctx,'eligible')
  if(action==='review'&&page.stage==='eligible')return render(ctx,'review')
  if(action==='confirm'&&page.stage==='review'&&page.closure.canConfirm&&baseRevision===page.revision){
   const current=pages.get(refresh())
   if(current?.stamp===ctx.stamp&&current.base.canSimulate)return render(current,'confirmed')
  }
  return reject('Review the current closure example before confirming.')
 }
 if(action==='prepare'||action==='select'&&['draft','preview'].includes(page.stage))return render(ctx,'draft',choices)
 if(action==='preview'&&['draft','preview'].includes(page.stage))return render(ctx,'preview',choices)
 if(action==='copy'&&page.stage==='preview'){
  if(baseRevision!==page.revision||!page.preview.allowed||!access.permitted||
   purpose!=null&&purpose!==page.selection.purpose||recipientKind!=null&&recipientKind!==page.selection.recipientKind)
   return reject('The draft is not authorized for this selection.')
  const current=pages.get(refresh())
  if(!current||current.stamp!==ctx.stamp)return reject('The source or permissions changed. Reload the draft.')
  const next=render(current,'preview',choices)
  if(!next.preview.allowed||next.preview.text!==page.preview.text||!next.preview.canCopy&&!next.preview.simulateOnly)
   return reject('Copy is unavailable for this preview.')
  // Only the host may attempt an explicit copy. Never report clipboard success.
  return bound({...next,copyRequested:true},current)
 }
 return reject('The requested action is unavailable in this handoff state.')
}
