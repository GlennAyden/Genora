import test from 'node:test'
import assert from 'node:assert/strict'
import {developmentData,developmentDemo,implementationDemoModel,selectImplementation} from './development-data.mjs'

const data=(model,opts={})=>developmentData(model,{mode:'demo',page:'implementation',change:'CHG-001',...opts})
const page=(model=developmentDemo(),opts)=>data(model,opts).implementation
const move=(p,action,opts={})=>selectImplementation(p,{action,attemptId:p.selectedAttemptId,taskId:p.focus?.taskId,baseRevision:p.revision,...opts})
const sequence=(p,...actions)=>actions.reduce((current,action)=>{
 const next=move(current,action)
 assert.equal(next.actionReason,null,action+' · '+next.actionReason)
 return next
},p)
const review=m=>sequence(page(m),'step4','finish','retest','review')
const row=(p,id)=>p.execution.find(t=>t.taskId===id)
const active=(p,id)=>p.attempts.find(a=>a.id===id)
const milestone=(p,id)=>p.groups.find(g=>g.id===id)

test('D09-T01 development scope, focus and task destinations reuse the same delivery identities',()=>{
 const m=developmentDemo(),before=structuredClone(m)
 const {implementation:p,roadmap}=data(m)
 assert.equal(p.stage,'repair')
 assert.deepEqual(p.scope.progress,roadmap.summary.progress)
 assert.deepEqual([p.scope.progress.done,p.scope.progress.total,p.scope.remaining],[6,10,4])
 assert.deepEqual(p.execution.map(t=>t.taskId),p.scope.taskIds)
 assert.deepEqual(p.scope.ungroupedIds,['T10'])
 assert.deepEqual(p.groups,roadmap.groups)
 assert.deepEqual([p.focus.taskId,p.focus.stepId,p.focus.stepLabel,p.focus.stepPosition,p.focus.stepTotal,p.focus.attemptId],
  ['T07','S3','Connect mobile client',3,4,'02'])
 assert.deepEqual(p.actions.allTasks.params,{change:'CHG-001',mode:'list'})
 assert.equal(p.actions.planning.page,'planning')
 assert.deepEqual(p.actions.task.params,{change:'CHG-001',task:'T07',attempt:'02'})
 assert.equal(p.detail.reproduction.caseId,'TC-2')
 assert.equal(p.detail.reproduction.criterionId,'AC-2')
 assert.deepEqual(row(p,'T08').blockedBy,[{kind:'task',id:'T07'}])
 assert.equal(row(p,'T07').lastResult,null)
 for(const t of p.execution){
  const d=data(m,{...t.destination.params,page:'task-detail'}).taskDetail
  assert.equal(d.task.id,t.taskId)
  assert.equal(d.selectedAttemptId,t.attemptId)
 }
 assert.deepEqual(m,before)
})

test('D09-T02 inspecting r17 never transfers the first failure or its steps to r18',()=>{
 const p=page()
 const old=move(p,'attempt',{attemptId:'01'})
 assert.equal(old.historical,true)
 assert.equal(old.stage,'repair')
 assert.deepEqual(old.comparison,{expected:'02:14',actual:'01:48',deltaSeconds:26,revision:'r17'})
 assert.equal(old.actions.task.params.attempt,'01')
 assert.equal(old.focus.stepPosition,null)
 assert.equal(old.canSimulate,false)
 assert.ok(move(old,'finish').actionReason)
 assert.equal(move(old,'repair').selectedAttemptId,'02')
 assert.equal(p.comparison.actual,null)
 assert.equal(p.repairs.find(r=>r.taskId==='T07').failed[0].runId,'MOBILE-FIRST')
 assert.equal(p.batch.length,0)
})

