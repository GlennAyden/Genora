// State lives in the caller's in-memory demo session. Nothing is written to the
// project. Only a snapshot produced by the demo factory can be replayed.
import {developmentDemo as snapshot} from './development-data-demo.mjs'

const models=new WeakMap(),selections=new WeakMap(),pages=new WeakMap()
function select(base,stage='repair',selectedAttemptId=stage==='reopened'?'03':'02'){
 const selection=Object.freeze({changeId:'CHG-001',taskId:'T07',baseRevision:'r18',stage,selectedAttemptId})
 selections.set(selection,base)
 return selection
}
export function developmentDemo(){
 const base=snapshot()
 models.set(base,{base,selection:select(base)})
 return base
}

const restored=new Set(['retested','review','confirmed','reopened'])
function mobileResult(model){
 const at='2026-12-20T09:58:00+07:00'
 const target={platformId:'mobile',device:'Phone',environment:'Demo',revision:'r18'}
 model.runs.push({...target,id:'MOBILE-RETEST',caseId:'TC-2',changeId:'CHG-001',taskId:'T07',attemptId:'02',
  at,result:'passed',evidenceIds:['MOBILE-RETEST-PROOF']})
 model.evidence.push({...target,id:'MOBILE-RETEST-PROOF',name:'Mobile retest · 02:14',at,targetId:'API-PROG',kind:'integration'})
 model.content.evidenceState['MOBILE-RETEST-PROOF']='Valid'
 Object.assign(model.content.environmentResults.find(r=>r.caseId==='TC-2'&&r.platformId==='mobile'),
  target,{result:'passed',runId:'MOBILE-RETEST'})
 model.content.testing.caseInfo['TC-2'].status='Lulus'
 model.content.development.attention=model.content.development.attention.filter(a=>a.id!=='AC-2')
}

export function implementationDemoModel(model,selection){
 const base=models.get(model)?.base
 if(!base)return model
 if(selection==null)return base
 if(selections.get(selection)!==base||base.content.revision!=='r18')return model
 if(models.get(model).selection===selection)return model
 const {stage}=selection
 const next=structuredClone(base)
 const task=next.tasks.find(t=>t.id==='T07'),work=next.content.changePages.items.find(g=>g.id==='CHG-001')
 const attempt=task.attempts.find(a=>a.id==='02')
 const finished=stage==='finished'||restored.has(stage)
 task.paused=stage==='paused'
 if(stage==='step4'||finished){
  task.steps[2].status='Done'
  task.steps[3].status=finished?'Done':'In progress'
  task.steps[3].note=finished?'Steps finished. Inspect the Mobile retest separately.':'Complete the synchronization checks.'
  if(finished)delete task.activeStepId
  else task.activeStepId='S4'
 }
 if(restored.has(stage)){
  mobileResult(next)
  Object.assign(attempt,{status:'Passed',summary:'Laptop and phone both resumed at 02:14.'})
 }
 if(stage==='confirmed'){
  task.status='Done'
  task.reopened=false
  work.planReason='T07 reviewed. Progress is 7/10. T08 is ready.'
 }
 if(stage==='reopened'){
  attempt.steps=structuredClone(task.steps)
  task.attempts.push({id:'03',taskId:task.id,priorId:'02',status:'Retest',revision:'r19',
   summary:'No matching evidence for r19.',at:'2026-12-20T10:00:00+07:00'})
  task.activeAttemptId='03'
  task.reopenedByAttemptId='02'
  task.activeStepId='S3'
  task.steps[2].status='In progress'
  task.steps[3].status='Pending'
  task.steps[3].note='Review the new revision first.'
  next.content.development.focus.attemptId='03'
  next.content.revision='r19'
  for(const id of Object.keys(next.content.evidenceState))next.content.evidenceState[id]='Stale'
  for(const result of next.content.environmentResults){
   delete result.runId
   Object.assign(result,{result:'untested',revision:'r19'})
   next.content.testing.caseInfo[result.caseId].status='Belum diuji'
  }
  next.content.development.attention.push({id:'AC-2',kind:'criterion',changeId:work.id,platformId:'mobile',
   title:'Mobile resume · AC-2',reason:'Evidence missing',impact:'Check the new revision.'})
  work.planReason='T07 reopened on r19. The r18 result is historical.'
 }
 models.set(next,{base,selection})
 return next
}

export function implementationSession(ctx,work){
 if(ctx.snapshot.mode!=='demo'||work?.id!=='CHG-001'||ctx.input.id!=='development-demo')return null
 return models.get(ctx.input)??null
}

export function attemptComparison(attempt,stage){
 const first=attempt.id==='01'&&attempt.revision==='r17'
 const match=attempt.id==='02'&&attempt.revision==='r18'&&restored.has(stage)
 const actual=first?'01:48':match?'02:14':null
 return {expected:'02:14',actual,deltaSeconds:first?26:match?0:null,revision:attempt.revision}
}

// Keep the adapter context opaque. A copied object or a URL is not an approval.
export function bindImplementation(page,session,project){
 if(session)pages.set(page,{...session,project})
 return page
}
const transitions={
 repair:{pause:'paused',step4:'step4'},paused:{resume:'repair'},
 step4:{finish:'finished'},finished:{retest:'retested'},
 retested:{review:'review'},review:{cancel:'retested',confirm:'confirmed'},
 confirmed:{reopen:'reopened'},reopened:{}
}
export function selectImplementation(page,{action,baseRevision,taskId,attemptId}={}){
 const context=pages.get(page)
 const reject=reason=>{
  const copy={...page,actionReason:reason}
  if(context)pages.set(copy,context)
  return copy
 }
 if(!context||!page.example||page.focus?.taskId!=='T07')return reject('Only the isolated example can be changed.')
 if(taskId!=null&&taskId!==page.focus.taskId||baseRevision!=null&&baseRevision!==page.revision)
  return reject('The task or revision has changed.')
 const viewing=action==='attempt'||action==='repair'
 if(viewing){
  const id=action==='repair'?page.latestAttemptId:attemptId
  if(!page.attempts.some(a=>a.id===id))return reject('The attempt is unavailable.')
  return context.project(select(context.base,page.stage,id))
 }
 if(!page.canSimulate||attemptId!=null&&attemptId!==page.latestAttemptId)
  return reject('Only the current, editable demo attempt can change.')
 if(action==='reset')return context.project(select(context.base))
 const next=transitions[page.stage]?.[action]
 if(typeof next!=='string')return reject('Complete the preceding step before this action.')
 if(action==='confirm'&&(baseRevision!==page.revision||attemptId!==page.latestAttemptId||
  taskId!==page.focus.taskId||!page.reviewPreview?.canConfirm))
  return reject('Check the review, current attempt and revision before confirming.')
 return context.project(select(context.base,next))
}
