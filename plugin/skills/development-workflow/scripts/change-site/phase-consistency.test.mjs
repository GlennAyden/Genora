import assert from 'node:assert/strict'
import test from 'node:test'
import {writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {fence} from './project.mjs'
import {addFailedIntegration,recordedPhase,recordGoal,refreshProof} from './goal-outcome-fixture.mjs'
import {projectCommand} from './project-workflow.mjs'
import {phaseSummary} from './phase-ui.mjs'

function decisions(f){
 const report=projectCommand(['check',f.root,'--workflow','--change',f.id])
 const handoff=projectCommand(['handoff',f.root,'--id',f.id,'--budget','3400']).continuation
 const phase=f.check()
 const transferred=handoff.phases.find(row=>row.milestone===f.task.milestone)
 assert.equal(transferred.status,phase.status)
 assert.equal(transferred.next.status,phase.next.status)
 assert.equal(transferred.goal?.status,phase.goal?.status)
 return {phase,workflow:report.workflow,handoff,ui:phaseSummary(phase)}
}

test('F1: omitted failure on the same criterion and target blocks both completion and automatic continuation',t=>{
 for(const complete of [true,false]){
  const f=recordedPhase(t,{complete,second:'Planned'})
  if(complete)recordGoal(f)
  addFailedIntegration(f)
  const {phase,workflow,handoff,ui}=decisions(f)
  assert.equal(phase.status,'blocked')
  assert.equal(phase.goal,undefined)
  assert.notEqual(phase.next.status,'ready')
  assert.equal(handoff.completedPhases,0)
  assert.equal(workflow.status,'blocked')
  assert.ok(workflow.outstanding.includes('validation-batch'))
  assert.equal(ui.status,'blocked')
  assert.doesNotMatch(ui.forward,/verified|Ready/i)
  assert.ok(ui.open.some(c=>c.ids.includes('CASE-ADD')))
 }
})
test('a later explicit owner has priority even when two phases share a criterion',t=>{
 const f=recordedPhase(t,{second:'Planned'})
 addFailedIntegration(f,{owner:'TASK-002'})
 const {phase,workflow}=decisions(f)
 assert.equal(phase.status,'ready')
 assert.ok(!phase.caseIds.includes('CASE-ADD'))
 assert.equal(workflow.status,'blocked')
 assert.equal(f.check('Phase 2').status,'blocked')
})
test('F2: an integration test or artifact at or before task completion is not current',t=>{
 for(const stale of ['run','proof']){
  const f=recordedPhase(t,{complete:true})
  recordGoal(f)
  const end=f.v.testing.batches[0].completedAt
  if(stale==='run'){
   f.v.testing.batches[0].runIds=['RUN-1']
   f.v.runs[1].at='2026-01-01T00:00:00Z'
   f.v.evidence[2].at=f.v.runs[1].at
  }else f.v.evidence[2].at=end
  f.save()
  const {phase,workflow,handoff,ui}=decisions(f)
  assert.ok(phase.outstanding.includes('phase-integration'))
  assert.notEqual(workflow.status,'ready')
  assert.equal(handoff.completedPhases,0)
  assert.doesNotMatch(ui.forward,/verified/i)
 }
})
function integrationOnly(t,state){
 const f=recordedPhase(t,{complete:true})
 recordGoal(f)
 f.v.testing.batches[0].runIds=['RUN-2']
 f.v.runs=f.v.runs.filter(r=>r.caseId!=='CASE-001')
 f.v.cases=f.v.cases.filter(c=>c.id!=='CASE-001')
 if(state)f.v.testing.needs=[{featureId:f.feature,kind:'unit',criterionIds:['AC-001'],state,reason:'Policy for AC-001'}]
 refreshProof(f)
 return f
}
for(const state of ['required','not-created']){
 test('35-01 missing unit must prevent closure: '+state,t=>{
  const {phase,ui,handoff,workflow}=decisions(integrationOnly(t,state))
  assert.ok(workflow.outstanding.includes('validation-batch'))
  assert.notEqual(workflow.status,'ready')
  assert.deepEqual({phase:phase.status,missing:phase.outstanding.includes('validation-batch'),completed:handoff.completedPhases,
   goal:phase.goal?.status,verified:/verified/i.test(ui.forward)},
   {phase:'review',missing:true,completed:0,goal:undefined,verified:false})
 })
}
for(const state of [undefined,'not-applicable'])test('F2: a valid integration-only batch needs no artificial unit case: '+(state||'no policy'),t=>{
 const {phase,ui,handoff,workflow}=decisions(integrationOnly(t,state))
 assert.deepEqual(phase.outstanding,[])
 assert.equal(phase.goal.status,'ready')
 assert.equal(ui.forward,'Goal evidence verified')
 assert.equal(handoff.completedPhases,1)
 assert.ok(!workflow.outstanding.includes('validation-batch'))
})
test('a stale goal artifact from before phase verification cannot certify a later run',t=>{
 const f=recordedPhase(t,{complete:true})
 recordGoal(f)
 f.v.evidence.at(-1).at='2025-01-01T00:00:00Z'
 f.save()
 const {phase,ui,workflow}=decisions(f)
 assert.equal(phase.status,'ready')
 assert.equal(phase.goal.status,'review')
 assert.doesNotMatch(ui.forward,/verified/i)
 assert.ok(workflow.outstanding.includes('goal-outcome'))
})
test('defensive projection does not claim success for inconsistent cached data',()=>{
 const state={status:'ready',outstanding:['phase-integration'],checks:[{status:'blocked'}],goal:{status:'ready'}}
 for(const status of ['ready','final']){
  const ui=phaseSummary({...state,next:{status}})
  assert.doesNotMatch(ui.forward,/verified|Ready/i)
 }
})

for(const targetId of ['FEAT-001','SCR-001','FEAT-002']){
 test('35-02 blocking finding in scope: '+targetId,t=>{
  const f=recordedPhase(t,{complete:true})
  recordGoal(f)
  f.put('product',{features:[{id:f.feature,name:'Search'},{id:'FEAT-002',name:'Other'}],
   requirements:[{id:'REQ-001',text:'Search',featureId:f.feature},{id:'REQ-002',text:'Other',featureId:'FEAT-002'}],
   criteria:[{id:'AC-001',text:'Match',requirementId:'REQ-001'},{id:'AC-002',text:'Other',requirementId:'REQ-002'}]})
  f.v.findings=[{id:'FND-001',name:'Broken',severity:'Critical',priority:'P0',targetId,blocking:true,state:'Open'}]
  refreshProof(f)
  const {phase,workflow,handoff,ui}=decisions(f)
  const related=targetId!=='FEAT-002'
  assert.equal(phase.status,related?'blocked':'ready')
  assert.equal(handoff.completedPhases,related?0:1)
  assert.equal(phase.checks.some(x=>x.code==='regression'&&x.ids.includes('FND-001')),related)
  assert.equal(workflow.outstanding.includes('permanent-regression'),related)
  assert.equal(ui.forward==='Goal evidence verified',!related)
 })
}
for(const history of [false,'normal','reversed','same-revision','same-revision-reversed']){
 test('35-02/35-08 omitted failure stays in scope with previous owner history: '+history,t=>{
  const f=recordedPhase(t,{second:'Planned'})
  addFailedIntegration(f)
  if(history){
   const v=f.v,old={id:'OLD-EV',at:'2025-12-31T23:59:30Z',revision:history.startsWith('same-revision')?'r2':'r1'}
   v.evidence.push({...v.evidence.at(-1),...old})
   v.runs.push({...v.runs.at(-1),...old,id:'OLD-RUN',result:'passed',evidenceIds:[old.id]})
   v.testing.batches.push({id:'OLD-B',completedAt:'2025-12-31T23:59:00Z',revision:old.revision,taskIds:['TASK-002'],runIds:['OLD-RUN']})
   if(history.endsWith('reversed')){v.runs.reverse();v.testing.batches.reverse()}
   refreshProof(f)
  }
  const {phase,handoff,ui,workflow}=decisions(f)
  assert.equal(phase.status,'blocked')
  assert.equal(workflow.status,'blocked')
  assert.ok(workflow.outstanding.includes('validation-batch'))
  assert.ok(phase.caseIds.includes('CASE-ADD'))
  assert.ok(handoff.phases[0].outstanding.includes('validation-batch'))
  assert.ok(handoff.phases[0].issueIds.includes('CASE-ADD'))
  assert.ok(phase.checks.some(c=>c.code==='validation-batch'&&c.ids.includes('CASE-ADD')))
  assert.equal(handoff.completedPhases,0)
  assert.doesNotMatch(ui.forward,/verified|Ready/i)
 })
}

for(const first of [true,false]){
 test('35-03 contradictory integration results never depend on input order: '+first,t=>{
  const f=recordedPhase(t,{complete:true})
  recordGoal(f)
  const run={...f.v.runs[1],id:'RUN-4',result:'failed',evidenceIds:['EV-4']}
  f.v.evidence.push({...f.v.evidence[2],id:'EV-4'})
  f.v.runs[first?'unshift':'push'](run)
  refreshProof(f)
  const {phase,workflow,handoff,ui}=decisions(f)
  assert.equal(phase.status,'blocked')
  assert.equal(workflow.status,'blocked')
  assert.equal(handoff.completedPhases,0)
  assert.doesNotMatch(ui.forward,/verified/i)
  const batch=phase.checks.find(x=>x.code==='validation-batch')
  assert.ok(['RUN-2','RUN-4'].every(id=>batch.ids.includes(id)))
 })
}

test('35-03 an equivalent success outside the batch does not displace the declared run',t=>{
 const f=recordedPhase(t,{complete:true})
 recordGoal(f)
 f.v.runs.unshift({...f.v.runs[1],id:'EARLIER-ID'})
 refreshProof(f)
 const {phase,handoff,workflow}=decisions(f)
 assert.equal(phase.status,'ready')
 assert.equal(phase.goal.status,'ready')
 assert.equal(handoff.completedPhases,1)
 assert.ok(!workflow.outstanding.includes('validation-batch'))
})

for(const scope of ['future','current','both','unallocated','exempt']){
 test('35-06 AC-001 ignores only future or explicitly waived unit needs: '+scope,t=>{
  const f=recordedPhase(t,{second:'Planned'})
  f.put('product',{features:[{id:f.feature,name:'Search'}],
   requirements:[{id:'REQ-001',text:'Search',featureId:f.feature}],
   criteria:['AC-001','AC-002'].map(id=>({id,text:id,requirementId:'REQ-001'}))})
  f.tasks[1].criterionIds=['AC-002']
  f.put('delivery',{tasks:f.tasks})
  f.v.testing.batches[0].runIds=['RUN-2']
  f.v.runs=f.v.runs.filter(r=>r.caseId!=='CASE-001')
  f.v.cases=f.v.cases.filter(c=>c.id!=='CASE-001')
  const rule={featureId:f.feature,kind:'unit',state:scope==='exempt'?'not-applicable':'required',reason:'Unit policy'}
  if(scope!=='unallocated')rule.criterionIds=scope==='both'?['AC-002','AC-001']:[scope==='future'?'AC-002':'AC-001']
  f.v.testing.needs=[rule]
  refreshProof(f)
  const phase=f.check(),batch=phase.checks.find(c=>c.code==='validation-batch')
  const ready=scope==='future'||scope==='exempt'
  assert.equal(phase.status,ready?'ready':'review')
  assert.equal(phase.next.status,ready?'ready':'review')
  if(!ready){
   assert.ok(batch.ids.includes(f.feature))
   assert.ok(!batch.ids.includes('AC-002'))
   if(scope!=='unallocated')assert.ok(batch.ids.includes('AC-001'))
  }
 })
}

for(const targetId of ['FEAT-DEP','SCR-DEP','FEAT-OTHER','SCR-OTHER']){
 test('35-07 upstream dependencies do not leak into sibling consumers: '+targetId,t=>{
  const f=recordedPhase(t,{complete:true})
  recordGoal(f)
  const ids=[f.feature,'FEAT-DEP','FEAT-OTHER']
  f.put('product',{features:ids.map(id=>({id,name:id,...(id!=='FEAT-DEP'?{dependsOn:['FEAT-DEP']}:{})})),
   requirements:ids.map((featureId,i)=>({id:'REQ-'+i,text:featureId,featureId})),
   criteria:ids.map((id,i)=>({id:i?'AC-X'+i:'AC-001',text:id,requirementId:'REQ-'+i}))})
  writeFileSync(join(f.room,'experience.md'),fence('canvas',ids.map(id=>({id:id.replace('FEAT','SCR'),name:id,featureIds:[id]}))))
  f.v.findings=[{id:'FND-SHARED',targetId,name:'Access',severity:'Critical',priority:'P0',state:'Open',blocking:true}]
  refreshProof(f)
  const {phase,handoff,workflow}=decisions(f)
  const active=targetId.endsWith('DEP')
  assert.equal(phase.status,active?'blocked':'ready')
  assert.equal(workflow.outstanding.includes('permanent-regression'),active)
  assert.equal(handoff.completedPhases,active?0:1)
 })
}

for(const variant of ['fresh','stale','unrecorded','reused','at-conflict','before-conflict']){
 test('35-09 conflict resolution requires a later declared and supported success: '+variant,t=>{
  const f=recordedPhase(t,{complete:true})
  recordGoal(f)
  const v=f.v,original=v.runs[1],at='2026-01-02T02:01:30Z'
  v.runs.push({...original,id:'RUN-4',result:'failed',evidenceIds:['EV-4']},
   {...original,id:'RUN-5',at,evidenceIds:[variant==='reused'?'EV-2':'EV-5']})
  v.evidence.push({...v.evidence[2],id:'EV-4'},
   {...v.evidence[2],id:'EV-5',at:variant==='stale'?v.testing.batches[0].completedAt:
    variant==='at-conflict'?original.at:variant==='before-conflict'?'2026-01-02T02:00:59Z':at})
  if(variant!=='unrecorded')v.testing.batches[0].runIds=['RUN-1','RUN-5']
  refreshProof(f)
  const {phase,workflow,handoff,ui}=decisions(f)
  const fresh=variant==='fresh'
  assert.equal(phase.status==='ready',fresh)
  assert.equal(workflow.outstanding.includes('validation-batch'),!fresh)
  assert.equal(handoff.completedPhases,fresh?1:0)
  assert.equal(ui.forward==='Goal evidence verified',fresh)
  assert.equal(v.runs.find(r=>r.id==='RUN-4').result,'failed')
 })
}
