import assert from 'node:assert/strict'
import test from 'node:test'
import {planFixture,bytes} from './goal-fixture.mjs'
import {loadProject,projectCommand} from './project-workflow.mjs'
import {fence} from './project.mjs'
import {persist} from './content-index.mjs'
import {stackTrace} from './full-stack.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'

function draftPlan(t){
 const f=planFixture(t)
 f.put('product',{
  roles:[{id:'ROLE-OWNER',name:'Author'},{id:'ROLE-OTHER',name:'Other account'}],
  features:[{id:'FEAT-001',name:'Private notes',roleIds:['ROLE-OWNER']}],
  requirements:[{id:'REQ-001',featureId:'FEAT-001',text:'Resume a private draft after reopening the app.'}],
  criteria:[{id:'AC-OPEN',requirementId:'REQ-001',text:'Only its owner can read the last saved draft.'},
   {id:'AC-DENY',requirementId:'REQ-001',text:'An unrelated account receives no draft data.'}]})
 const criteria=['AC-OPEN','AC-DENY']
 f.tasks.forEach((task,i)=>{
  task.name=i?'Deny access to other accounts':'Resume the saved draft'
  task.steps[0].name=i?'Check the denial response contains no text':'Retrieve the draft after verifying ownership'
  task.criterionIds=[criteria[i]]
  task.relatedIds=['SCR-001','API-READ']
 })
 f.put('delivery',{tasks:f.tasks})
 writeFileSync(join(f.dir,'02-plan.md'),'# Draft access\n\n~~~mermaid\nflowchart TD\n A[TASK-001] --> B[TASK-002]\n~~~\n\nTASK-001 verify ownership and resume. TASK-002 verify denial without content.')
 writeFileSync(join(f.room,'experience.md'),fence('canvas',[{id:'SCR-001',name:'Draft',route:'/draft',
  featureIds:['FEAT-001'],actions:[{id:'ACT-OPEN',label:'Resume',to:'SCR-001'}]}]))
 f.put('engineering',{services:[{id:'SVC-NOTES',name:'Notes'}],entities:[{id:'DB-NOTES',name:'Notes table'}],
  endpoints:[{id:'API-READ',name:'Read draft',kind:'api',method:'GET',path:'/drafts/:id',
   actionIds:['ACT-OPEN'],featureIds:['FEAT-001'],criterionIds:criteria,serviceId:'SVC-NOTES',entityIds:['DB-NOTES'],
   access:'Owner only',contract:'Return saved text only to the owner.'}]})
 f.put('validation',{cases:criteria.map((id,i)=>({id:'TC-'+i,name:id,criterionIds:[id],targetId:'API-READ',kind:'api',
  expected:i?'Denied without content':'Latest saved text'}))})
 return f
}
test('36-11 an authorized read and denied read map to criteria, contracts, work and tests before implementation',t=>{
 const f=draftPlan(t),before=bytes(f.root)
 const {m,inv}=loadProject(f.room)
 const report=projectCommand(['check',f.root,'--plan','--change',f.id]).workflow
 assert.equal(report.status,'ready')
 for(const id of ['AC-OPEN','AC-DENY']){
  const req=inv.nodes.get(inv.nodes.get(id).item.requirementId)
  assert.equal(req.item.featureId,'FEAT-001')
  const task=m.tasks.find(t=>t.criterionIds.includes(id))
  const tc=m.cases.find(c=>c.criterionIds.includes(id))
  assert.ok(task.relatedIds.includes(tc.targetId))
  assert.ok(inv.nodes.get(tc.targetId).item.criterionIds.includes(id))
  assert.ok(report.roadmap.some(row=>row.criteria.includes(id)))
 }
 assert.notEqual(m.cases[0].expected,m.cases[1].expected)
 assert.deepEqual(m.content.verifiedCriteria,[])
 assert.deepEqual(bytes(f.root),before)
})

test('reordered task input keeps criterion ownership but a circular plan cannot start',t=>{
 const f=draftPlan(t)
 const check=()=>projectCommand(['check',f.root,'--plan','--change',f.id]).workflow
 const initial=check()
 f.put('delivery',{tasks:[...f.tasks].reverse()})
 assert.deepEqual(check().roadmap,initial.roadmap)
 f.tasks[0].depends=[f.tasks[1].id]
 f.put('delivery',{tasks:f.tasks})
 const before=bytes(f.root)
 assert.throws(check,/siklus|cyclic|cycle/i)
 assert.deepEqual(bytes(f.root),before)
})

test('planning preflight names an unowned criterion and never grants authority by stage',t=>{
 const f=draftPlan(t)
 const check=()=>projectCommand(['check',f.root,'--plan','--change',f.id]).workflow
 writeFileSync(join(f.dir,'01-proposal.md'),'# Access\n\nStatus: Planned\n\nFEAT-001 REQ-001. Planning only.')
 const initial=check()
 assert.equal(initial.status,'ready')
 assert.match(initial.scope,/authorization separately/)
 f.tasks[1].criterionIds=['AC-OPEN']
 f.put('delivery',{tasks:f.tasks})
 const missing=check()
 assert.notEqual(missing.status,'ready')
 assert.ok(missing.checks.some(c=>c.status!=='ready'&&c.ids.includes('AC-DENY')))
 writeFileSync(join(f.dir,'02-plan.md'),'# Steps\n\nTASK-001 then TASK-002')
 assert.ok(check().outstanding.includes('plan-flow'))
})

test('revised routes and contracts reach the map before index sync without inheriting verification',t=>{
 const f=draftPlan(t),load=()=>loadProject(f.room)
 const sync=({input,inv})=>persist(input.root,inv,inv.project)
 const first=load()
 writeFileSync(join(f.room,'proof.txt'),'Synthetic local checks')
 f.put('validation',{testing:{revision:'r1'},cases:first.m.cases,
  evidence:['API-READ','SCR-001'].map(targetId=>({id:'EV-'+targetId,targetId,kind:'integration',
   revision:'r1',environment:'local',ref:'proof.txt',at:'2026-01-01T00:00:00Z',fingerprint:first.inv.fingerprints[targetId]}))})
 const before=load()
 for(const e of before.m.evidence)assert.equal(before.m.content.evidenceState[e.id],'Valid')
 assert.equal(before.m.evidence.length,2)
 sync(before)
 for(const [file,from,to] of [['experience','/draft','/notes'],['engineering','/drafts/:id','/notes/:id']]){
  const path=join(f.room,file+'.md')
  writeFileSync(path,readFileSync(path,'utf8').replace(from,to).replace('Return saved text','Return last saved version'))
 }
 const changed=load()
 for(const id of ['API-READ','SCR-001']){
  assert.ok(changed.delta.changed.includes(id))
  assert.notEqual(changed.inv.fingerprints[id],before.inv.fingerprints[id])
 }
 const map=({m,inv})=>stackTrace(m,inv,'API-READ')
 assert.equal(map(changed).operations.find(x=>x.id==='API-READ').path,'/notes/:id')
 assert.equal(map(changed).nodes.find(x=>x.id==='SCR-001').route,'/notes')
 assert.match(changed.m.endpoints[0].contract,/last saved version/)
 sync(changed)
 const current=load()
 assert.deepEqual(current.delta.changed,[])
 assert.deepEqual(map(current),map(changed))
 for(const e of before.m.evidence)for(const v of [changed,current]){
  assert.ok(v.m.content.evidenceState[e.id])
  assert.notEqual(v.m.content.evidenceState[e.id],'Valid')
 }
 assert.deepEqual(current.m.content.verifiedCriteria,[])
})
