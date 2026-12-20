import test from 'node:test'
import assert from 'node:assert/strict'
import {readdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {fence} from './project.mjs'
import {projectCommand} from './project-workflow.mjs'
import {planFixture} from './goal-fixture.mjs'
import {recordedPhase} from './goal-outcome-fixture.mjs'

function plan(t,options={}){
 const {root,id}=planFixture(t,options)
 const before=readdirSync(root,{recursive:true})
 const args=options.small?['--feature','FEAT-001','--scale','small']:['--change',id,'--scale','substantial']
 const result=projectCommand(['check',root,'--plan',...args])
 assert.deepEqual(readdirSync(root,{recursive:true}),before)
 return result.workflow
}
test('planned work can start before implementation, evidence or a final review exists',t=>{
 const w=plan(t)
 assert.deepEqual(w.outstanding,[])
 assert.equal(w.status,'ready')
 assert.equal(w.roadmap[1].phase,'Phase 2')
 assert.deepEqual(w.roadmap[0].relatedIds,['SCR-001'])
 assert.equal(plan(t,{small:true}).status,'ready')
})
test('preflight spots missing criteria, scope, map, invalid dependency order and missing transition tests',t=>{
 for(const [input,key] of [[{stage:'Draft'},'recorded-scope'],[{noPlan:true},'plan-flow'],[{missing:'criterionIds'},'roadmap'],
  [{missing:'relatedIds'},'visual-mapping'],[{reverse:true},'plan-mapping'],[{replacement:true},'replacement-tests']]){
  const report=plan(t,input)
  assert.ok(report.outstanding.includes(key),key+' '+JSON.stringify(report.outstanding))
 }
})

const preflight=({root,id})=>projectCommand(['check',root,'--plan','--change',id,'--scale','substantial']).workflow
test('dependency order drives both the plan and the next phase despite reversed Delivery storage',t=>{
 const f=planFixture(t)
 f.put('delivery',{tasks:f.tasks.reverse()})
 const result=preflight(f)
 assert.equal(result.status,'ready')
 assert.deepEqual(result.roadmap.map(r=>r.id),['TASK-001','TASK-002'])
 assert.match(result.checks.find(c=>c.code==='plan-mapping').message,/dependency/)
 const second=recordedPhase(t,{second:'Planned'})
 second.put('delivery',{tasks:second.tasks.reverse()})
 const phase=second.check()
 assert.equal(phase.status,'ready')
 assert.equal(phase.next.status,'ready')
 assert.equal(phase.next.milestone,'Phase 2')
})
test('an unexplained order conflict or interleaved phase in the written plan needs review',t=>{
 const f=planFixture(t)
 delete f.tasks[1].depends
 f.put('delivery',{tasks:[...f.tasks].reverse()})
 assert.ok(preflight(f).outstanding.includes('plan-mapping'))
 f.tasks.push({...f.tasks[0],id:'TASK-003',depends:['TASK-002']})
 f.put('delivery',{tasks:f.tasks})
 writeFileSync(join(f.dir,'02-plan.md'),'# Work\n\n~~~mermaid\nflowchart TD\n A[TASK-001] --> B[TASK-002] --> C[TASK-003]\n~~~\n\nTASK-001 then TASK-002 then TASK-003.')
 assert.ok(preflight(f).outstanding.includes('plan-mapping'))
 // Task order itself is acyclic but phase 2 now depends on phase 1 and vice versa.
 f.tasks[1].depends=['TASK-001']
 f.put('delivery',{tasks:f.tasks})
 assert.match(preflight(f).checks.find(c=>c.code==='plan-mapping').message,/dependencies/)
})
test('cancelled steps cannot establish an active work plan',t=>{
 const f=planFixture(t)
 f.tasks[0].steps[0].status='Cancelled'
 f.put('delivery',{tasks:f.tasks})
 assert.ok(preflight(f).outstanding.includes('roadmap'))
 f.tasks[0].steps.push({id:'NEW',name:'Replace',status:'Planned'})
 f.put('delivery',{tasks:f.tasks})
 const report=preflight(f)
 assert.equal(report.status,'ready')
 assert.deepEqual(report.roadmap[0].steps,[{name:'Replace',status:'Planned'}])
})
test('screen ownership is independent of task declarations, shared services do not merge unrelated screens',t=>{
 const f=planFixture(t)
 const features=[{id:'FEAT-001',name:'Search'},{id:'FEAT-002',name:'Other'}]
 const product={features,requirements:[{id:'REQ-001',text:'Find',featureId:'FEAT-001'}],
  criteria:[{id:'AC-001',text:'Matching records',requirementId:'REQ-001'}]}
 f.put('product',product)
 writeFileSync(join(f.room,'experience.md'),fence('canvas',features.map((feature,i)=>({
  id:'SCR-00'+(i+1),name:feature.name,featureIds:[feature.id]}))))
 f.put('engineering',{services:[{id:'SVC',name:'Shared'}],endpoints:features.map((feature,i)=>({
  id:'EP-'+i,name:feature.name,kind:'local',handler:'load'+i,serviceId:'SVC',featureIds:[feature.id]}))})
 function related(...refs){
  for(const task of f.tasks)task.relatedIds=refs
  f.put('delivery',{tasks:f.tasks})
  return preflight(f)
 }
 assert.ok(related('SCR-002').outstanding.includes('visual-mapping'))
 assert.ok(related('SCR-001','SCR-002').outstanding.includes('visual-mapping'))
 assert.equal(related('SVC','EP-0').status,'ready')
 assert.ok(related('EP-1').outstanding.includes('visual-mapping'))
 features[0].dependsOn=['FEAT-002']
 f.put('product',product)
 assert.equal(related('SCR-002').status,'ready')
})
