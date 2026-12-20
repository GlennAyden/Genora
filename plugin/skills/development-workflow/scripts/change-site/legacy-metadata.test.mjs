import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {init,project,fence} from './project.mjs'
import {validate} from './validate.mjs'
import {loadProject,projectCommand} from './project-workflow.mjs'
import {recordedPhase,recordGoal} from './goal-outcome-fixture.mjs'

import {bytes} from './goal-fixture.mjs'
for(const [kind,value] of Object.entries({
 control:undefined,text:'Private legacy notes',object:{notes:'legacy'},list:[{label:'unstructured'}],
 external:['JIRA-77'],externalPath:['org/repo#77'],externalColon:['JIRA:77'],invalid:[{stage:'goal',verdict:'met'}]
})){
 test('35-04 schema 1 preserves source and distinguishes legacy metadata: '+kind,t=>{
  const root=mkdtempSync(join(tmpdir(),'metadata-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const room=join(root,'.room')
  init(room,'Example',[],()=>{})
  const task={id:'TASK-001',name:'Access',status:'Planned',milestone:'Phase 1'}
  const testing={}
  const external=kind.startsWith('external')
  if(external)task.relatedIds=value
  else if(kind!=='control')testing.outcomes=value
  for(const [file,obj] of [['delivery',{tasks:[task]}],['validation',{testing}]])
   writeFileSync(join(room,file+'.md'),'# Notes\n'+fence('data',obj))
  const before=bytes(root)
  if(kind!=='control')assert.throws(()=>validate(project(room).render()),/outcomes|relatedIds/)
  const {m,inv,input}=loadProject(room)
  const report=projectCommand(['check',root,'--workflow'])
  assert.equal(inv.warnings.some(s=>s.includes(external?'relatedIds':'testing.outcomes')),kind!=='control')
  assert.equal(report.quality.issues.some(x=>x.code==='metadata-compatibility'),kind!=='control')
  assert.notEqual(report.workflow.status,'ready')
  assert.deepEqual(input.model.testing,testing)
  assert.deepEqual(input.model.tasks,[task])
  assert.equal(m.testing.outcomes,undefined)
  if(external)assert.ok(!inv.links.some(l=>value.includes(l.to)))
  inv.verifySource()
  assert.deepEqual(bytes(root),before)
 })
}
test('35-04 mixed outcomes cannot certify completion through a partial interpretation',t=>{
 const f=recordedPhase(t,{complete:true})
 recordGoal(f)
 f.v.testing.outcomes.push({notes:'legacy'})
 f.save()
 const before=bytes(f.root)
 assert.notEqual(f.check().status,'ready')
 assert.deepEqual(bytes(f.root),before)
})
for(const external of ['JIRA-77','org/repo#77']){
 test('35-10 mixed links retain the known screen but do not infer clearance: '+external,t=>{
  const f=recordedPhase(t,{complete:true})
  recordGoal(f)
  f.task.relatedIds.push(external)
  f.put('delivery',{tasks:f.tasks})
  const before=bytes(f.root)
  const {input,m,inv}=loadProject(f.room)
  assert.deepEqual(input.model.tasks[0].relatedIds,['SCR-001',external])
  assert.deepEqual(m.tasks[0].relatedIds,['SCR-001'])
  assert.ok(inv.links.some(x=>x.from==='TASK-001'&&x.to==='SCR-001'))
  assert.ok(inv.compatibility.includes('TASK-001'))
  assert.ok(f.check().outstanding.includes('phase-records'))
  assert.ok(projectCommand(['check',f.root,'--change',f.id,'--plan']).workflow.outstanding.includes('visual-mapping'))
  assert.deepEqual(bytes(f.root),before)
 })
}
test('35-10 unsupported versions and broken core fields still fail without mutation',t=>{
 const f=recordedPhase(t)
 for(const fields of [{schemaVersion:2},{schemaVersion:1,capabilities:42}]){
  f.put('INDEX',{id:'PRJ-001',capabilities:[],...fields})
  const before=bytes(f.root)
  assert.throws(()=>loadProject(f.room))
  assert.deepEqual(bytes(f.root),before)
 }
})

import {phaseReviews,phaseRequired} from './phase-review.mjs'
import {taskStatus} from './task-state.mjs'
test('35-12 old milestones stay visible without opting into mandatory phase checks',t=>{
 const f=recordedPhase(t,{complete:true,review:false})
 delete f.task.criterionIds
 delete f.task.relatedIds
 f.put('delivery',{tasks:f.tasks})
 const {m,inv}=loadProject(f.room)
 assert.equal(m.tasks[0].milestone,'Phase 1')
 assert.deepEqual(phaseReviews(m,inv),[])
 assert.ok(!projectCommand(['check',f.root,'--change',f.id]).workflow.outstanding.includes('goal-outcome'))
 const packet=projectCommand(['handoff',f.root,'--id',f.id])
 assert.deepEqual(packet.continuation.phases,[])
})
test('35-12 task aliases are read-only and cancelled work cannot activate a phase',()=>{
 const t={id:'T',status:'Cancelled',featureIds:['F'],milestone:'P',criterionIds:['A'],relatedIds:['S']}
 const m={schemaVersion:1,testing:{outcomes:[{featureId:'F',stage:'goal'}]}}
 assert.equal(phaseRequired(m,[t]),false)
 for(const [status,expected] of [['To do','Planned'],['In Progress','In progress'],['Selesai','Done'],['Terhambat','Blocked']]){
  const row={...t,status}
  assert.equal(taskStatus(row),expected)
  assert.equal(phaseRequired(m,[row]),true)
  assert.equal(row.status,status)
 }
})

test('35-12 checking a feature uses the selected change for outcome-only activation',t=>{
 const f=recordedPhase(t,{complete:true})
 delete f.task.relatedIds
 f.put('delivery',{tasks:f.tasks})
 const report=()=>projectCommand(['check',f.root,'--workflow','--feature',f.feature]).workflow
 assert.deepEqual(report().changeIds,[f.id])
 assert.ok(report().outstanding.includes('goal-outcome'))
 const outcome=f.v.testing.outcomes[0]
 delete outcome.changeId
 outcome.featureId=f.feature
 f.save()
 assert.ok(!report().outstanding.includes('goal-outcome'))
 f.task.status='To do'
 f.task.relatedIds=['SCR-001']
 f.put('delivery',{tasks:f.tasks})
 f.v.testing.outcomes=[]
 f.save()
 assert.ok(report().outstanding.includes('goal-outcome'))
 f.task.status='Cancelled'
 f.put('delivery',{tasks:f.tasks})
 assert.ok(!report().outstanding.includes('goal-outcome'))
})

import {caseScope} from './workflow-case-scope.mjs'
test('35-12 a cancelled milestone does not opt a legacy label into assessment',()=>{
 const tasks=[{id:'ACTIVE',milestone:'P1',status:'Done'},{id:'DROPPED',milestone:'P2',status:'Cancelled'}]
 const m={schemaVersion:1,tasks,cases:[{id:'C1',targetId:'DROPPED'}],
  testing:{outcomes:[{changeId:'CHG-001',milestone:'P2',stage:'phase'}]}}
 assert.equal(phaseRequired(m,tasks,{changeId:'CHG-001'}),false)
 assert.equal(caseScope(m,{taskIds:['ACTIVE','DROPPED']}).required.size,0)
 m.testing.outcomes[0].milestone='P1'
 assert.equal(phaseRequired(m,tasks,{changeId:'CHG-001'}),true)
})

for(const kind of ['both','neither','missing-milestone','goal-milestone']){
 test('35-13 invalid outcome ownership cannot certify completion: '+kind,t=>{
  const f=recordedPhase(t,{complete:true})
  recordGoal(f)
  const [phase,goal]=f.v.testing.outcomes
  if(kind==='both')phase.featureId=f.feature
  if(kind==='neither')delete phase.changeId
  if(kind==='missing-milestone')delete phase.milestone
  if(kind==='goal-milestone')goal.milestone=f.task.milestone
  f.save()
  const before=bytes(f.root)
  assert.throws(()=>validate(project(f.room).render()),/owner/)
  const {inv}=loadProject(f.room)
  assert.ok(inv.warnings.some(x=>x.includes('testing.outcomes')))
  const p=f.check()
  assert.notEqual(p.goal?.status,'ready')
  assert.deepEqual(bytes(f.root),before)
 })
}
test('35-13 shared standalone tasks cannot borrow one feature assessment by array order',t=>{
 const f=recordedPhase(t)

 const root=mkdtempSync(join(tmpdir(),'shared-owners-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 const room=join(root,'.room')
 init(room,'Shared',[],()=>{})
 const fields=['FEAT-001','FEAT-002']
 const put=(name,data)=>writeFileSync(join(room,name+'.md'),fence('data',data))
 put('product',{features:fields.map(id=>({id,name:id})),
  requirements:fields.map((featureId,i)=>({id:'REQ-'+i,featureId,text:featureId})),
  criteria:fields.map((id,i)=>({id:'AC-'+i,text:id,requirementId:'REQ-'+i}))})
 writeFileSync(join(room,'experience.md'),fence('canvas',[{id:'SCR-001',name:'Shared',featureIds:fields}]))
 put('validation',{testing:{revision:'r2',outcomes:[{...f.outcome,changeId:undefined,featureId:f.feature}]}})
 for(const flip of [true,false])for(const reversed of [true,false]){
  const tasks=fields.map((_,i)=>({id:'TASK-'+i,name:'Task '+i,featureIds:reversed===!!i?fields:[...fields].reverse(),
   status:'Planned',relatedIds:['SCR-001'],criterionIds:['AC-'+i],milestone:'Phase 1'}))
  put('delivery',{tasks:flip?tasks.reverse():tasks})
  const before=bytes(root)
  const {m,inv}=loadProject(room)
  const reports=phaseReviews(m,inv)
  assert.equal(reports.length,1)
  const p=reports[0]
  const owner=p.checks.find(x=>x.code==='phase-integration')
  assert.deepEqual(owner.ids,fields)
  assert.equal(owner.status,'review')
  assert.notEqual(p.next.status,'ready')
  assert.deepEqual(bytes(root),before)
 }
})
