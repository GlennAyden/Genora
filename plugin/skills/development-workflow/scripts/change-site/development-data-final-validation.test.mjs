import test from 'node:test'
import assert from 'node:assert/strict'
import {developmentDemo,developmentData,implementationDemoModel,selectFinalValidation,selectImplementation} from './development-data.mjs'

const data=(m,opts={})=>developmentData(m,{mode:'demo',page:'final-validation',change:'CHG-001',...opts})
const page=(m=developmentDemo(),options)=>data(m,options).finalValidation
const choose=(p,criterion,target)=>selectFinalValidation(p,{action:'select',criterion,target,baseRevision:p.revision})
const move=(p,action)=>selectFinalValidation(p,{action,baseRevision:p.revision})
const through=(p,...actions)=>actions.reduce((prev,action)=>{
 const next=move(prev,action)
 assert.equal(next.actionReason,null,action+' · '+next.actionReason)
 return next
},p)
const criterion=(p,id)=>p.criteria.find(c=>c.id===id)
const job=m=>m.content.changePages.items[0]

test('D10-T01 one row per D05 criterion, correct Quality destinations, task links and baseline revision',()=>{
 const m=developmentDemo(),before=structuredClone(m)
 const {finalValidation:p,requirements}=data(m)
 assert.deepEqual(p.criteria.map(c=>[c.id,c.state]),requirements.criteria.map(c=>[c.id,c.status]))
 assert.deepEqual([p.summary.passed,p.summary.applicable,p.summary.unmapped],[2,4,1])
 assert.deepEqual(p.summary.openIds,['AC-2','AC-101'])
 assert.equal(p.displayRevision,'42313507')
 assert.equal(p.selection.criterion,'AC-2')
 assert.equal(p.selection.target,'mobile')
 assert.equal(p.selected.reason,'A fresh capture from the phone is missing.')
 for(const [id,caseId,task] of [['AC-1','TC-1','T05'],['AC-2','TC-2','T07'],['AC-3','TC-3','T10'],['AC-101',null,'T08']]){
  const selected=choose(p,id)
  assert.equal(selected.selected.id,id)
  assert.equal(selected.selected.assessments[0].caseId,caseId)
  assert.equal(selected.actions.task.params.task,task)
  assert.equal(selected.actions.quality.params.item,caseId||id)
  assert.equal(selected.actions.quality.params.tab,caseId?'Cases & evidence':'Coverage')
 }
 assert.deepEqual(m,before)
})

test('D10-T02 r17 remains historical through repair and finished steps never count as a passed retest',()=>{
 const m=developmentDemo(),base=page(m)
 const failed=through(base,'fail')
 assert.equal(failed.stage,'failed')
 assert.equal(failed.selected.state,'Failed')
 assert.equal(failed.actions.task.params.attempt,'01')
 assert.equal(failed.selected.assessments[0].current.length,0)
 assert.equal(failed.selected.assessments[0].prior[0].target.revision,'r17')
 assert.equal(failed.goalOutcome.status,'blocked')
 const repair=through(failed,'repair')
 assert.equal(repair.actions.task.params.attempt,'02')
 const pending=through(repair,'finish')
 assert.equal(pending.stage,'finished')
 assert.equal(pending.summary.passed,2)
 assert.equal(pending.selected.state,'Not run')
 assert.equal(data(implementationDemoModel(m,pending.implementationSelection)).implementation.stage,'finished')
 assert.ok(move(base,'retest').actionReason)
 assert.equal(choose(pending,'AC-1').summary.passed,2)
})

test('D10-T03 r18 retest shares one model with D05 and D09 without confirming the task or the goal',()=>{
 const m=developmentDemo(),p=through(page(m),'fail','repair','finish','retest')
 assert.equal(p.stage,'retested')
 assert.deepEqual(p.summary.openIds,['AC-101'])
 assert.equal(p.summary.passed,3)
 assert.notEqual(p.goalOutcome.status,'ready')
 assert.equal(p.actions.handoff.page,'completion-handoff')
 assert.equal(p.selected.assessments[0].current[0].target.revision,'r18')
 assert.equal(p.selected.assessments[0].prior[0].target.revision,'r17')
 const model=implementationDemoModel(m,p.implementationSelection)
 const linked=data(model,{finalValidationSelection:p.selection})
 assert.equal(linked.requirements.coverage.passed,3)
 assert.equal(linked.implementation.goal.passed,3)
 assert.equal(linked.implementation.scope.progress.done,6)
 assert.deepEqual(linked.finalValidation.summary,p.summary)
 assert.ok(move(p,'fail').actionReason)
 const reset=through(p,'reset')
 assert.equal(reset.summary.passed,2)
 assert.equal(reset.stage,'baseline')
 assert.equal(page(m).summary.passed,2)
})

test('D10-T04 unmatched evidence scenarios remain distinct, reopening on r19 never revives r18',()=>{
 const base=page()
 const reasons=new Set(['missing','wrong-target','expired'].map(action=>{
  const result=through(base,action)
  assert.equal(result.summary.passed,2)
  assert.equal(result.selected.state,'Needs review')
  assert.equal(result.selected.assessments[0].current.length,0)
  return result.selected.reason
 }))
 assert.equal(reasons.size,3)
 const m=developmentDemo(),p=through(page(m),'fail','repair','finish','retest')
 let current=data(implementationDemoModel(m,p.implementationSelection)).implementation
 for(const action of ['review','confirm','reopen']){
  current=selectImplementation(current,{action,taskId:'T07',attemptId:'02',baseRevision:'r18'})
  assert.equal(current.actionReason,null)
 }
 const next=page(implementationDemoModel(m,current.selection))
 assert.equal(next.revision,'r19')
 assert.equal(next.stage,'reopened')
 assert.equal(next.selected.state,'Needs review')
 assert.deepEqual(next.selected.assessments[0].current,[])
 assert.equal(next.canSimulate,false)
 assert.match(next.selected.reason,/r19/)
})

