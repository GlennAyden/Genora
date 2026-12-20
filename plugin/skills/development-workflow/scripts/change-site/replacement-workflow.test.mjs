import test from 'node:test'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {planFixture} from './goal-fixture.mjs'
import {recordedPhase,recordGoal,refreshProof} from './goal-outcome-fixture.mjs'
import {projectCommand} from './project-workflow.mjs'

const change={from:'src/old.ts',to:'src/current.ts',disposition:'remove',caseIds:['CASE-001']}

test('F5a: malformed source transitions cannot disappear between quality, phase, handoff and completion',t=>{
 for(const patch of [{disposition:'removed',caseIds:[]},{disposition:'removed'},{to:change.from}]){
  const f=recordedPhase(t,{complete:true,replacement:{...change,...patch}})
  recordGoal(f)
  const {quality,workflow}=projectCommand(['check',f.root,'--workflow','--change',f.id])
  const item=quality.replacements.items.find(x=>x.taskId===f.task.id)
  assert.equal(item.status,'review')
  assert.match(item.reason,/remove or retain|distinct symbols/)
  assert.notEqual(workflow.status,'ready')
  assert.ok(workflow.outstanding.some(key=>key.startsWith('replacement')))
  const phase=f.check()
  assert.notEqual(phase.status,'ready')
  assert.ok(phase.outstanding.includes('replacement'))
  const handoff=projectCommand(['handoff',f.root,'--id',f.id,'--budget','3400'])
  assert.equal(handoff.continuation.completedPhases,0)
  assert.notEqual(handoff.continuation.phases[0].status,'ready')
 }
})

test('F5b: plan review distinguishes identical paths from a scoped symbol transition and justified retention',t=>{
 const f=planFixture(t)
 f.put('validation',{cases:[{id:'CASE-001',name:'Check',expected:'Match',targetId:'SCR-001',criterionIds:['AC-001'],kind:'unit'}]})
 function check(spec){
  f.tasks[0].replacements=[spec]
  f.put('delivery',{tasks:f.tasks})
  return projectCommand(['check',f.root,'--plan','--change',f.id,'--scale','substantial']).workflow
 }
 for(const patch of [{to:change.from},{to:'src\\old.ts'},{disposition:'removed'},{disposition:'retain',reason:'TODO'}]){
  const result=check({...change,...patch})
  assert.notEqual(result.status,'ready')
  assert.ok(result.outstanding.some(key=>key.startsWith('replacement')))
 }
 for(const patch of [{from:'src/current.ts#legacy',to:'src/current.ts#save'},
  {disposition:'retain',reason:'The preceding desktop client still depends on this module.'}]){
  const result=check({...change,...patch})
  assert.equal(result.status,'ready',JSON.stringify(result.outstanding))
 }
})

test('35-05 a replacement outside the selected change does not block its documentation',t=>{
 const f=recordedPhase(t,{complete:true})
 recordGoal(f)
 const other={id:'TASK-002',name:'Unrelated',status:'Planned',replacements:[change]}
 f.put('delivery',{tasks:[f.task,other]})
 const inspect=(...args)=>projectCommand(['check',f.root,'--workflow',...args]).quality.issues.map(x=>x.code)
 assert.ok(inspect().includes('replacement-blocked'))
 assert.ok(!inspect('--change',f.id).includes('replacement-blocked'))
 f.task.depends=[other.id]
 f.put('delivery',{tasks:[f.task,other]})
 assert.ok(inspect('--change',f.id).includes('replacement-blocked'))
})

test('35-05 an unrelated batch cannot consume the selected handoff review budget',t=>{
 const f=recordedPhase(t,{complete:true,replacement:change})
 recordGoal(f)
 mkdirSync(join(f.root,'src'))
 writeFileSync(join(f.root,'src','current.ts'),'export function save(){}')
 const unrelated={id:'TASK-900',name:'Another change',status:'Planned',
  replacements:Array.from({length:64},(_,i)=>({...change,from:'src/prior'+i+'.ts'}))}
 f.put('delivery',{tasks:[unrelated,f.task]})
 const phase=f.check()
 const packet=projectCommand(['handoff',f.root,'--id','CHG-001','--budget','3400'])
 assert.equal(phase.checks.find(x=>x.code==='replacement').status,'ready')
 assert.deepEqual(packet.continuation.phases[0].outstanding,phase.outstanding)
 assert.equal(packet.continuation.phases[0].status,phase.status)
})

for(const count of [63,64,65]){
 test('35-19 task inspection reports exact inspected and remaining counts: '+count,t=>{
  const f=recordedPhase(t,{complete:true})
  recordGoal(f)
  mkdirSync(join(f.root,'src'))
  writeFileSync(join(f.root,'src','current.ts'),'export const value=1')
  f.task.replacements=Array.from({length:count},(_,i)=>({...change,from:'src/old'+i+'.ts'}))
  f.put('delivery',{tasks:f.tasks})
  refreshProof(f)
  const {quality}=projectCommand(['check',f.root,'--change',f.id])
  assert.deepEqual(quality.replacements.counts[f.task.id],{inspected:Math.min(64,count),remaining:Math.max(0,count-64)})
  assert.equal(quality.issues.some(x=>x.code==='replacement-incomplete'),count>64)
  const phase=f.check(),check=phase.checks.find(c=>c.code==='replacement')
  const packet=projectCommand(['handoff',f.root,'--id',f.id,'--budget','3400'])
  assert.equal(check.status,count>64?'review':'ready')
  if(count>64){
   assert.match(check.message,/64 replacements inspected. 1 remaining/)
   assert.equal(packet.continuation.phases[0].replacement,check.message)
   assert.ok(check.ids.includes(f.task.id))
   assert.equal(packet.continuation.completedPhases,0)
  }
 })
}

test('35-19 a completed shared prerequisite with unchecked replacements holds the phase',t=>{
 const f=recordedPhase(t,{complete:true})
 recordGoal(f)
 mkdirSync(join(f.root,'src'))
 writeFileSync(join(f.root,'src','current.ts'),'export const value=1')
 const dep={id:'TASK-900',name:'Shared',status:'Done',evidenceIds:['EV-D'],
  replacements:Array.from({length:65},(_,i)=>({...change,from:'src/old'+i+'.ts'}))}
 f.v.evidence.push({...f.v.evidence[0],id:'EV-D',targetId:dep.id})
 f.task.depends=[dep.id]
 f.put('delivery',{tasks:[f.task,dep]})
 refreshProof(f)
 const hold=f.check()
 assert.ok(hold.outstanding.includes('replacement-dependency'))
 assert.notEqual(hold.next.status,'final')
 dep.replacements.pop()
 f.put('delivery',{tasks:[f.task,dep]})
 refreshProof(f)
 assert.equal(f.check().status,'ready')
})
