import test from 'node:test'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {mkdirSync,writeFileSync} from 'node:fs'
import {recordedPhase} from './goal-outcome-fixture.mjs'
import {phaseReviews} from './phase-review.mjs'

test('completion, current integration and availability of the next phase are separate decisions',t=>{
 const {check,v,save,outcome}=recordedPhase(t,{review:false})
 assert.ok(check().outstanding.includes('phase-integration'))
 v.testing.outcomes.push(outcome);save()
 const phase=check()
 assert.deepEqual(phase.outstanding,[])
 assert.equal(phase.next.status,'blocked')
 assert.equal(phase.next.milestone,'Phase 2')
 assert.equal(check('Phase 2').status,'blocked')
 assert.throws(()=>check('missing'),/Unknown/)
 assert.deepEqual(phaseReviews({tasks:[]},{}),[])
})
test('reject stale outcomes, gaps, unit-only evidence and failed integration without mutating history',t=>{
 const {check,save,v,outcome}=recordedPhase(t,{second:'Planned'})
 assert.equal(check().next.status,'ready')
 for(const patch of [{revision:'previous'},{at:'2025-03-03T12:00:00Z'},{verdict:'gap'},{caseIds:['CASE-001']},{caseIds:['missing']}]){
  v.testing.outcomes=[{...outcome,...patch}];save()
  assert.ok(check().outstanding.includes('phase-integration'))
 }
 v.testing.outcomes=[outcome];v.runs[1].result='failed';save()
 assert.equal(check().status,'blocked')
})
test('cleanup requires a real replacement, no stale import and a mapped regression case',t=>{
 const spec={from:'src/obsolete.js',to:'src/current.js',disposition:'remove',caseIds:['CASE-001']}
 const {root,tasks,put,check}=recordedPhase(t,{replacement:spec})
 mkdirSync(join(root,'src'))
 const source=join(root,'src/current.js')
 assert.ok(check().outstanding.includes('replacement'))
 writeFileSync(source,"import './obsolete.js'")
 assert.ok(check().outstanding.includes('replacement'))
 writeFileSync(source,'export const current=1')
 assert.equal(check().checks.find(r=>r.code==='replacement').status,'ready')
 spec.caseIds=[];put('delivery',{tasks})
 assert.ok(check().outstanding.includes('replacement'))
})

test('changes to a step invalidate earlier task proof even when status labels remain done',t=>{
 const {tasks,put,check}=recordedPhase(t)
 assert.equal(check().status,'ready')
 tasks[0].steps[0].name='New behavior requiring different validation'
 put('delivery',{tasks})
 const current=check()
 assert.ok(current.outstanding.includes('task-completion'))
 assert.ok(current.outstanding.includes('phase-records'))
})

test('a held prerequisite delays only its dependents in a mixed next phase',t=>{
 const f=recordedPhase(t)
 for(const n of [3,4]){
  f.tasks.push({...f.tasks[1],id:'TASK-00'+n,status:'Planned',depends:[n===3?'TASK-002':'TASK-001'],steps:[{id:'STEP-'+n,name:'Work'}]})
 }
 f.put('delivery',{tasks:f.tasks})
 writeFileSync(join(f.dir,'02-plan.md'),'# Steps\n\n~~~mermaid\nflowchart TD\n A[TASK-001] --> B[TASK-002] --> C[TASK-003]\n A --> D[TASK-004]\n~~~\n\nTASK-001 done. TASK-002 held. TASK-003 waits. TASK-004 independent.')
 const result=f.check(),{next}=result
 assert.equal(next.status,'ready',JSON.stringify(result.checks.filter(c=>result.outstanding.includes(c.code))))
 assert.deepEqual(next.taskIds,['TASK-002','TASK-003','TASK-004'])
 assert.deepEqual(next.availableTaskIds,['TASK-004'])
})