test('D09-T03 pause, resume and finished steps cannot skip retest or grant readiness',()=>{
 const paused=sequence(page(),'pause')
 assert.equal(paused.stage,'paused')
 assert.ok(move(paused,'step4').actionReason)
 const finalStep=sequence(paused,'resume','step4')
 assert.equal(finalStep.focus.stepPosition,4)
 const finished=sequence(finalStep,'finish')
 assert.ok(finished.steps.every(s=>s.status==='Done'))
 assert.ok(finished.detail.completion.checks.some(c=>c.code==='proof'))
 assert.ok(move(finished,'confirm').actionReason)
 assert.ok(move(finished,'review').actionReason)
 assert.equal(finished.scope.progress.done,6)
 assert.equal(row(finished,'T08').available,false)
})

test('D09-T04 only confirmed review updates progress, milestone, dependent and the shared in-memory model',()=>{
 const m=developmentDemo(),before=structuredClone(m)
 assert.strictEqual(implementationDemoModel(m,null),m)
 const p=review(m)
 assert.equal(p.reviewPreview.canConfirm,true)
 assert.equal(p.reviewPreview.progress.done,7)
 assert.equal(p.reviewPreview.milestoneProgress.done,4)
 assert.deepEqual(p.reviewPreview.readyTaskIds,['T08'])
 const cancelled=sequence(p,'cancel')
 assert.equal(cancelled.scope.progress.done,6)
 assert.equal(row(cancelled,'T08').available,false)
 const done=sequence(cancelled,'review','confirm')
 assert.deepEqual([done.scope.progress.done,done.scope.remaining],[7,3])
 assert.equal(milestone(done,'M02').progress.done,4)
 assert.equal(row(done,'T08').label,'Ready')
 assert.equal(row(done,'T08').available,true)
 const derived=implementationDemoModel(m,done.selection)
 const linked=data(derived,{page:'task-detail',task:'T08'})
 assert.equal(linked.taskDetail.detail.available,true)
 assert.equal(linked.roadmap.summary.progress.done,7)
 assert.equal(linked.overview.projectProgress.done,12)
 assert.equal(linked.planning.work.progress.done,7)
 assert.equal(linked.planning.blocker,null)
 assert.equal(linked.planning.workstreams.find(s=>s.kind==='start').summary,'T08 is ready')
 assert.deepEqual(m,before)
})

test('D09-T05 Mobile retest has its own evidence, keeps AC-101 open and never completes the goal',()=>{
 const m=developmentDemo(),p=sequence(page(m),'step4','finish','retest')
 assert.equal(p.comparison.actual,'02:14')
 assert.equal(p.comparison.deltaSeconds,0)
 assert.equal(active(p,'02').proofs[0].validity,'current')
 assert.equal(active(p,'01').proofs[0].historical,true)
 assert.deepEqual(p.goal,{passed:3,total:4,openIds:['AC-101']})
 assert.equal(p.actions.validation.page,'final-validation')
 assert.deepEqual(p.actions.validation.params,{change:'CHG-001',criterion:'AC-2',target:'mobile'})
 assert.equal(p.scope.progress.done,6)
 const d=data(implementationDemoModel(m,p.selection),{page:'final-validation'})
 assert.match(d.planning.holdReason,/retest passed/)
 assert.equal(d.planning.blocker.taskId,'T08')
 assert.equal(d.requirements.coverage.passed,3)
 assert.deepEqual(d.implementation.goal,p.goal)
})

