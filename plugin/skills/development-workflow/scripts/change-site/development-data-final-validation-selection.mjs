import {selectImplementation} from './development-data-implementation-demo.mjs'
import {check} from './development-data-planning-checks.mjs'

const contexts=new WeakMap()
const samples={
 missing:'A current Mobile capture is missing.',
 expired:'The Mobile capture has expired. A new result is required.',
 'wrong-target':'The available Web capture does not cover Mobile.'
}
const reasons={
 baseline:'A fresh capture from the phone is missing.',
 failed:'SYNC-02 failed on r17. The phone resumed at 01:48 instead of 02:14.',
 repair:'Review the Mobile repair and retain the latest saved revision.',
 finished:'The repair is complete. A new Mobile retest is required.',
 retested:'SYNC-02 passed on r18. The phone resumed at 02:14.',
 reopened:'No matching Mobile evidence for r19. The r18 result is historical.',
 ...samples
}

export function finalStage(implementation,selection){
 const {stage,historical}=implementation
 if(stage==='reopened')return 'reopened'
 if(['confirmed','review','retested'].includes(stage))return 'retested'
 if(stage==='finished')return 'finished'
 if(stage==='step4')return 'repair'
 if(stage==='paused')return 'paused'
 if(Object.hasOwn(samples,selection?.stage))return selection.stage
 if(selection?.stage==='failed'&&historical&&implementation.selectedAttemptId==='01')return 'failed'
 return 'baseline'
}

// The earlier failure can be inspected, but never becomes current evidence
// for a later revision. A retest still has to pass the normal D05 checks.
export function exampleCriteria(criteria,stage){
 return criteria.map(c=>{
  if(c.id!=='AC-2'||stage==='paused'||stage==='retested'&&c.state!=='Passed')return c
  const state=stage==='failed'?'Failed':stage==='finished'?'Not run':c.state
  const reason=reasons[stage]??c.reason
  const assessments=c.assessments.map(a=>a.caseId!=='TC-2'||a.target.platformId!=='mobile'?a:
   {...a,state,status:state,reason,limits:stage==='retested'?a.limits:[check(stage,reason),...a.limits]})
  return {...c,state,status:state,reason,assessments}
 })
}

export function bindValidation(page,implementation,project){
 contexts.set(page,{implementation,project})
 return page
}
export function selectFinalValidation(page,{action='select',criterion,target,baseRevision}={}){
 const ctx=contexts.get(page)
 const reject=reason=>{
  const next={...page,actionReason:reason}
  if(ctx)contexts.set(next,ctx)
  return next
 }
 if(!ctx||!page.work||baseRevision!=null&&baseRevision!==page.revision)
  return reject('This selection is not available for the current revision.')
 let stage=page.stage
 let current=ctx.implementation
 const view=(id,key)=>ctx.project({...page.selection,criterion:id,target:key,stage},current.selection)
 if(action==='select'){
  const row=page.criteria.find(c=>c.id===(criterion??page.selection.criterion))
  if(!row||target!=null&&!row.targets.some(t=>!t.unavailable&&t.platformId===target))
   return reject('Choose a criterion and target in the current development.')
  return view(row.id,target??null)
 }
 if(!page.canSimulate||!page.example)return reject('The current validation is read only.')
 const move=(key,attemptId=current.selectedAttemptId)=>{
  current=selectImplementation(current,{action:key,taskId:current.focus?.taskId,attemptId,baseRevision:current.revision})
  return !current.actionReason
 }
 if(action==='reset'||Object.hasOwn(samples,action)){
  if(current.historical&&!move('repair')||!move('reset'))return reject(current.actionReason)
  stage=action==='reset'?'baseline':action
 }else{
  if(page.selected?.id!=='AC-2'||page.selection.target!=='mobile'||criterion!=null&&criterion!=='AC-2'||target!=null&&target!=='mobile')
   return reject('Select the Mobile synchronization check first.')
  if(action==='fail'&&stage==='baseline'&&move('attempt','01'))stage='failed'
  else if(action==='repair'&&stage==='failed'&&move('repair')&&move('step4'))stage='repair'
  else if(action==='finish'&&stage==='repair'&&move('finish'))stage='finished'
  else if(action==='retest'&&stage==='finished'&&move('retest'))stage='retested'
  else return reject(current.actionReason||'Review the current result before taking this action.')
 }
 return view('AC-2','mobile')
}
