import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {featureHandoff} from './project-handoff.mjs'
import {changeCompliance} from './workflow-change.mjs'
import {projectCommand,loadProject} from './project-workflow.mjs'
import {tokens} from './context-lib.mjs'
import {recordedPhase,recordGoal} from './goal-outcome-fixture.mjs'

const handoff=(root,id,...args)=>projectCommand(['handoff',root,'--id',id,...args])

test('the next dependency-ready task reaches a new session without conferring permission',t=>{
 const {root,id}=recordedPhase(t,{second:'Planned'})
 const {continuation,records}=handoff(root,id,'--budget','3000')
 const next=records.find(r=>r.id==='TASK-002')
 assert.match(next.steps[0].name,/Review search results/)
 assert.deepEqual(continuation.phases[0].next.availableTaskIds,['TASK-002'])
 assert.equal(continuation.authority,'none')
})

test('an exact change ID resumes from project evidence, with the next phase and task details scoped',t=>{
 const {root,room,id,dir,feature}=recordedPhase(t)
 const proposal=join(dir,'01-proposal.md')
 writeFileSync(proposal,readFileSync(proposal,'utf8')+'\n\n## Deferred\n\nAuthorization: DO_NOT_EXPORT\n')
 const paths=readdirSync(room,{recursive:true}).sort()
 const packet=handoff(root,id,'--budget','2000')
 assert.equal(packet.records[0].type,'changes')
 assert.equal(packet.records[0].id,id)
 assert.equal(packet.continuation.authority,'none')
 assert.ok(packet.continuation.decisionSources[0].documents.length)
 assert.equal(packet.continuation.phases[0].next.status,'blocked')
 assert.equal(packet.continuation.phases[0].next.milestone,'Phase 2')
 assert.equal(packet.records.find(r=>r.id==='TASK-002').steps[0].id,'STEP-2')
 assert.doesNotMatch(JSON.stringify(packet),/DO_NOT_EXPORT/)
 assert.deepEqual(readdirSync(room,{recursive:true}).sort(),paths)
 const other=handoff(root,feature,'--since',packet.revision)
 assert.equal(other.stale,false)
 assert.ok(other.continuation.phases.some(p=>p.changeId===id))
 const scoped=handoff(root,'TASK-001')
 assert.equal(scoped.continuation.phases.length,1)
 assert.equal(scoped.continuation.phases[0].milestone,'Phase 1')
 const compact=handoff(root,id,'--budget','384')
 assert.equal(compact.records[0].id,id)
 assert.equal(compact.usedTokens,tokens(JSON.stringify(compact)))
 assert.ok(compact.usedTokens<=384)
 assert.throws(()=>handoff(root,'CHG-009'),/Unknown record ID/)
})

test('a new host sees goal gaps even after all task checks passed, with a changed revision marked for review',t=>{
 const {root,id,v,outcome,save}=recordedPhase(t,{complete:true})
 const first=handoff(root,id)
 assert.equal(first.continuation.phases[0].goal.status,'unknown')
 v.testing.outcomes.push({...outcome,stage:'goal',milestone:undefined,at:'2026-01-02T03:00:00Z',
   verdict:'gap',summary:'password: HIDDEN_VALUE'})
 save()
 const latest=handoff(root,id,'--since',first.revision)
 assert.equal(latest.stale,true)
 assert.equal(latest.continuation.phases[0].goal.status,'blocked')
 assert.doesNotMatch(JSON.stringify(latest),/HIDDEN_VALUE/)
})

test('35-05 handoff resolves a unique package alias and rejects ambiguity',t=>{
 const {root,room,id}=recordedPhase(t)
 assert.equal(handoff(root,'CHG-001').id,id)
 assert.equal(handoff(root,id.toUpperCase()).id,id)
 const dir=join(room,'changes','CHG-001-secondary')
 mkdirSync(dir)
 writeFileSync(join(dir,'01-proposal.md'),'# Other\n\nIndependent scope.')
 assert.throws(()=>handoff(root,'CHG-001'),/ambigu/i)
 assert.equal(handoff(root,id).id,id)
})

test('35-05 a partial document projection cannot establish a unique short alias',t=>{
 const {room,id}=recordedPhase(t)
 const {m,inv}=loadProject(room)
 inv.docs.push({id:'DOC-limited',path:'changes/CHG-001-hidden/01-proposal.md'})
 assert.throws(()=>featureHandoff(m,inv,{id:'CHG-001'}),/Incomplete/)
 assert.equal(changeCompliance(m,inv,{changeId:'CHG-001'}).checks.find(x=>x.code==='change-scope').status,'blocked')
 assert.equal(featureHandoff(m,inv,{id}).continuation.limited,true)
})

test('36-04 bounded context keeps the same owner and does not invent a verdict after truncation',t=>{
 const f=recordedPhase(t,{complete:true})
 recordGoal(f,'gap')
 const packets=[384,1200,3400].map(budget=>handoff(f.root,f.id,'--budget',String(budget)))
 for(const p of packets){
  assert.equal(p.records[0].id,f.id)
  assert.equal(p.revision,packets[0].revision)
  assert.equal(p.continuation.authority,'none')
  assert.equal(p.usedTokens,tokens(JSON.stringify(p)))
  assert.ok(p.usedTokens<=p.budget)
  if(!p.continuation.phases?.length)assert.equal(p.continuation.limited,true)
  else assert.equal(p.continuation.phases[0].goal.status,'blocked')
  t.diagnostic(JSON.stringify([p.budget,p.usedTokens,p.omitted,p.continuation.limited||false,p.continuation.phases?.[0]?.goal?.status]))
 }
 assert.equal(packets[0].continuation.limited,true)
 assert.ok(packets[0].omitted>0)
 assert.equal(packets[0].records.length+packets[0].omitted,packets[2].records.length)
 assert.equal(packets[1].continuation.phases[0].goal.status,'blocked')
 assert.equal(packets[2].omitted,0)
 assert.equal(packets[2].continuation.phases[0].goal.status,'blocked')
})

test('a trimmed handoff cannot conceal a changed step when work resumes',t=>{
 const {root,id,put,tasks}=recordedPhase(t,{second:'Planned'})
 const first=handoff(root,id,'--budget','384')
 assert.ok(first.omitted||first.continuation.limited)
 tasks[0].steps[0].name='Search only approved records'
 put('delivery',{tasks})
 const revised=handoff(root,id,'--since',first.revision,'--budget','3000')
 assert.equal(revised.stale,true)
 assert.match(revised.scope,/Previous revision is stale/)
 const current=revised.continuation.phases[0]
 assert.ok(current.outstanding.includes('task-completion'))
 assert.notEqual(current.next.status,'ready')
 assert.equal(current.next.availableTaskIds,undefined)
 assert.equal(revised.records.find(r=>r.id==='TASK-001').steps[0].name,tasks[0].steps[0].name)
})