test('D10-T05 a second required target cannot borrow a pass or count twice',()=>{
 const m=developmentDemo()
 m.criteria[0].targetIds.push('mobile')
 const first=page(m,{criterion:'AC-1',target:'mobile'})
 assert.equal(first.summary.applicable,4)
 assert.equal(first.summary.passed,1)
 assert.deepEqual(first.selected.assessments.map(a=>a.state),['Passed','Not run'])
 assert.equal(first.actions.quality.params.target,'mobile')
 const row={caseId:'TC-1',platformId:'mobile',revision:'r18',environment:'Demo',device:'Phone',result:'failed'}
 m.runs.push({...row,id:'mobile-failed',at:'2026-12-20T10:30:00+07:00',evidenceIds:[]})
 m.content.environmentResults.push({...row,runId:'mobile-failed',required:true})
 const p=page(m,{criterion:'AC-1'})
 assert.equal(p.selected.state,'Failed')
 assert.equal(p.summary.openIds.filter(id=>id==='AC-1').length,1)
 assert.equal(p.actions.quality,null)
 assert.equal(p.goalOutcome.status,'blocked')
 assert.equal(choose(p,'AC-1','web').actions.quality.params.target,'web')
})

test('D10-T06 explicit API-only exclusions are reasoned and never turn an empty scope into a pass',()=>{
 const m=developmentDemo()
 job(m).finalValidation={checks:[{kind:'ui',applies:false,reason:'This service has no screen.'}]}
 for(const c of m.criteria){c.required=false;c.exclusionReason='Separate API contract.'}
 const p=page(m,{mode:'static'})
 assert.deepEqual(p.checks.map(c=>c.kind),['behavior','ui','integration','data','regression','access','performance'])
 assert.equal(p.checks[1].applies,false)
 assert.equal(p.checks[1].reason,'This service has no screen.')
 assert.equal(p.summary.applicable,0)
 assert.equal(p.summary.excluded,4)
 assert.equal(p.summary.passed,0)
 assert.notEqual(p.goalOutcome.status,'ready')
 assert.equal(p.canSimulate,false)
 delete job(m).finalValidation.checks[0].reason
 delete m.criteria[0].exclusionReason
 const missing=page(m,{mode:'static'})
 assert.equal(missing.checks[1].applies,null)
 assert.equal(missing.criteria[0].state,'Needs review')
})

test('D10-T07 selection respects D05, an invalid target has no fallback and revision conflicts are visible',()=>{
 const m=developmentDemo(),p=page(m,{criterion:'AC-3',target:'web'})
 assert.equal(p.selected.id,'AC-3')
 const change=choose(p,'AC-101')
 assert.equal(page(m,{criterion:'AC-3',target:'web',finalValidationSelection:change.selection}).selected.id,'AC-101')
 assert.ok(choose(p,'AC-3','mobile').actionReason)
 assert.equal(page(m,{criterion:'AC-2',target:'web'}).selected,null)
 assert.equal(page(m,{criterion:'absent'}).actions.task,null)
 assert.ok(selectFinalValidation(p,{action:'select',criterion:'AC-1',baseRevision:'stale'}).actionReason)
 const stale=page(m,{finalValidationSelection:{...p.selection,changeId:'another'}})
 assert.equal(stale.selected,null)
 assert.ok(stale.issues.some(i=>i.code==='selection'))
 assert.equal(page(m,{change:'absent'}).work,null)
})

test('D10-T08 offline and private evidence keep inspection bounded and simulated writes disabled',()=>{
 for(const opts of [{mode:'static'},{canEdit:false},{readOnly:true},{offline:true},{canReadEvidence:false}]){
  const p=page(developmentDemo(),opts)
  assert.equal(p.canSimulate,false)
  assert.ok(move(p,'fail').actionReason)
 }
 const denied=page(developmentDemo(),{canReadEvidence:false,criterion:'AC-1'})
 assert.deepEqual(denied.selected.assessments[0].current,[])
 assert.equal(denied.actions.quality,null)
 assert.doesNotMatch(JSON.stringify(denied),/WEB-PROOF|MOBILE-FIRST-PROOF/)
 const m=developmentDemo()
 delete m.cases
 m.studioDetails={cases:'later'}
 const pending=page(m)
 assert.equal(pending.state,'pending')
 assert.equal(pending.summary.passed,null)
 assert.equal(pending.summary.unmapped,null)
})

test('D10-T09 several linked tasks require explicit choice, and unbound runs do not substitute for a report',()=>{
 const m=developmentDemo()
 m.tasks.find(t=>t.id==='T04').criterionIds=['AC-1']
 const p=page(m,{criterion:'AC-1'})
 assert.equal(p.selected.repairLinks.length,2)
 assert.equal(p.actions.task,null)
 assert.equal(p.actions.implementation,null)
 delete m.content.environmentResults.find(r=>r.caseId==='TC-1').runId
 const a=criterion(page(m),'AC-1')
 assert.equal(a.state,'Needs review')
 assert.ok(a.assessments[0].limits.some(x=>x.code==='missing-run'))
})