test('D09-T06 reopening again isolates r19, preserves r17 and r18 and resets without mutating the base',()=>{
 const m=developmentDemo(),p=sequence(review(m),'confirm','reopen')
 assert.equal(p.stage,'reopened')
 assert.equal(p.scope.progress.done,6)
 assert.equal(p.revision,'r19')
 assert.equal(p.actions.task.params.attempt,'03')
 assert.equal(row(p,'T08').available,false)
 assert.equal(row(p,'T07').lastResult,null)
 assert.deepEqual(p.attempts.map(a=>[a.id,a.current,a.comparison.actual]),[['01',false,'01:48'],['02',false,'02:14'],['03',true,null]])
 const d=data(implementationDemoModel(m,p.selection),{page:'task-detail',task:'T07',attempt:'03'}).taskDetail
 assert.deepEqual(active(d,'03').proofs,[])
 assert.equal(active(d,'02').proofs[0].historical,true)
 assert.equal(d.latestAttemptId,'03')
 const plan=data(implementationDemoModel(m,p.selection),{page:'planning'}).planning
 assert.match(plan.holdReason,/r19/)
 assert.match(plan.holdShort,/new Mobile evidence/)
 assert.doesNotMatch(plan.holdReason,/resumed too early|failed/)
 assert.equal(plan.blocker.taskId,'T08')
 assert.equal(plan.actions.implementation.params.attempt,'03')
 const reset=sequence(p,'reset')
 assert.equal(reset.stage,'repair')
 assert.equal(reset.revision,'r18')
 assert.equal(reset.attempts.length,2)
 assert.equal(m.content.revision,'r18')
})

test('D09-T07 stale confirmations and foreign demo state do not change a task',()=>{
 const m=developmentDemo(),p=review(m)
 for(const wrong of [{taskId:'T08'},{baseRevision:'r17'},{attemptId:'01'},{attemptId:null}]){
  const result=move(p,'confirm',wrong)
  assert.ok(result.actionReason)
  assert.strictEqual(result.selection,p.selection)
  assert.equal(result.scope.progress.done,6)
 }
 const done=sequence(p,'confirm'),other=developmentDemo()
 assert.strictEqual(implementationDemoModel(other,done.selection),other)
 assert.strictEqual(implementationDemoModel(m,{...done.selection}),m)
 const copy=structuredClone(m)
 assert.strictEqual(implementationDemoModel(copy,done.selection),copy)
 for(const opts of [{offline:true},{readOnly:true},{canEdit:false},{mode:'static'},{canReadEvidence:false}]){
  const denied=page(m,opts)
  assert.equal(denied.canSimulate,false)
  assert.ok(move(denied,'step4').actionReason)
 }
})

test('D09-T08 reject ambiguous scope, target mismatches, attempts from another task, and denied evidence',()=>{
 const m=developmentDemo()
 for(const opts of [{change:'missing'},{change:'CHG-002',task:'T07'},{task:'T08',attempt:'02'},{attempt:'01'},{task:'T07',attempt:'bad'}]){
  const p=page(m,opts)
  assert.equal(p.focus,null)
  assert.equal(p.actions.task,null)
 }
 const hidden=page(m,{canReadEvidence:false})
 assert.deepEqual(hidden.repairs,[])
 assert.deepEqual(hidden.batch,[])
 assert.equal(hidden.comparison,null)
 assert.doesNotMatch(JSON.stringify(hidden),/MOBILE-FIRST|01:48/)
 m.tasks.find(t=>t.id==='T07').attempts[1].platformId='web'
 assert.equal(page(m).focus,null)
})

test('D09-T09 legacy tasks without attempts, archived records and pending snapshots are not promoted',()=>{
 const m={id:'existing',content:{revision:'a',changePages:{items:[{id:'job',title:'Legacy',taskIds:['t','old'],activeTaskId:'t'}]}},
  tasks:[{id:'t',status:'Planned',steps:['First','Second']},{id:'old',status:'Cancelled'}]}
 const p=page(m,{change:'job',mode:'static'})
 assert.equal(p.example,false)
 assert.equal(p.focus.stepPosition,null)
 assert.equal(p.latestAttemptId,null)
 assert.equal(p.scope.progress.total,1)
 assert.equal(p.execution.length,2)
 assert.equal(row(p,'old').destination.params.task,'old')
 assert.deepEqual(p.batch,[])
 assert.equal(p.reviewPreview,null)
 m.studioDetails={tasks:true}
 assert.equal(page(m,{change:'job'}).state,'pending')
})
